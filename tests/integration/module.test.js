// Integration tests of the module. The WDK Core registration test needs no
// network and always runs. The other tests run against the Zerion API and real
// networks and are skipped unless the variables below are set (see .env.example):
//
//   ZERION_API_KEY        enables the read-only tests (nothing is signed or broadcast)
//   LIVE_QUOTE_ADDRESS    a wallet with native gas on each quoted network (quotes only, nothing is signed)
//   LIVE_QUOTE_CHAINS     optional comma-separated subset of the networks in helpers.js
//   SEED + LIVE_WRITE=1   also runs the write flows with REAL FUNDS from a test wallet
//   LIVE_WRITE_CHAIN      network of the write flows (default: arbitrum)
//   LIVE_BRIDGE_TO_CHAIN  destination of the bridge flow (default: base)
//   LIVE_SWAP_AMOUNT      native amount swapped to USD₮, in base units (default: 100000000000000 = 0.0001)
//   LIVE_BRIDGE_AMOUNT    native amount bridged, in base units (default: 100000000000000 = 0.0001)
//
//   npm run test:live

import { beforeAll, describe, expect, test } from '@jest/globals'

import WDK from '@tetherto/wdk'
import WalletManagerEvm, { WalletAccountReadOnlyEvm } from '@tetherto/wdk-wallet-evm'
import { InvalidTokenError, NoSuchElementError, ProviderError, SwidgeError, ValueError } from '@tetherto/wdk-wallet/protocols'

import ZerionProtocol, { ZerionApiError, ZerionQuoteError } from '../../index.js'

import { LIVE_NETWORKS, createSwidge, emptyAddress, findRecentTransactions, rpcFor, waitForStatus } from './helpers.js'

const DUMMY_SEED = 'cook voyage document eight skate token alien guide drink uncle term abuse'

const API_KEY = process.env.ZERION_API_KEY
const QUOTE_ADDRESS = process.env.LIVE_QUOTE_ADDRESS
const QUOTE_CHAINS = (process.env.LIVE_QUOTE_CHAINS ?? Object.keys(LIVE_NETWORKS).join(',')).split(',').map(c => c.trim()).filter(Boolean)
const WRITE = process.env.LIVE_WRITE === '1' && Boolean(process.env.SEED)
const WRITE_CHAIN = process.env.LIVE_WRITE_CHAIN ?? 'arbitrum'
const BRIDGE_TO_CHAIN = process.env.LIVE_BRIDGE_TO_CHAIN ?? 'base'
const SWAP_AMOUNT = BigInt(process.env.LIVE_SWAP_AMOUNT ?? 100_000_000_000_000n)
const BRIDGE_AMOUNT = BigInt(process.env.LIVE_BRIDGE_AMOUNT ?? 100_000_000_000_000n)

const TIMEOUT = 120_000
const CHAIN = 'base'
const USDT = LIVE_NETWORKS[CHAIN].usdt

const describeQuotes = API_KEY && QUOTE_ADDRESS ? describe : describe.skip
const describeWrites = API_KEY && WRITE ? describe : describe.skip
const describeLive = API_KEY ? describe : describe.skip

