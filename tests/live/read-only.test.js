// Read-only live tests: real Zerion API, real networks, nothing signed or
// broadcast. Skipped unless ZERION_API_KEY is set.
//
//   ZERION_API_KEY=... npm run test:live

import { beforeAll, describe, expect, test } from '@jest/globals'

import WDK from '@tetherto/wdk'
import { WalletAccountReadOnlyEvm } from '@tetherto/wdk-wallet-evm'
import { InvalidTokenError, NoSuchElementError, ProviderError, SwidgeError, ValueError } from '@tetherto/wdk-wallet/protocols'

import ZerionProtocol, { ZerionApiError, ZerionQuoteError } from '../../index.js'
import WalletManagerEvm from '@tetherto/wdk-wallet-evm'

import { LIVE_NETWORKS, rpcFor } from './networks.js'

const API_KEY = process.env.ZERION_API_KEY
const describeLive = API_KEY ? describe : describe.skip

const TIMEOUT = 120_000
const CHAIN = 'base'
const USDT = LIVE_NETWORKS[CHAIN].usdt

async function rpc (method, params) {
  const response = await fetch(rpcFor(CHAIN), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  })

  const { result, error } = await response.json()

  if (error) throw new Error(`${method}: ${error.message}`)

  return result
}

// Finds a recent successful and a recent reverted transaction on the chain,
// so status lookups run against real receipts without hard-coded hashes.
async function findRecentTransactions () {
  const latest = BigInt(await rpc('eth_blockNumber', []))

  let succeeded, reverted

  for (let block = latest - 5n; block > latest - 60n && !(succeeded && reverted); block--) {
    const receipts = await rpc('eth_getBlockReceipts', [`0x${block.toString(16)}`])

    succeeded ??= receipts.find(receipt => receipt.status === '0x1')
    reverted ??= receipts.find(receipt => receipt.status === '0x0')
  }

  return { succeeded, reverted }
}

function emptyAddress () {
  return new WDK(WDK.getRandomSeedPhrase())
    .registerWallet(CHAIN, WalletManagerEvm, { provider: rpcFor(CHAIN) })
    .getAccount(CHAIN, 0)
    .then(account => account.getAddress())
}

describeLive('live read-only behaviour', () => {
  let empty

  beforeAll(async () => {
    empty = await emptyAddress()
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
      recent = await findRecentTransactions()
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
