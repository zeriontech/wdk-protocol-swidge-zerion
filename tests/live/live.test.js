// Live tests against the Zerion API and real networks. They are skipped unless
// the variables below are set (see .env.example):
//
//   ZERION_API_KEY        enables the suite
//   LIVE_QUOTE_ADDRESS    a wallet with native gas on each quoted network (quotes only, nothing is signed)
//   LIVE_QUOTE_CHAINS     optional comma-separated subset of the networks in networks.js
//   SEED + LIVE_WRITE=1   also runs the write flows with REAL FUNDS from a test wallet
//   LIVE_WRITE_CHAIN      network of the write flows (default: arbitrum)
//   LIVE_BRIDGE_TO_CHAIN  destination of the bridge flow (default: base)
//   LIVE_SWAP_AMOUNT      native amount swapped to USD₮, in base units (default: 100000000000000 = 0.0001)
//   LIVE_BRIDGE_AMOUNT    native amount bridged, in base units (default: 100000000000000 = 0.0001)
//
//   npm run test:live

import { describe, expect, test } from '@jest/globals'

import WDK from '@tetherto/wdk'
import WalletManagerEvm, { WalletAccountReadOnlyEvm } from '@tetherto/wdk-wallet-evm'

import ZerionProtocol from '../../index.js'

import { LIVE_NETWORKS, rpcFor } from './networks.js'

const API_KEY = process.env.ZERION_API_KEY
const QUOTE_ADDRESS = process.env.LIVE_QUOTE_ADDRESS
const QUOTE_CHAINS = (process.env.LIVE_QUOTE_CHAINS ?? Object.keys(LIVE_NETWORKS).join(',')).split(',').map(c => c.trim()).filter(Boolean)
const WRITE = process.env.LIVE_WRITE === '1' && Boolean(process.env.SEED)
const WRITE_CHAIN = process.env.LIVE_WRITE_CHAIN ?? 'arbitrum'
const BRIDGE_TO_CHAIN = process.env.LIVE_BRIDGE_TO_CHAIN ?? 'base'
const SWAP_AMOUNT = BigInt(process.env.LIVE_SWAP_AMOUNT ?? 100_000_000_000_000n)
const BRIDGE_AMOUNT = BigInt(process.env.LIVE_BRIDGE_AMOUNT ?? 100_000_000_000_000n)

const describeQuotes = API_KEY && QUOTE_ADDRESS ? describe : describe.skip
const describeWrites = API_KEY && WRITE ? describe : describe.skip

const TIMEOUT = 120_000

describeQuotes('live quotes', () => {
  test('should list the supported chains', async () => {
    const zerion = new ZerionProtocol(undefined, { apiKey: API_KEY })

    const chains = await zerion.getSupportedChains()

    expect(chains.map(chain => chain.id)).toEqual(expect.arrayContaining(Object.keys(LIVE_NETWORKS)))
  }, TIMEOUT)

  test.each(QUOTE_CHAINS)('should quote native -> USD₮ on %s', async (chain) => {
    const account = new WalletAccountReadOnlyEvm(QUOTE_ADDRESS, { provider: rpcFor(chain) })
    const zerion = new ZerionProtocol(account, { apiKey: API_KEY })

    const quote = await zerion.quoteSwidge({
      fromToken: 'native',
      toToken: LIVE_NETWORKS[chain].usdt,
      fromTokenAmount: SWAP_AMOUNT
    })

    expect(quote.toTokenAmount).toBeGreaterThan(0n)
    expect(quote.toTokenAmountMin).toBeLessThanOrEqual(quote.toTokenAmount)
    expect(quote.fees.find(fee => fee.type === 'network').amount).toBeGreaterThan(0n)

    console.log(`[live] quote ${chain}: ${SWAP_AMOUNT} native -> ${quote.toTokenAmount} USD₮ base units`)
  }, TIMEOUT)

  test('should quote a bridge from Ethereum to Base', async () => {
    const account = new WalletAccountReadOnlyEvm(QUOTE_ADDRESS, { provider: rpcFor('ethereum') })
    const zerion = new ZerionProtocol(account, { apiKey: API_KEY })

    const quote = await zerion.quoteSwidge({
      fromToken: 'native',
      toToken: 'native',
      toChain: 'base',
      fromTokenAmount: BRIDGE_AMOUNT * 100n
    })

    expect(quote.toTokenAmount).toBeGreaterThan(0n)
  }, TIMEOUT)
})

// The main flow through WDK Core with a real wallet package: no mocks, no stubs.
describeWrites(`live writes through WDK Core on ${WRITE_CHAIN}`, () => {
  const createSwidge = async () => {
    const wdk = new WDK(process.env.SEED)
      .registerWallet(WRITE_CHAIN, WalletManagerEvm, { provider: rpcFor(WRITE_CHAIN) })
      .registerProtocol(WRITE_CHAIN, 'zerion', ZerionProtocol, { apiKey: API_KEY })

    const account = await wdk.getAccount(WRITE_CHAIN, 0)

    return { account, zerion: account.getSwidgeProtocol('zerion') }
  }

  const waitForStatus = async (zerion, id, expected) => {
    for (let attempt = 0; attempt < 40; attempt++) {
      let status

      try {
        ({ status } = await zerion.getSwidgeStatus(id))
      } catch (err) {
        // A node can miss a transaction for a few seconds after the broadcast.
        if (err?.name !== 'NoSuchElementError' || attempt >= 10) throw err

        await new Promise(resolve => setTimeout(resolve, 3_000))
        continue
      }

      if (status !== 'pending' || expected === 'pending') return status

      await new Promise(resolve => setTimeout(resolve, 3_000))
    }

    return 'pending'
  }

  test('should swap native to USD₮ on the same chain', async () => {
    const { account, zerion } = await createSwidge()

    expect(zerion).toBeInstanceOf(ZerionProtocol)

    const result = await zerion.swidge({
      fromToken: 'native',
      toToken: LIVE_NETWORKS[WRITE_CHAIN].usdt,
      fromTokenAmount: SWAP_AMOUNT
    })

    console.log(`[live] swap on ${WRITE_CHAIN} from ${await account.getAddress()}: id=${result.id} hash=${result.hash}`)

    expect(await waitForStatus(zerion, result.id, 'completed')).toBe('completed')
  }, 10 * TIMEOUT)

  test(`should bridge native from ${WRITE_CHAIN} to ${BRIDGE_TO_CHAIN}`, async () => {
    const { zerion } = await createSwidge()

    const result = await zerion.swidge({
      fromToken: 'native',
      toToken: 'native',
      toChain: BRIDGE_TO_CHAIN,
      fromTokenAmount: BRIDGE_AMOUNT
    })

    console.log(`[live] bridge ${WRITE_CHAIN} -> ${BRIDGE_TO_CHAIN}: id=${result.id} hash=${result.hash}`)

    expect(result.id).toBe(`${WRITE_CHAIN}:${BRIDGE_TO_CHAIN}:${result.hash}`)
    expect(await waitForStatus(zerion, result.id, 'pending')).toBe('pending')
  }, 10 * TIMEOUT)
})