describe('wdk-protocol-swidge-zerion', () => {
  describe('WDK Core integration', () => {
    test('should register the module and return it from getSwidgeProtocol', async () => {
      const wdk = new WDK(DUMMY_SEED)
        .registerWallet('ethereum', WalletManagerEvm, { provider: 'https://mock-rpc-url.com' })
        .registerProtocol('ethereum', 'zerion', ZerionProtocol, { apiKey: 'zk_test_key' })

      const account = await wdk.getAccount('ethereum', 0)

      expect(account.getSwidgeProtocol('zerion')).toBeInstanceOf(ZerionProtocol)
    })
  })

  describeLive('live read-only behaviour', () => {
    let empty

    beforeAll(async () => {
      empty = await emptyAddress(CHAIN)
    }, TIMEOUT)

    const protocolFor = (address, config = {}) => new ZerionProtocol(
      new WalletAccountReadOnlyEvm(address, { provider: rpcFor(CHAIN) }),
      { apiKey: API_KEY, ...config }
    )

    describe('discovery', () => {
      test('should list chains with their native token and type', async () => {
        const chains = await new ZerionProtocol(undefined, { apiKey: API_KEY }).getSupportedChains()
        const base = chains.find(chain => chain.id === 'base')
        const solana = chains.find(chain => chain.id === 'solana')

        expect(base).toMatchObject({ id: 'base', type: 'evm', nativeToken: 'ETH' })
        expect(solana).toMatchObject({ type: 'svm', nativeToken: 'SOL' })
        expect(chains.every(chain => typeof chain.nativeToken === 'string' && chain.nativeToken.length > 0)).toBe(true)
      }, TIMEOUT)

      test('should list the tokens of a single chain', async () => {
        const tokens = await new ZerionProtocol(undefined, { apiKey: API_KEY }).getSupportedTokens({ fromChain: CHAIN })

        expect(tokens.length).toBeGreaterThan(0)
        expect(tokens.every(token => token.chain === CHAIN && Number.isInteger(token.decimals))).toBe(true)
      }, TIMEOUT)

      test('should list the tokens of both sides of a route', async () => {
        const tokens = await new ZerionProtocol(undefined, { apiKey: API_KEY }).getSupportedTokens({ fromChain: 'ethereum', toChain: CHAIN })

        expect(tokens.some(token => token.chain === 'ethereum')).toBe(true)
        expect(tokens.some(token => token.chain === CHAIN)).toBe(true)
      }, TIMEOUT)

      test.each([
        [{ fromChain: 'not-a-chain' }],
        [{ fromChain: 999_999_999 }],
        [{ fromChain: 'ethereum', toChain: 'not-a-chain' }]
      ])('should return no tokens for the unsupported chain %o', async (options) => {
        await expect(new ZerionProtocol(undefined, { apiKey: API_KEY }).getSupportedTokens(options)).resolves.toEqual([])
      }, TIMEOUT)

      test('should report a bad api key as UNAUTHORIZED', async () => {
        const error = await new ZerionProtocol(undefined, { apiKey: 'zk_dev_invalid_key' }).getSupportedChains().catch(err => err)

        expect(error).toBeInstanceOf(ZerionApiError)
        expect(error).toBeInstanceOf(ProviderError)
        expect(error.reason).toBe('UNAUTHORIZED')
        expect(error.status).toBe(401)
      }, TIMEOUT)
    })

    describe('quote errors', () => {
      test('should report a wallet without funds with a balance reason', async () => {
        const error = await protocolFor(empty).quoteSwidge({ fromToken: 'native', toToken: USDT, fromTokenAmount: 10n ** 15n }).catch(err => err)

        expect(error).toBeInstanceOf(SwidgeError)
        expect(['INSUFFICIENT_BALANCE', 'INSUFFICIENT_TOKEN_BALANCE']).toContain(error.reason)

        console.log(`[live] empty wallet: ${error.name} reason=${error.reason} code=${error.code}`)
      }, TIMEOUT)

      test('should reject an unknown token', async () => {
        const error = await protocolFor(empty).quoteSwidge({ fromToken: 'native', toToken: '0x' + '12'.repeat(20), fromTokenAmount: 10n ** 15n }).catch(err => err)

        expect(error).toBeInstanceOf(InvalidTokenError)
      }, TIMEOUT)

      test('should reject a token with no implementation on the destination chain', async () => {
        const error = await protocolFor(empty).quoteSwidge({ fromToken: 'native', toToken: USDT, toChain: 'arbitrum', fromTokenAmount: 10n ** 15n }).catch(err => err)

        expect(error).toBeInstanceOf(InvalidTokenError)
      }, TIMEOUT)

      test.each([
        [{ toTokenAmount: 1n }, 'exact-input'],
        [{ fromTokenAmount: 0n }, 'must be positive'],
        [{ fromTokenAmount: 10n ** 15n, slippage: 2 }, 'slippage'],
        [{ fromTokenAmount: 10n ** 15n, toChain: 'not-a-chain' }, 'Unknown chain'],
        [{ fromTokenAmount: 10n ** 15n, toChain: 'solana' }, 'recipient'],
        [{ fromTokenAmount: 10n ** 15n, refundAddress: null }, 'refundAddress']
      ])('should reject the invalid options %o', async (options, message) => {
        const error = await protocolFor(empty).quoteSwidge({ fromToken: 'native', toToken: USDT, ...options }).catch(err => err)

        expect(error).toBeInstanceOf(ValueError)
        expect(error.message).toContain(message)
      }, TIMEOUT)

      test('should reject swidge() on a read-only account before any request', async () => {
        const error = await protocolFor(empty).swidge({ fromToken: 'native', toToken: USDT, fromTokenAmount: 10n ** 15n }).catch(err => err)

        expect(error.name).toBe('AccountRequiredError')
      }, TIMEOUT)
    })

    describe('quotes with a funded sender', () => {
      const sender = process.env.LIVE_QUOTE_ADDRESS
      const testFunded = sender ? test : test.skip

      testFunded('should return quotes regardless of fee caps', async () => {
        const quote = await protocolFor(sender, { maxNetworkFeeBps: 0, maxProtocolFeeBps: 0 })
          .quoteSwidge({ fromToken: 'native', toToken: USDT, fromTokenAmount: 10n ** 14n })

        expect(quote.toTokenAmount).toBeGreaterThan(0n)
        expect(quote.fees[0]).toMatchObject({ type: 'network', chain: CHAIN })
      }, TIMEOUT)

      testFunded('should quote through the legacy quoteSwap interface', async () => {
        const quote = await protocolFor(sender).quoteSwap({ tokenIn: 'native', tokenOut: USDT, tokenInAmount: 10n ** 14n })

        expect(quote.tokenOutAmount).toBeGreaterThan(0n)
        expect(quote.fee).toBeGreaterThan(0n)
      }, TIMEOUT)

      testFunded('should quote through the legacy quoteBridge interface', async () => {
        const quote = await protocolFor(sender).quoteBridge({ token: 'native', targetChain: 'arbitrum', recipient: sender, amount: 10n ** 14n })

        expect(quote.fee).toBeGreaterThan(0n)
      }, TIMEOUT)

      testFunded('should quote a USD₮ bridge to USD₮0', async () => {
        const ethereum = new ZerionProtocol(new WalletAccountReadOnlyEvm(sender, { provider: rpcFor('ethereum') }), { apiKey: API_KEY })

        const error = await ethereum.quoteSwidge({
          fromToken: LIVE_NETWORKS.ethereum.usdt,
          toToken: LIVE_NETWORKS.arbitrum.usdt,
          toChain: 'arbitrum',
          fromTokenAmount: 10_000_000n
        }).then(quote => {
          expect(quote.toTokenAmount).toBeGreaterThan(0n)
          expect(quote.estimatedDuration).toBeGreaterThanOrEqual(0)
        }, err => err)

        // A sender without USD₮ gets a typed balance error instead of a quote.
        if (error) {
          expect(error).toBeInstanceOf(ZerionQuoteError)
          expect(error.reason).toBe('INSUFFICIENT_TOKEN_BALANCE')
        }
      }, TIMEOUT)
    })

    describe('status of real transactions', () => {
      let recent

      beforeAll(async () => {
        recent = await findRecentTransactions(CHAIN)
      }, TIMEOUT)

      test('should report a successful same-chain transaction as completed', async () => {
        expect(recent.succeeded).toBeDefined()

        const result = await protocolFor(empty).getSwidgeStatus(recent.succeeded.transactionHash)

        expect(result).toEqual({ status: 'completed', transactions: [{ hash: recent.succeeded.transactionHash, chain: CHAIN, type: 'source' }] })
      }, TIMEOUT)

      test('should report a successful cross-chain source transaction as pending', async () => {
        const result = await protocolFor(empty).getSwidgeStatus(`${CHAIN}:arbitrum:${recent.succeeded.transactionHash}`)

        expect(result.status).toBe('pending')
      }, TIMEOUT)

      test('should report a reverted transaction as failed', async () => {
        expect(recent.reverted).toBeDefined()

        const result = await protocolFor(empty).getSwidgeStatus(recent.reverted.transactionHash)

        expect(result.status).toBe('failed')
      }, TIMEOUT)

      test('should throw NoSuchElementError for an unknown hash', async () => {
        const error = await protocolFor(empty).getSwidgeStatus('0x' + 'ab'.repeat(32)).catch(err => err)

        expect(error).toBeInstanceOf(NoSuchElementError)
      }, TIMEOUT)

      test('should refuse a lookup from the wrong source chain', async () => {
        const error = await protocolFor(empty).getSwidgeStatus(`ethereum:${CHAIN}:${recent.succeeded.transactionHash}`).catch(err => err)

        expect(error).toBeInstanceOf(ValueError)
      }, TIMEOUT)
    })
  })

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
    test('should swap native to USD₮ on the same chain', async () => {
      const { account, zerion } = await createSwidge({ seed: process.env.SEED, chain: WRITE_CHAIN, apiKey: API_KEY })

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
      const { zerion } = await createSwidge({ seed: process.env.SEED, chain: WRITE_CHAIN, apiKey: API_KEY })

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
})
