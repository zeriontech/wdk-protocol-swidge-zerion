import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals'

import * as ethers from 'ethers'

import { ProviderError as WalletProviderError, ProviderErrorReason } from '@tetherto/wdk-wallet'

// The network edge of the real wallet accounts: every json-rpc call of an ethers
// provider goes to rpcMock, every bundler and paymaster request to bundlerMock.

const rpcMock = jest.fn()
const bundlerMock = jest.fn()
const zerionFetchMock = jest.fn()

class RpcError extends Error {
  constructor (code, message) {
    super(message)

    this.rpcError = { code, message }
  }
}

class DummyJsonRpcProvider extends ethers.JsonRpcProvider {
  constructor (url, network, options) {
    super(url, network, { ...options, batchMaxCount: 1, cacheTimeout: -1 })

    this.dummyUrl = url
  }

  async _send (payload) {
    const { id, method, params } = [payload].flat()[0]

    try {
      return [{ id, result: await rpcMock(this.dummyUrl, method, params) }]
    } catch (err) {
      if (err instanceof RpcError) return [{ id, error: err.rpcError }]

      throw err
    }
  }
}

jest.unstable_mockModule('ethers', () => ({ ...ethers, JsonRpcProvider: DummyJsonRpcProvider }))

globalThis.fetch = async (url, init) => {
  const { id, method, params } = JSON.parse(init.body)

  let body

  try {
    body = { jsonrpc: '2.0', id, result: await bundlerMock(url, method, params) }
  } catch (err) {
    if (!(err instanceof RpcError)) throw err

    body = { jsonrpc: '2.0', id, error: err.rpcError }
  }

  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
}

const { JsonRpcProvider } = await import('ethers')
const { WalletAccountEvm, WalletAccountReadOnlyEvm } = await import('@tetherto/wdk-wallet-evm')
const { WalletAccountEvmErc4337, WalletAccountReadOnlyEvmErc4337 } = await import('@tetherto/wdk-wallet-evm-erc-4337')

const {
  default: ZerionProtocol,
  ZerionApiClient,
  ZerionApiError,
  ZerionQuoteError,
  ZerionErrorReason,
  AccountRequiredError,
  DisposalError,
  InvalidTokenError,
  MaximumFeeExceededError,
  NoSuchElementError,
  ProviderError,
  ProviderRequiredError,
  ReadOnlyAccountRequiredError,
  SwidgeError,
  SwidgeErrorReason,
  ValueError
} = await import('../index.js')

const SEED = 'cook voyage document eight skate token alien guide drink uncle term abuse'
const ACCOUNT_ADDRESS = '0x405005C7c4422390F4B334F64Cf20E0b767131d0'
const SAFE_ADDRESS = '0x120Ac3c0B46fBAf2e8452A23BD61a2Da9B139551'

const API_KEY = 'dummy-api-key'
const RPC_URL = 'https://dummy-rpc.url'
const SECOND_RPC_URL = 'https://dummy-rpc-2.url'
const BUNDLER_URL = 'https://dummy-bundler.url'
const PAYMASTER_URL = 'https://dummy.pimlico.io/v2/1/rpc'
const ZERION_URL = 'https://api.zerion.io'

const ENTRYPOINT = '0x0000000071727De22E5E9d8BAf0edAc6f37da032'
const ROUTER = '0xf90e98F3D8Dce44632E5020ABF2E122E0f99DFAb'
const TOKEN_IN = '0x9e6b38E072f624fdC4Fbaf7bB12a7D9e657435ce'
const TOKEN_OUT = '0x73091d62F1F11DCb172530126E9630e327770e05'
const TOKEN_OUT_ON_BASE = '0x4444444444444444444444444444444444444444'
const BRIDGE_TOKEN = '0x1111111111111111111111111111111111111111'
const BRIDGE_TOKEN_ON_BASE = '0x2222222222222222222222222222222222222222'
const PAYMASTER_ADDRESS = '0x7777777777777777777777777777777777777777'
const PAYMASTER_TOKEN = '0xdAC17F958D2ee523a2206206994597C13D831ec7'

const DUMMY_SWAP_HASH = '0x' + 'ab'.repeat(32)
const DUMMY_APPROVE_HASH = '0x' + 'cd'.repeat(32)
const DUMMY_BUNDLE_HASH = '0x' + 'ef'.repeat(32)
const DUMMY_BLOCK_HASH = '0x' + '11'.repeat(32)

const encodeApprove = (spender, allowance) =>
  `0x095ea7b3${spender.slice(2).toLowerCase().padStart(64, '0')}${allowance.toString(16).padStart(64, '0')}`

// ---------------------------------------------------------------------------
// Zerion API
// ---------------------------------------------------------------------------

const DUMMY_CHAINS = [
  { type: 'chains', id: 'ethereum', attributes: { external_id: '0x1', name: 'Ethereum', flags: { supports_trading: true, supports_bridge: true } } },
  { type: 'chains', id: 'base', attributes: { external_id: '0x2105', name: 'Base', flags: { supports_trading: true, supports_bridge: true } } },
  { type: 'chains', id: 'solana', attributes: { name: 'Solana', flags: { supports_trading: true, supports_bridge: true } } },
  { type: 'chains', id: 'aurora', attributes: { external_id: '0x4e454152', name: 'Aurora', flags: { supports_trading: false, supports_bridge: false } } },
  { type: 'chains', id: 'dummychain', attributes: { external_id: '0x539', name: 'Dummy Chain', flags: { supports_trading: true, supports_bridge: false } } }
]

const DUMMY_ETH = {
  type: 'fungibles',
  id: 'eth',
  attributes: {
    name: 'Ethereum',
    symbol: 'ETH',
    implementations: [
      { chain_id: 'ethereum', address: '', decimals: 18 },
      { chain_id: 'base', address: '', decimals: 18 }
    ]
  }
}

const DUMMY_DUMMY_NATIVE = {
  type: 'fungibles',
  id: 'dummy-native',
  attributes: { name: 'Dummy Native', symbol: 'DMY', implementations: [{ chain_id: 'dummychain', address: null, decimals: 18 }] }
}

const DUMMY_TOKEN_IN = {
  type: 'fungibles',
  id: 'token-in-id',
  attributes: { name: 'Token In', symbol: 'TIN', implementations: [{ chain_id: 'ethereum', address: TOKEN_IN.toLowerCase(), decimals: 18 }] }
}

const DUMMY_TOKEN_OUT = {
  type: 'fungibles',
  id: 'token-out-id',
  attributes: {
    name: 'Token Out',
    symbol: 'TOUT',
    implementations: [
      { chain_id: 'ethereum', address: TOKEN_OUT.toLowerCase(), decimals: 6 },
      { chain_id: 'base', address: TOKEN_OUT_ON_BASE, decimals: 6 }
    ]
  }
}

// A token whose Zerion fungible id has the form of an address.
const DUMMY_BRIDGE_TOKEN = {
  type: 'fungibles',
  id: BRIDGE_TOKEN,
  attributes: {
    name: 'Bridge Token',
    symbol: 'BRG',
    implementations: [
      { chain_id: 'ethereum', address: BRIDGE_TOKEN, decimals: 18 },
      { chain_id: 'base', address: BRIDGE_TOKEN_ON_BASE, decimals: 18 }
    ]
  }
}

const DUMMY_BASE_FEE_TOKEN = {
  type: 'fungibles',
  id: 'base-fee-token-id',
  attributes: { name: 'Base Fee Token', symbol: 'BFT', implementations: [{ chain_id: 'base', address: '0x5555555555555555555555555555555555555555', decimals: 6 }] }
}

const DUMMY_PAYMASTER_TOKEN = {
  type: 'fungibles',
  id: 'paymaster-token-id',
  attributes: {
    name: 'Tether USD',
    symbol: 'USDT',
    implementations: [{ chain_id: 'ethereum', address: PAYMASTER_TOKEN.toLowerCase(), decimals: 6 }],
    market_data: { price: 1 }
  }
}

const DUMMY_FUNGIBLES_BY_IMPLEMENTATION = {
  ethereum: DUMMY_ETH,
  base: DUMMY_ETH,
  dummychain: DUMMY_DUMMY_NATIVE,
  [`ethereum:${TOKEN_IN.toLowerCase()}`]: DUMMY_TOKEN_IN,
  [`ethereum:${TOKEN_OUT.toLowerCase()}`]: DUMMY_TOKEN_OUT,
  [`base:${TOKEN_OUT_ON_BASE.toLowerCase()}`]: DUMMY_TOKEN_OUT,
  [`ethereum:${BRIDGE_TOKEN}`]: DUMMY_BRIDGE_TOKEN,
  [`ethereum:${PAYMASTER_TOKEN.toLowerCase()}`]: DUMMY_PAYMASTER_TOKEN
}

const DUMMY_FUNGIBLES_BY_ID = {
  eth: DUMMY_ETH,
  'token-in-id': DUMMY_TOKEN_IN,
  'token-out-id': DUMMY_TOKEN_OUT,
  'base-fee-token-id': DUMMY_BASE_FEE_TOKEN,
  [BRIDGE_TOKEN]: DUMMY_BRIDGE_TOKEN
}

const DUMMY_TOP_FUNGIBLES = { links: { self: `${ZERION_URL}/v1/fungibles/` }, data: [DUMMY_ETH, DUMMY_TOKEN_OUT] }

const DUMMY_SWAP_FUNGIBLES = { links: { self: `${ZERION_URL}/v1/swap/fungibles/` }, data: [DUMMY_ETH, DUMMY_TOKEN_OUT] }

const DUMMY_NOT_FOUND = { errors: [{ title: 'not_found', detail: 'Fungible not found' }] }

function makeQuote ({ from = ACCOUNT_ADDRESS, approve = false, bridgeFee = false, error, executable = true, outputChain = 'ethereum' } = {}) {
  return {
    type: 'swap_quotes',
    id: 'dummy-quote-id',
    attributes: {
      liquidity_source: { id: 'dummy-aggregator', name: 'Dummy Aggregator' },
      input_amount: { quantity: '1', value: 100, usd_value: 100, currency: 'USD' },
      output_amount: { quantity: '2500', value: 99.5, usd_value: 99.5, currency: 'USD' },
      minimum_output_amount: { quantity: '2475', value: 98.5, usd_value: 98.5, currency: 'USD' },
      output_amount_after_fees: { quantity: '2480', value: 98.7, usd_value: 98.7, currency: 'USD' },
      slippage_percent: 1,
      protocol_fee: {
        amount: { quantity: '20', value: 0.8, usd_value: 0.8, currency: 'USD' },
        base_percentage: 0.8,
        percentage: 0.8,
        included_in_rate: true,
        fungible: { type: 'fungibles', id: 'token-out-id' }
      },
      network_fee: {
        amount: { quantity: '0.001', value: 2.5, usd_value: 2.5, currency: 'USD' },
        free: false,
        fungible: { type: 'fungibles', id: 'eth' }
      },
      ...(bridgeFee
        ? {
            bridge_fee: {
              amount: { quantity: '0.002', value: 5, usd_value: 5, currency: 'USD' },
              included_in_rate: false,
              fungible: { type: 'fungibles', id: 'eth' }
            }
          }
        : {}),
      estimated_time_seconds: 30,
      ...(error ? { error } : {}),
      ...(executable
        ? { transaction_swap: { evm: { type: '0x2', from, to: ROUTER, nonce: '0x5', chain_id: '0x1', gas: '0x33450', value: '0x0', data: '0x1234' } } }
        : {}),
      ...(approve
        ? { transaction_approve: { evm: { type: '0x2', from, to: TOKEN_IN.toLowerCase(), nonce: '0x5', chain_id: '0x1', gas: '0xea60', value: '0x0', data: encodeApprove(ROUTER, 10n ** 18n) } } }
        : {})
    },
    relationships: {
      input_chain: { data: { type: 'chains', id: 'ethereum' } },
      output_chain: { data: { type: 'chains', id: outputChain } }
    }
  }
}

function jsonResponse (payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
}

// Serves the Zerion API from the fixtures above; `quotes` is the body of the quote response.
function zerionApi ({ quotes = { data: [makeQuote()] }, chains = { data: DUMMY_CHAINS }, byImplementation = DUMMY_FUNGIBLES_BY_IMPLEMENTATION, byId = DUMMY_FUNGIBLES_BY_ID } = {}) {
  return async (url) => {
    const { pathname, searchParams } = new URL(url)

    if (pathname === '/v1/chains/') return jsonResponse(chains)

    if (pathname === '/v1/swap/quotes/') return jsonResponse(quotes)

    if (pathname === '/v1/swap/fungibles/') return jsonResponse(DUMMY_SWAP_FUNGIBLES)

    if (pathname === '/v1/fungibles/') return jsonResponse(DUMMY_TOP_FUNGIBLES)

    if (pathname === '/v1/fungibles/by-implementation') {
      const fungible = byImplementation[searchParams.get('implementation')]

      return fungible ? jsonResponse({ data: fungible }) : jsonResponse(DUMMY_NOT_FOUND, 404)
    }

    const fungible = byId[decodeURIComponent(pathname.slice('/v1/fungibles/'.length))]

    return fungible ? jsonResponse({ data: fungible }) : jsonResponse(DUMMY_NOT_FOUND, 404)
  }
}

const zerionRequest = (path) => [`${ZERION_URL}${path}`, {
  method: 'GET',
  headers: { accept: 'application/json', authorization: `Basic ${btoa(`${API_KEY}:`)}` },
  signal: expect.any(AbortSignal)
}]

// ---------------------------------------------------------------------------
// Nodes and bundlers
// ---------------------------------------------------------------------------

const DUMMY_BLOCK = {
  number: '0x10',
  hash: DUMMY_BLOCK_HASH,
  parentHash: '0x' + '00'.repeat(32),
  timestamp: '0x1',
  nonce: '0x0000000000000000',
  difficulty: '0x0',
  gasLimit: '0x1c9c380',
  gasUsed: '0x0',
  miner: '0x' + '00'.repeat(20),
  extraData: '0x',
  baseFeePerGas: '0x3b9aca00',
  transactions: []
}

function rpcTransaction (hash, { from = ACCOUNT_ADDRESS, to = ROUTER } = {}) {
  return {
    hash,
    blockHash: null,
    blockNumber: null,
    transactionIndex: null,
    from,
    to,
    value: '0x0',
    nonce: '0x5',
    gas: '0x33450',
    maxFeePerGas: '0xb2d05e00',
    maxPriorityFeePerGas: '0x3b9aca00',
    input: '0x1234',
    type: '0x2',
    chainId: '0x1',
    v: '0x0',
    yParity: '0x0',
    r: '0x' + '11'.repeat(32),
    s: '0x' + '22'.repeat(32),
    accessList: []
  }
}

function rpcReceipt (hash, { status = '0x1', from = ACCOUNT_ADDRESS, to = ROUTER } = {}) {
  return {
    transactionHash: hash,
    blockHash: DUMMY_BLOCK_HASH,
    blockNumber: '0x10',
    transactionIndex: '0x0',
    from,
    to,
    contractAddress: null,
    cumulativeGasUsed: '0x5208',
    gasUsed: '0x5208',
    effectiveGasPrice: '0x3b9aca00',
    logs: [],
    logsBloom: '0x' + '00'.repeat(256),
    status,
    type: '0x2'
  }
}

const DUMMY_RPC_RESULTS = {
  eth_chainId: '0x1',
  eth_estimateGas: '0x33450',
  eth_getTransactionCount: '0x5',
  eth_getBlockByNumber: DUMMY_BLOCK,
  eth_blockNumber: '0x12',
  eth_maxPriorityFeePerGas: '0x3b9aca00',
  eth_gasPrice: '0x77359400',
  eth_getCode: '0x',
  eth_call: '0x' + '00'.repeat(32),
  eth_sendRawTransaction: (params) => ethers.Transaction.from(params[0]).to === ROUTER ? DUMMY_SWAP_HASH : DUMMY_APPROVE_HASH,
  eth_getTransactionByHash: ([hash]) => rpcTransaction(hash),
  eth_getTransactionReceipt: ([hash]) => rpcReceipt(hash)
}

// Answers json-rpc calls from DUMMY_RPC_RESULTS, with per-method overrides. An
// answer is a value, or a function of the params (and url) that returns one or throws.
function rpcAnswers (overrides = {}) {
  const answers = { ...DUMMY_RPC_RESULTS, ...overrides }

  return async (url, method, params) => {
    const answer = answers[method]

    if (answer === undefined) throw new Error(`Unexpected rpc call: ${method}`)

    return typeof answer === 'function' ? answer(params, url) : answer
  }
}

const DUMMY_BUNDLER_RESULTS = {
  eth_estimateUserOperationGas: { preVerificationGas: '0xc350', verificationGasLimit: '0x30d40', callGasLimit: '0x186a0' },
  eth_sendUserOperation: DUMMY_SWAP_HASH,
  eth_getUserOperationByHash: null,
  eth_getUserOperationReceipt: null,
  pm_getPaymasterStubData: { paymaster: PAYMASTER_ADDRESS, paymasterData: '0x', paymasterVerificationGasLimit: '0x186a0', paymasterPostOpGasLimit: '0xc350' },
  pm_getPaymasterData: { paymaster: PAYMASTER_ADDRESS, paymasterData: '0x' },
  pimlico_getTokenQuotes: { quotes: [{ token: PAYMASTER_TOKEN, paymaster: PAYMASTER_ADDRESS, exchangeRate: '0xb2d05e00' }] }
}

function bundlerAnswers (overrides = {}) {
  const answers = { ...DUMMY_BUNDLER_RESULTS, ...overrides }

  return async (url, method, params) => {
    const answer = answers[method]

    if (answer === undefined) throw new Error(`Unexpected bundler call: ${method}`)

    return typeof answer === 'function' ? answer(params, url) : answer
  }
}

// A signer double for the ISignerEvm interface, for the failures that no released
// wallet raises yet. It signs like the seed signer, until a given step fails.
class DummySigner {
  constructor (failure) {
    this._wallet = ethers.Wallet.fromPhrase(SEED)
    this._failure = failure
  }

  get address () { return this._wallet.address }

  async getAddress () { return this._wallet.address }

  async signTransaction (tx) { throw this._failure }

  derive () { return this }

  dispose () {}
}

const createProtocol = (account, config = {}) => new ZerionProtocol(account, { apiKey: API_KEY, fetch: zerionFetchMock, ...config })

const TOKEN_OPTIONS = { fromToken: TOKEN_IN, toToken: TOKEN_OUT, fromTokenAmount: 10n ** 18n }

const DUMMY_NETWORK_FEE = { type: 'network', amount: 630_000_000_000_000n, token: 'eth', chain: 'ethereum', included: false, description: 'Network (gas) fee' }
const DUMMY_PROTOCOL_FEE = { type: 'protocol', amount: 20_000_000n, token: 'token-out-id', chain: 'ethereum', included: true, description: 'Zerion protocol fee (0.8%)' }

// The token-paymaster mode of the erc-4337 account, as its configuration type defines it.
const PAYMASTER_TOKEN_CONFIG = {
  paymasterUrl: PAYMASTER_URL,
  paymasterAddress: PAYMASTER_ADDRESS,
  paymasterToken: { address: PAYMASTER_TOKEN }
}

const DUMMY_SUPPORTED_CHAINS = [
  { id: 'ethereum', name: 'Ethereum', type: 'evm', nativeToken: 'ETH' },
  { id: 'base', name: 'Base', type: 'evm', nativeToken: 'ETH' },
  { id: 'solana', name: 'Solana', type: 'svm', nativeToken: 'SOL' },
  { id: 'dummychain', name: 'Dummy Chain', type: 'evm', nativeToken: 'DMY' }
]


// The user operation that the erc-4337 account asks the bundler to estimate for the
// approval and the swap of makeQuote({ approve: true }), as abstractionkit builds it.
const BATCH_CALL_DATA = '0x541d63c800000000000000000000000038869bf66a61cf6bdb996a6ae40d5853fd43b52600000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000080000000000000000000000000000000000000000000000000000000000000000100000000000000000000000000000000000000000000000000000000000001448d80ff0a000000000000000000000000000000000000000000000000000000000000002000000000000000000000000000000000000000000000000000000000000000f0009e6b38e072f624fdc4fbaf7bb12a7d9e657435ce00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000044095ea7b3000000000000000000000000f90e98f3d8dce44632e5020abf2e122e0f99dfab0000000000000000000000000000000000000000000000000de0b6b3a764000000f90e98f3d8dce44632e5020abf2e122e0f99dfab0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000212340000000000000000000000000000000000000000000000000000000000000000000000000000000000000000'
const SAFE_FACTORY = '0x4e1DCf7AD4e460CfD30791CCC4F9c8a4f820ec67'
const SAFE_FACTORY_DATA = '0x1688f0b900000000000000000000000029fcb43b46531bca003ddc8fcb67ffe91900c762000000000000000000000000000000000000000000000000000000000000006069b348339eea4ed93f9d11931c3b894c8f9d8c7663a053024b11cb7eb4e5a1f600000000000000000000000000000000000000000000000000000000000001e4b63e800d000000000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000000010000000000000000000000002dd68b007b46fbe91b9a7c3eda5a7a1063cb5b47000000000000000000000000000000000000000000000000000000000000014000000000000000000000000075cf11467937ce3f2f357ce24ffc3dbf8fd5c2260000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000001000000000000000000000000405005c7c4422390f4b334f64cf20e0b767131d000000000000000000000000000000000000000000000000000000000000000648d0dc49f0000000000000000000000000000000000000000000000000000000000000020000000000000000000000000000000000000000000000000000000000000000100000000000000000000000075cf11467937ce3f2f357ce24ffc3dbf8fd5c2260000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000'
const DUMMY_OPERATION_SIGNATURE = '0xffffffffffffffffffffffff47003599ffa7e9198f321afa774e34a12a959844efd6363b88896e9c24ed33cf4e1be876ef123a3c4467e7d451511434039539699f2baa2f44955fa3d1c1c6d81c'

const ESTIMATED_BATCH_OPERATION = {
  sender: SAFE_ADDRESS,
  nonce: '0x0',
  callData: BATCH_CALL_DATA,
  callGasLimit: '0x0',
  verificationGasLimit: '0x0',
  preVerificationGas: '0x0',
  maxFeePerGas: '0x0',
  maxPriorityFeePerGas: '0x0',
  signature: DUMMY_OPERATION_SIGNATURE,
  factory: SAFE_FACTORY,
  factoryData: SAFE_FACTORY_DATA,
  paymaster: null,
  paymasterVerificationGasLimit: null,
  paymasterPostOpGasLimit: null,
  paymasterData: null
}

// The transactions that the seed account signs for the swap and the exact approval of
// makeQuote(), with the answers of DUMMY_RPC_RESULTS (nonce 5, 3 gwei, 210,000 or 50,000 gas).
const SIGNED_SWAP = '0x02f86d0105843b9aca0084b2d05e008303345094f90e98f3d8dce44632e5020abf2e122e0f99dfab80821234c080a02e60a28b8245ae54e39499cf2b4befb4b75dd7129e2f65a00292c68ef4ad4cf5a07e7e7459a20a5f9d23ce6c48b22e50cc174a75f502f33e80b42a45974e4f9e02'
const SIGNED_APPROVE = '0x02f8af0105843b9aca0084b2d05e0082c350949e6b38e072f624fdc4fbaf7bb12a7d9e657435ce80b844095ea7b3000000000000000000000000f90e98f3d8dce44632e5020abf2e122e0f99dfab0000000000000000000000000000000000000000000000000de0b6b3a7640000c001a063ba09945f30c26fff5548cef6072d8cbb68e182e63bd6e194c45081f24b6cf4a011c24f03968af1b144a876a1625fa3cfe1e6ac41b75de5111312f0107c2d62f6'
// The user operation that the erc-4337 account signs and sends for the same batch.
const SENT_BATCH_OPERATION = {
  sender: SAFE_ADDRESS,
  nonce: '0x0',
  callData: BATCH_CALL_DATA,
  callGasLimit: '0x186a0',
  verificationGasLimit: '0x3e418',
  preVerificationGas: '0xc350',
  maxFeePerGas: '0x8f0d1800',
  maxPriorityFeePerGas: '0x47868c00',
  signature: '0x000000000000000000000000f9685aa93e3df9e1b57183cff443cef64ec5f586b716f7baae13e39c4de926791415c3f5c9cce4f41bf8e0b4b5f44d49c922f39189d20fa81dba3216d3217b371b',
  factory: SAFE_FACTORY,
  factoryData: SAFE_FACTORY_DATA,
  paymaster: null,
  paymasterVerificationGasLimit: null,
  paymasterPostOpGasLimit: null,
  paymasterData: null
}

function thrownBy (fn) {
  try {
    fn()
  } catch (err) {
    return err
  }

  throw new Error('Expected the function to throw.')
}

describe('ZerionProtocol', () => {
  const accounts = []

  const track = (account) => {
    accounts.push(account)

    return account
  }

  const evmAccount = (config = { provider: RPC_URL }) => track(new WalletAccountEvm(SEED, "0'/0/0", config))

  const erc4337Account = (config = { useNativeCoins: true }) => track(new WalletAccountEvmErc4337(SEED, "0'/0/0", {
    chainId: 1,
    provider: RPC_URL,
    bundlerUrl: BUNDLER_URL,
    safeModulesVersion: '0.3.0',
    ...config
  }))

  beforeEach(() => {
    rpcMock.mockImplementation(rpcAnswers())
    bundlerMock.mockImplementation(bundlerAnswers())
    zerionFetchMock.mockImplementation(zerionApi())
  })

  afterEach(() => {
    for (const account of accounts.splice(0)) account.dispose?.()

    jest.clearAllMocks()
  })

  describe('constructor', () => {
    test('should throw if the configuration has neither an API key nor a client', () => {
      const error = thrownBy(() => new ZerionProtocol(undefined, { fetch: zerionFetchMock }))

      expect(error).toBeInstanceOf(ValueError)
      expect(error).toMatchObject({ message: "A Zerion API key is required (config.apiKey). Get one at 'https://dashboard.zerion.io'." })
    })

    test.each([
      ['maxNetworkFeeBps', -5],
      ['maxNetworkFeeBps', Number.NaN],
      ['maxNetworkFeeBps', Number.POSITIVE_INFINITY],
      ['maxProtocolFeeBps', -1n]
    ])('should throw if %s is %p', (name, value) => {
      const error = thrownBy(() => createProtocol(undefined, { [name]: value }))

      expect(error).toBeInstanceOf(ValueError)
      expect(error).toMatchObject({ message: `The '${name}' option must be a finite, non-negative number or a non-negative bigint.` })
    })

    test.each([-1, 100, Number.NaN])('should throw if slippagePercent is %p', (slippagePercent) => {
      const error = thrownBy(() => createProtocol(undefined, { slippagePercent }))

      expect(error).toBeInstanceOf(ValueError)
      expect(error).toMatchObject({ message: "The 'slippagePercent' option must be a finite number from 0 up to (not including) 100." })
    })

    test.each([
      ['approvalPollIntervalMs', -1],
      ['approvalTimeoutMs', Number.NaN]
    ])('should throw if %s is %p', (name, value) => {
      const error = thrownBy(() => createProtocol(undefined, { [name]: value }))

      expect(error).toBeInstanceOf(ValueError)
      expect(error).toMatchObject({ message: `The '${name}' option must be a finite number of milliseconds, 0 or more.` })
    })

    test.each([
      [{ timeoutMs: 0 }, "The 'timeoutMs' option must be a finite number of milliseconds above 0."],
      [{ maxRetries: -1 }, "The 'maxRetries' option must be a non-negative integer."],
      [{ retryDelayMs: -1 }, "The 'retryDelayMs' option must be a finite number of milliseconds, 0 or more."]
    ])('should throw if the client option %p is not valid', (option, message) => {
      const error = thrownBy(() => createProtocol(undefined, option))

      expect(error).toBeInstanceOf(ValueError)
      expect(error).toMatchObject({ message })
    })

    test('should send every request through a given client', async () => {
      const CLIENT_FETCH = jest.fn(zerionApi())

      const protocol = new ZerionProtocol(undefined, { client: new ZerionApiClient({ apiKey: API_KEY, fetch: CLIENT_FETCH }) })

      const chains = await protocol.getSupportedChains()

      expect(chains).toEqual(DUMMY_SUPPORTED_CHAINS)
      expect(CLIENT_FETCH).toHaveBeenCalledWith(...zerionRequest('/v1/chains/'))
      expect(zerionFetchMock).not.toHaveBeenCalled()
    })
  })

  describe('quoteSwidge', () => {
    describe('with a standard account', () => {
      test('should quote a same-chain swap', async () => {
        const protocol = createProtocol(evmAccount())

        const quote = await protocol.quoteSwidge(TOKEN_OPTIONS)

        expect(quote).toEqual({
          fromTokenAmount: 10n ** 18n,
          toTokenAmount: 2_500_000_000n,
          toTokenAmountMin: 2_475_000_000n,
          fees: [DUMMY_NETWORK_FEE, DUMMY_PROTOCOL_FEE],
          estimatedDuration: 30
        })
        expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest(
          `/v1/swap/quotes/?from=${ACCOUNT_ADDRESS}&to=${ACCOUNT_ADDRESS}&input%5Bchain_id%5D=ethereum&input%5Bfungible_id%5D=token-in-id&input%5Bamount%5D=1&output%5Bchain_id%5D=ethereum&output%5Bfungible_id%5D=token-out-id`
        ))
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_estimateGas', [{ from: ACCOUNT_ADDRESS.toLowerCase(), to: ROUTER.toLowerCase(), value: '0x0', data: '0x1234' }])
      })

      test('should quote with a read-only account', async () => {
        const protocol = createProtocol(track(new WalletAccountReadOnlyEvm(ACCOUNT_ADDRESS, { provider: RPC_URL })))

        const quote = await protocol.quoteSwidge(TOKEN_OPTIONS)

        expect(quote).toEqual({
          fromTokenAmount: 10n ** 18n,
          toTokenAmount: 2_500_000_000n,
          toTokenAmountMin: 2_475_000_000n,
          fees: [DUMMY_NETWORK_FEE, DUMMY_PROTOCOL_FEE],
          estimatedDuration: 30
        })
      })

      test('should quote the approval with the wallet and the swap with the estimate of Zerion', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const protocol = createProtocol(evmAccount())

        const quote = await protocol.quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([{ ...DUMMY_NETWORK_FEE, amount: 1_630_000_000_000_000n }, DUMMY_PROTOCOL_FEE])
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_estimateGas', [{
          from: ACCOUNT_ADDRESS.toLowerCase(),
          to: TOKEN_IN.toLowerCase(),
          value: '0x0',
          data: encodeApprove(ROUTER, 10n ** 18n)
        }])
        expect(rpcMock).not.toHaveBeenCalledWith(RPC_URL, 'eth_estimateGas', [{ from: ACCOUNT_ADDRESS.toLowerCase(), to: ROUTER.toLowerCase(), value: '0x0', data: '0x1234' }])
      })

      test('should throw if a quote with an approval has no network fee estimate for the swap', async () => {
        const QUOTE = makeQuote({ approve: true })
        delete QUOTE.attributes.network_fee
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.INVALID_RESPONSE,
          status: 200,
          message: 'The executable quote has no network fee estimate for the swap that follows the approval.'
        })
      })

      test('should denominate the network fee in the native coin when the quote names no fee token', async () => {
        const QUOTE = makeQuote()
        delete QUOTE.attributes.network_fee.fungible
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const quote = await createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([DUMMY_NETWORK_FEE, DUMMY_PROTOCOL_FEE])
      })

      test('should omit a waived protocol fee that has no token', async () => {
        const QUOTE = makeQuote()
        QUOTE.attributes.protocol_fee = { amount: { quantity: '0' }, base_percentage: 0.2, percentage: 0, included_in_rate: false }
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const quote = await createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([DUMMY_NETWORK_FEE])
      })

      test('should keep a zero fee that has a token', async () => {
        const QUOTE = makeQuote()
        QUOTE.attributes.protocol_fee.amount = { quantity: '0', value: 0, usd_value: 0, currency: 'USD' }
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const quote = await createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([DUMMY_NETWORK_FEE, { ...DUMMY_PROTOCOL_FEE, amount: 0n }])
      })

      test('should denominate a protocol fee without a token in the native coin of the source chain', async () => {
        const QUOTE = makeQuote()
        QUOTE.attributes.protocol_fee = { amount: { quantity: '0.0001', value: 0.25, usd_value: 0.25, currency: 'USD' }, base_percentage: 0.25, percentage: 0.25, included_in_rate: false }
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const quote = await createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([DUMMY_NETWORK_FEE, {
          type: 'protocol',
          amount: 100_000_000_000_000n,
          token: 'eth',
          chain: 'ethereum',
          included: false,
          description: 'Zerion protocol fee (0.25%)'
        }])
      })

      test('should throw if a bridge fee has no token', async () => {
        const QUOTE = makeQuote({ bridgeFee: true })
        delete QUOTE.attributes.bridge_fee.fungible
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.INVALID_RESPONSE, message: 'The bridge fee of the quote has no token.' })
      })

      test('should throw if the token of a fee has no deployment on the route', async () => {
        const QUOTE = makeQuote()
        QUOTE.attributes.protocol_fee.fungible.id = 'dummy-native'
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] }, byId: { ...DUMMY_FUNGIBLES_BY_ID, 'dummy-native': DUMMY_DUMMY_NATIVE } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.INVALID_RESPONSE,
          message: "The reported fee token ('dummy-native') has no implementation on the quoted route."
        })
      })

      test.each([
        ['protocol_fee', 'abc', "The Zerion API returned an invalid protocol fee ('abc')."],
        ['output_amount', '1e5', "The Zerion API returned an invalid output amount ('1e5')."],
        ['minimum_output_amount', '-1', "The Zerion API returned an invalid minimum output amount ('-1')."]
      ])('should throw if the %s quantity is %p', async (field, quantity, message) => {
        const QUOTE = makeQuote()
        const block = field === 'protocol_fee' ? QUOTE.attributes.protocol_fee.amount : QUOTE.attributes[field]
        block.quantity = quantity
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.INVALID_RESPONSE, status: 200, message })
      })

      test.each([
        ['an output of zero', '0', '0'],
        ['a minimum output above the output', '2500', '2501']
      ])('should throw if the quote has %s', async (_, output, minimum) => {
        const QUOTE = makeQuote()
        QUOTE.attributes.output_amount.quantity = output
        QUOTE.attributes.minimum_output_amount.quantity = minimum
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.INVALID_RESPONSE, message: 'The executable quote contains inconsistent output amounts.' })
      })

      test('should throw if the quote spends another input amount than the request', async () => {
        const QUOTE = makeQuote()
        QUOTE.attributes.input_amount.quantity = '5'
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.INVALID_RESPONSE,
          message: 'The quote spends 5000000000000000000 base units of the input token instead of the requested 1000000000000000000.'
        })
      })

      test('should throw if the swap of a token sends native value that the quote does not account for', async () => {
        const QUOTE = makeQuote()
        QUOTE.attributes.transaction_swap.evm.value = '0xde0b6b3a7640000'
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.INVALID_RESPONSE,
          message: 'The swap transaction sends 1000000000000000000 wei, more than the 0 wei that the quote accounts for.'
        })
      })

      test('should accept a swap of the native coin that sends the input amount plus the native fees of the quote', async () => {
        const QUOTE = makeQuote()
        QUOTE.attributes.protocol_fee.fungible.id = 'eth'
        QUOTE.attributes.protocol_fee.amount.quantity = '0.01'
        QUOTE.attributes.transaction_swap.evm.value = (10n ** 18n + 10n ** 16n).toString()
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const quote = await createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, fromToken: 'native' })

        expect(quote.fees).toEqual([DUMMY_NETWORK_FEE, { ...DUMMY_PROTOCOL_FEE, amount: 10n ** 16n, token: 'eth' }])
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_estimateGas', [{ from: ACCOUNT_ADDRESS.toLowerCase(), to: ROUTER.toLowerCase(), value: '0xe043da617250000', data: '0x1234' }])
      })

      test('should throw if a swap of the native coin sends more than the input amount plus the native fees of the quote', async () => {
        const QUOTE = makeQuote()
        QUOTE.attributes.transaction_swap.evm.value = (10n ** 18n + 1n).toString()
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, fromToken: 'native' })

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.INVALID_RESPONSE,
          message: 'The swap transaction sends 1000000000000000001 wei, more than the 1000000000000000000 wei that the quote accounts for.'
        })
      })

      test.each([
        ['an invalid target', { to: '0x1234' }, 'The executable quote contains an invalid swap transaction target.'],
        ['another sender', { from: TOKEN_OUT }, 'The executable quote contains a swap transaction for a different sender.'],
        ['another chain', { chain_id: '0x2105' }, 'The executable quote contains a swap transaction for a different chain.'],
        ['invalid data', { data: '0x123' }, 'The executable quote contains invalid swap transaction data.'],
        ['an invalid value', { value: '-1' }, 'The executable quote contains an invalid swap transaction value.']
      ])('should throw if the swap transaction has %s', async (_, fields, message) => {
        const QUOTE = makeQuote()
        Object.assign(QUOTE.attributes.transaction_swap.evm, fields)
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.INVALID_RESPONSE, message })
      })

      test.each([
        ['another token', { to: TOKEN_OUT }, 'The approval transaction does not target the expected input token.'],
        ['native value', { value: '0x1' }, 'The approval transaction must not transfer native value.'],
        ['another call', { data: '0x12345678' }, 'The approval transaction does not contain a valid ERC-20 approve call.'],
        ['another spender', { data: encodeApprove(TOKEN_OUT, 10n ** 18n) }, 'The approval transaction authorizes an unexpected spender.'],
        ['an amount below the input', { data: encodeApprove(ROUTER, 10n ** 18n - 1n) }, 'The approval transaction amount is below the quoted input amount.']
      ])('should throw if the approval has %s', async (_, fields, message) => {
        const QUOTE = makeQuote({ approve: true })
        Object.assign(QUOTE.attributes.transaction_approve.evm, fields)
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.INVALID_RESPONSE, message })
      })

      test('should throw if the quote has an approval for the native coin', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, fromToken: 'native' })

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.INVALID_RESPONSE, message: 'The approval transaction does not target the expected input token.' })
      })

      test('should throw if the chains of the quote are not the chains of the request', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ outputChain: 'base' })] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.INVALID_RESPONSE,
          message: 'The executable quote returned mismatched source or destination chain metadata.'
        })
      })

      test('should apply no fee caps and no minimum output', async () => {
        const protocol = createProtocol(evmAccount(), { maxNetworkFeeBps: 0, maxProtocolFeeBps: 0 })

        const quote = await protocol.quoteSwidge({ ...TOKEN_OPTIONS, minAmountOut: 10n ** 30n })

        expect(quote.fees).toEqual([DUMMY_NETWORK_FEE, DUMMY_PROTOCOL_FEE])
      })

      test('should select the first executable quote', async () => {
        const QUOTES = [makeQuote({ executable: false }), makeQuote({ error: { code: 'unspecified', hint: 'unspecified' } }), makeQuote()]
        QUOTES[2].attributes.output_amount.quantity = '2600'
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: QUOTES } }))

        const quote = await createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.toTokenAmount).toBe(2_600_000_000n)
      })

      test('should throw if Zerion returns no quote', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionQuoteError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.NO_ROUTE_FOUND, message: 'No routes available for the requested pair.' })
      })

      test.each([
        ['not_enough_input_asset_balance', SwidgeErrorReason.INSUFFICIENT_TOKEN_BALANCE, 'topup'],
        ['not_enough_base_asset_balance', SwidgeErrorReason.INSUFFICIENT_BALANCE, 'topup'],
        ['unspecified', ZerionErrorReason.NO_ROUTE_FOUND, 'unspecified']
      ])('should throw a quote error if no quote is executable (%s)', async (code, reason, hint) => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ executable: false, error: { code, hint, message: 'Dummy quote error' } })] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionQuoteError)
        await expect(promise).rejects.toMatchObject({ reason, code, hint, message: 'Dummy quote error' })
      })

      test('should throw a quote error without a message if Zerion gives none', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ executable: false })] } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionQuoteError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.NO_ROUTE_FOUND, message: 'No executable quote available for the requested pair.' })
      })

      test.each([
        [0.07, '7'],
        [0.0123, '1.23'],
        [1e-7, '0.00001']
      ])('should send the slippage %p as the exact percentage %p', async (slippage, percent) => {
        await createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, slippage })

        expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest(
          `/v1/swap/quotes/?from=${ACCOUNT_ADDRESS}&to=${ACCOUNT_ADDRESS}&input%5Bchain_id%5D=ethereum&input%5Bfungible_id%5D=token-in-id&input%5Bamount%5D=1&output%5Bchain_id%5D=ethereum&output%5Bfungible_id%5D=token-out-id&slippage_percent=${percent}`
        ))
      })

      test('should send the configured slippage and currency', async () => {
        await createProtocol(evmAccount(), { slippagePercent: 1.5, currency: 'eur' }).quoteSwidge({ ...TOKEN_OPTIONS, recipient: TOKEN_OUT })

        expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest(
          `/v1/swap/quotes/?from=${ACCOUNT_ADDRESS}&to=${TOKEN_OUT}&input%5Bchain_id%5D=ethereum&input%5Bfungible_id%5D=token-in-id&input%5Bamount%5D=1&output%5Bchain_id%5D=ethereum&output%5Bfungible_id%5D=token-out-id&slippage_percent=1.5&currency=eur`
        ))
      })

      test.each([
        [{ toTokenAmount: 1n }, 'The Zerion swap API supports exact-input operations only. Specify fromTokenAmount instead of toTokenAmount.'],
        [{ fromTokenAmount: 0n }, "The 'fromTokenAmount' option must be positive."],
        [{ fromTokenAmount: 1.5 }, "The 'fromTokenAmount' option must be a non-negative safe integer or a non-negative bigint."],
        [{ fromTokenAmount: -1n }, "The 'fromTokenAmount' option must be a non-negative safe integer or a non-negative bigint."],
        [{ minAmountOut: -1 }, "The 'minAmountOut' option must be a non-negative safe integer or a non-negative bigint."],
        [{ slippage: 1 }, "The 'slippage' option must be a decimal between 0 and 1 (e.g. 0.01 for 1%)."],
        [{ slippage: -0.01 }, "The 'slippage' option must be a decimal between 0 and 1 (e.g. 0.01 for 1%)."],
        [{ slippage: Number.NaN }, "The 'slippage' option must be a decimal between 0 and 1 (e.g. 0.01 for 1%)."],
        [{ toChain: 'unknown-chain' }, "Unknown chain ('unknown-chain'). Use a Zerion chain id (see getSupportedChains) or an EIP-155 chain id."],
        [{ toChain: 'solana' }, "The 'recipient' option is required when the destination chain is 'solana'."],
        [{ refundAddress: TOKEN_OUT }, 'Zerion routes always refund the sending wallet; a distinct refundAddress is not supported.'],
        [{ fromToken: '' }, "A token is required: an address, a Zerion fungible id, or 'native'."]
      ])('should throw if the options are not valid: %p', async (options, message) => {
        const promise = createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, ...options })

        await expect(promise).rejects.toBeInstanceOf(ValueError)
        await expect(promise).rejects.toMatchObject({ message })
      })

      test('should accept a refund address equal to the address of the account', async () => {
        const quote = await createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, refundAddress: ACCOUNT_ADDRESS.toLowerCase() })

        expect(quote.toTokenAmount).toBe(2_500_000_000n)
      })

      test.each(['native', '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE'])('should resolve %p to the native coin of the chain', async (fromToken) => {
        await createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, fromToken })

        expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest('/v1/fungibles/by-implementation?implementation=ethereum'))
        expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest(
          `/v1/swap/quotes/?from=${ACCOUNT_ADDRESS}&to=${ACCOUNT_ADDRESS}&input%5Bchain_id%5D=ethereum&input%5Bfungible_id%5D=eth&input%5Bamount%5D=1&output%5Bchain_id%5D=ethereum&output%5Bfungible_id%5D=token-out-id`
        ))
      })

      test('should resolve a Zerion fungible id', async () => {
        await createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, toToken: 'token-out-id' })

        expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest('/v1/fungibles/token-out-id'))
      })

      test('should throw if Zerion does not know a token', async () => {
        const promise = createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, toToken: 'dummy-unknown-id' })

        await expect(promise).rejects.toBeInstanceOf(InvalidTokenError)
        await expect(promise).rejects.toMatchObject({ message: "Token ('dummy-unknown-id') is not known to Zerion." })
      })

      test('should resolve an address only as a deployment on the chain, even if it is also a fungible id', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ byId: { ...DUMMY_FUNGIBLES_BY_ID, [TOKEN_OUT_ON_BASE]: DUMMY_TOKEN_OUT } }))

        const promise = createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, toToken: TOKEN_OUT_ON_BASE })

        await expect(promise).rejects.toBeInstanceOf(InvalidTokenError)
        await expect(promise).rejects.toMatchObject({ message: `Token ('${TOKEN_OUT_ON_BASE}') is not known to Zerion.` })
        expect(zerionFetchMock).not.toHaveBeenCalledWith(...zerionRequest(`/v1/fungibles/${TOKEN_OUT_ON_BASE}`))
      })

      test('should throw if the Zerion API fails to resolve a token', async () => {
        const api = zerionApi()
        zerionFetchMock.mockImplementation(async (url) => url.includes('/v1/fungibles/token-out-id')
          ? jsonResponse({ errors: [{ title: 'Too Many Requests', detail: 'Rate limit exceeded' }] }, 429)
          : await api(url))

        const promise = createProtocol(evmAccount(), { maxRetries: 0 }).quoteSwidge({ ...TOKEN_OPTIONS, toToken: 'token-out-id' })

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.RATE_LIMITED, code: 'Too Many Requests', status: 429, message: 'Rate limit exceeded' })
      })

      test('should throw if a token has no deployment on its chain', async () => {
        const promise = createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, toToken: 'base-fee-token-id' })

        await expect(promise).rejects.toBeInstanceOf(InvalidTokenError)
        await expect(promise).rejects.toMatchObject({ message: "Token ('base-fee-token-id') has no implementation on chain ('ethereum')." })
      })

      test('should throw if the Zerion API fails', async () => {
        zerionFetchMock.mockImplementation(async () => jsonResponse({ errors: [{ title: 'Unauthorized Error', detail: 'The API key is invalid' }] }, 401))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ProviderErrorReason.UNAUTHORIZED, code: 'Unauthorized Error', status: 401, message: 'The API key is invalid' })
      })

      test('should throw if Zerion does not support the chain of the account', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_chainId: '0x89' }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ValueError)
        await expect(promise).rejects.toMatchObject({ message: "Unknown chain ('137'). Use a Zerion chain id (see getSupportedChains) or an EIP-155 chain id." })
      })

      test('should throw if the provider cannot report its network, and ask it again on the next call', async () => {
        const TIMEOUT = Object.assign(new Error('request timeout'), { code: 'TIMEOUT' })
        rpcMock.mockImplementation(rpcAnswers({ eth_chainId: () => { throw TIMEOUT } }))

        const protocol = createProtocol(evmAccount())

        const promise = protocol.quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({ reason: ProviderErrorReason.REQUEST_TIMEOUT, message: 'The provider of the account could not report its network: request timeout' })

        rpcMock.mockImplementation(rpcAnswers())

        const quote = await protocol.quoteSwidge(TOKEN_OPTIONS)

        expect(quote.toTokenAmount).toBe(2_500_000_000n)
      })

      test('should throw if the account is not connected to a provider', async () => {
        const promise = createProtocol(evmAccount({})).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderRequiredError)
        await expect(promise).rejects.toMatchObject({ message: 'The wallet must be connected to a provider in order to perform swidge operations.' })
      })

      test('should throw if the protocol has no account', async () => {
        const promise = createProtocol(undefined).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ReadOnlyAccountRequiredError)
        await expect(promise).rejects.toMatchObject({ message: 'Swidge quotes require the protocol to be initialized with a wallet account.' })
      })

      test('should throw if the swap reverts in the estimate of the wallet', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: () => { throw new RpcError(3, 'execution reverted') } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.REVERTED, message: 'The wallet could not quote the transaction: the transaction reverts.' })
      })

      test('should throw if the account cannot pay the network fee in the estimate of the wallet', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: () => { throw new RpcError(-32000, 'insufficient funds for gas * price + value') } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({
          reason: SwidgeErrorReason.INSUFFICIENT_BALANCE,
          message: 'The wallet could not quote the transaction: the account does not have enough funds to pay the network fee.'
        })
      })

      test('should throw if the node times out while the wallet estimates the swap', async () => {
        const TIMEOUT = Object.assign(new Error('request timeout'), { code: 'TIMEOUT' })
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: () => { throw TIMEOUT } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({ reason: ProviderErrorReason.REQUEST_TIMEOUT, message: 'The wallet could not quote the transaction: request timeout', cause: TIMEOUT })
      })

      test('should throw if the node answers a call of the estimate with an error', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_getBlockByNumber: () => { throw new RpcError(-32000, 'header not found') } }))

        const promise = createProtocol(evmAccount()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.RPC_ERROR, message: 'The wallet could not quote the transaction: could not coalesce error' })
      })
    })

    describe('for a bridge', () => {
      test('should quote a bridge to a numeric chain id, resolving the same token by its fungible id', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ outputChain: 'base', bridgeFee: true })] } }))

        const quote = await createProtocol(evmAccount()).quoteSwidge({ fromToken: BRIDGE_TOKEN, toToken: BRIDGE_TOKEN, toChain: 8453, fromTokenAmount: 10n ** 18n })

        expect(quote).toEqual({
          fromTokenAmount: 10n ** 18n,
          toTokenAmount: 2_500_000_000_000_000_000_000n,
          toTokenAmountMin: 2_475_000_000_000_000_000_000n,
          fees: [
            DUMMY_NETWORK_FEE,
            { ...DUMMY_PROTOCOL_FEE, chain: 'ethereum' },
            { type: 'protocol', amount: 2_000_000_000_000_000n, token: 'eth', chain: 'ethereum', included: false, description: 'Bridge provider fee' }
          ],
          estimatedDuration: 30
        })
        expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest(`/v1/fungibles/${BRIDGE_TOKEN}`))
        expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest(
          `/v1/swap/quotes/?from=${ACCOUNT_ADDRESS}&to=${ACCOUNT_ADDRESS}&input%5Bchain_id%5D=ethereum&input%5Bfungible_id%5D=${BRIDGE_TOKEN}&input%5Bamount%5D=1&output%5Bchain_id%5D=base&output%5Bfungible_id%5D=${BRIDGE_TOKEN}`
        ))
      })

      test('should report a fee on the chain on which its token was found', async () => {
        const QUOTE = makeQuote({ outputChain: 'base', bridgeFee: true })
        QUOTE.attributes.bridge_fee.fungible.id = 'base-fee-token-id'
        QUOTE.attributes.bridge_fee.amount.quantity = '1.5'
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const quote = await createProtocol(evmAccount()).quoteSwidge({ ...TOKEN_OPTIONS, toToken: TOKEN_OUT_ON_BASE, toChain: 'base' })

        expect(quote.fees).toEqual([
          DUMMY_NETWORK_FEE,
          { ...DUMMY_PROTOCOL_FEE, chain: 'base' },
          { type: 'protocol', amount: 1_500_000n, token: 'base-fee-token-id', chain: 'base', included: false, description: 'Bridge provider fee' }
        ])
      })
    })

    describe('with an ERC-4337 account', () => {
      test('should quote the approval and the swap as one user operation', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS, approve: true })] } }))

        const quote = await createProtocol(erc4337Account()).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([{ ...DUMMY_NETWORK_FEE, amount: 1_166_400_000_000_000n }, DUMMY_PROTOCOL_FEE])
        expect(bundlerMock).toHaveBeenCalledWith(BUNDLER_URL, 'eth_estimateUserOperationGas', [ESTIMATED_BATCH_OPERATION, ENTRYPOINT])
      })

      test('should quote the network fee in the paymaster token', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))

        const quote = await createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG)).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([{ ...DUMMY_NETWORK_FEE, amount: 4_600_800n, token: 'paymaster-token-id' }, DUMMY_PROTOCOL_FEE])
      })

      test('should quote a sponsored user operation without a network fee', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))

        const quote = await createProtocol(erc4337Account({ isSponsored: true, paymasterUrl: PAYMASTER_URL })).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([{ ...DUMMY_NETWORK_FEE, amount: 0n }, DUMMY_PROTOCOL_FEE])
      })

      test('should throw if the paymaster reports that the account cannot pay it (AA50)', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))
        bundlerMock.mockImplementation(bundlerAnswers({ eth_estimateUserOperationGas: () => { throw new RpcError(-32500, 'AA50 postOp reverted') } }))

        const promise = createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG)).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({
          reason: SwidgeErrorReason.INSUFFICIENT_BALANCE,
          message: 'The wallet could not quote the transaction: the account does not have enough funds to pay the network fee.'
        })
      })

      test('should throw if the user operation reverts in the estimate of the bundler', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))
        bundlerMock.mockImplementation(bundlerAnswers({ eth_estimateUserOperationGas: () => { throw new RpcError(-32521, 'execution reverted') } }))

        const promise = createProtocol(erc4337Account()).quoteSwidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.REVERTED, message: 'The wallet could not quote the transaction: the transaction reverts.' })
      })
    })
  })

  describe('swidge', () => {
    describe('with a standard account', () => {
      // The approval costs 50,000 gas, the swap 210,000 gas, at a fee rate of 3 gwei.
      const estimateGas = ([tx]) => tx.to === TOKEN_IN.toLowerCase() ? '0xc350' : '0x33450'

      const APPROVAL_FEE = 150_000_000_000_000n
      const SWAP_FEE = 630_000_000_000_000n

      test('should execute a same-chain swap', async () => {
        const result = await createProtocol(evmAccount()).swidge(TOKEN_OPTIONS)

        expect(result).toEqual({
          id: DUMMY_SWAP_HASH,
          hash: DUMMY_SWAP_HASH,
          fees: [{ ...DUMMY_NETWORK_FEE, amount: SWAP_FEE }, DUMMY_PROTOCOL_FEE],
          transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }],
          fromTokenAmount: 10n ** 18n,
          toTokenAmount: 2_500_000_000n,
          toTokenAmountMin: 2_475_000_000n
        })
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_sendRawTransaction', [SIGNED_SWAP])
      })

      test('should send the approval, wait until it is confirmed, then send the swap', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const result = await createProtocol(evmAccount(), { approvalPollIntervalMs: 0 }).swidge(TOKEN_OPTIONS)

        expect(result).toEqual({
          id: DUMMY_SWAP_HASH,
          hash: DUMMY_SWAP_HASH,
          fees: [{ ...DUMMY_NETWORK_FEE, amount: APPROVAL_FEE + SWAP_FEE }, DUMMY_PROTOCOL_FEE],
          transactions: [
            { hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' },
            { hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }
          ],
          fromTokenAmount: 10n ** 18n,
          toTokenAmount: 2_500_000_000n,
          toTokenAmountMin: 2_475_000_000n
        })
        expect(rpcMock.mock.calls.filter(([, method]) => method === 'eth_sendRawTransaction')).toEqual([
          [RPC_URL, 'eth_sendRawTransaction', [SIGNED_APPROVE]],
          [RPC_URL, 'eth_sendRawTransaction', [SIGNED_SWAP]]
        ])
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_getTransactionReceipt', [DUMMY_APPROVE_HASH])
      })

      test('should approve only the input amount when the quote approves more', async () => {
        const QUOTE = makeQuote({ approve: true })
        QUOTE.attributes.transaction_approve.evm.data = encodeApprove(ROUTER, 2n ** 256n - 1n)
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        await createProtocol(evmAccount(), { approvalPollIntervalMs: 0 }).swidge(TOKEN_OPTIONS)

        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_sendRawTransaction', [SIGNED_APPROVE])
      })

      test('should throw with the approval if the swap quoted after the approval exceeds maxNetworkFeeBps', async () => {
        // 1,000,000 gas for the swap: the estimate of Zerion (287.5 bps with the approval) passes the cap, the
        // quote of the wallet after the approval (412.5 bps) does not.
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: ([tx]) => tx.to === TOKEN_IN.toLowerCase() ? '0xc350' : '0x7a120' }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const promise = createProtocol(evmAccount(), { approvalPollIntervalMs: 0, maxNetworkFeeBps: 300 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({
          message: 'The network fee (412.5 bps) exceeds maxNetworkFeeBps (300).',
          transactions: [{ hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' }]
        })
        expect(rpcMock).not.toHaveBeenCalledWith(RPC_URL, 'eth_sendRawTransaction', [SIGNED_SWAP])
      })

      test('should throw with the approval if the swap reverts once the approval is confirmed', async () => {
        rpcMock.mockImplementation(rpcAnswers({
          eth_estimateGas: ([tx]) => {
            if (tx.to === TOKEN_IN.toLowerCase()) return '0xc350'

            throw new RpcError(3, 'execution reverted')
          }
        }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const promise = createProtocol(evmAccount(), { approvalPollIntervalMs: 0 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.REVERTED,
          message: 'The wallet refused to send the transaction: the transaction reverts.',
          transactions: [{ hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' }]
        })
      })

      test('should throw with the approval if the approval reverts', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas, eth_getTransactionReceipt: ([hash]) => rpcReceipt(hash, { status: '0x0' }) }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const promise = createProtocol(evmAccount(), { approvalPollIntervalMs: 0 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.APPROVAL_REVERTED,
          message: `The approval transaction ('${DUMMY_APPROVE_HASH}') reverted.`,
          transactions: [{ hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' }]
        })
      })

      test('should throw with the approval if another transaction with its nonce replaced it', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas, eth_getTransactionReceipt: null, eth_getTransactionCount: '0x6' }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const promise = createProtocol(evmAccount(), { approvalPollIntervalMs: 0 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.APPROVAL_DROPPED,
          message: `The approval transaction ('${DUMMY_APPROVE_HASH}') was replaced by another transaction with its nonce.`,
          transactions: [{ hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' }]
        })
        expect(rpcMock.mock.calls.filter(([, method, params]) => method === 'eth_getTransactionByHash' && params[0] === DUMMY_APPROVE_HASH)).toHaveLength(2)
      })

      test('should throw with the approval if the approval is not confirmed in time', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas, eth_getTransactionReceipt: null }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const promise = createProtocol(evmAccount(), { approvalTimeoutMs: 0 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.APPROVAL_TIMEOUT,
          message: `The approval transaction ('${DUMMY_APPROVE_HASH}') was not confirmed within 0ms.`,
          transactions: [{ hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' }]
        })
      })

      test('should keep waiting for the approval while the node does not know it, or fails to answer', async () => {
        const TIMEOUT = Object.assign(new Error('request timeout'), { code: 'TIMEOUT' })
        let lookups = 0
        rpcMock.mockImplementation(rpcAnswers({
          eth_estimateGas: estimateGas,
          eth_getTransactionByHash: ([hash]) => hash === DUMMY_APPROVE_HASH && lookups < 2 ? null : rpcTransaction(hash),
          eth_getTransactionReceipt: ([hash]) => {
            if (hash !== DUMMY_APPROVE_HASH) return rpcReceipt(hash)

            lookups++

            if (lookups === 1) return null

            if (lookups === 2) throw TIMEOUT

            return rpcReceipt(hash)
          }
        }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const result = await createProtocol(evmAccount(), { approvalPollIntervalMs: 0 }).swidge(TOKEN_OPTIONS)

        expect(result.transactions).toEqual([
          { hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' },
          { hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }
        ])
        expect(lookups).toBe(3)
      })

      test('should time out with the last failure of the node as the cause', async () => {
        const TIMEOUT = Object.assign(new Error('request timeout'), { code: 'TIMEOUT' })
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas, eth_getTransactionReceipt: () => { throw TIMEOUT } }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const promise = createProtocol(evmAccount(), { approvalTimeoutMs: 0 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.APPROVAL_TIMEOUT,
          message: `The approval transaction ('${DUMMY_APPROVE_HASH}') was not confirmed within 0ms.`,
          cause: { reason: ProviderErrorReason.REQUEST_TIMEOUT, message: `The approval transaction ('${DUMMY_APPROVE_HASH}') could not be read: request timeout`, cause: TIMEOUT },
          transactions: [{ hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' }]
        })
      })

      test('should wrap an error that cannot carry the sent transactions', async () => {
        const FROZEN = Object.freeze(new Error('dummy frozen failure'))
        rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas, eth_getTransactionReceipt: () => { throw FROZEN } }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

        const promise = createProtocol(evmAccount(), { approvalPollIntervalMs: 0 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.INCOMPLETE_EXECUTION,
          message: 'The swidge failed after it sent 1 transaction(s): Error: dummy frozen failure',
          cause: FROZEN,
          transactions: [{ hash: DUMMY_APPROVE_HASH, chain: 'ethereum', type: 'approval' }]
        })
      })

      test('should throw if the provider of the account is on another chain than the quote', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_chainId: '0x2105' }))

        const promise = createProtocol(evmAccount({ chainId: 1, provider: new JsonRpcProvider(RPC_URL) })).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.CHAIN_MISMATCH,
          message: "The provider of the account is on chain 8453, but the quote is for chain 'ethereum'."
        })
        expect(rpcMock).not.toHaveBeenCalledWith(RPC_URL, 'eth_sendRawTransaction', expect.anything())
      })

      test('should throw if the quoted minimum output is below minAmountOut', async () => {
        const promise = createProtocol(evmAccount()).swidge({ ...TOKEN_OPTIONS, minAmountOut: 2_475_000_001n })

        await expect(promise).rejects.toBeInstanceOf(ZerionQuoteError)
        await expect(promise).rejects.toMatchObject({
          reason: SwidgeErrorReason.COULD_NOT_MET_THRESHOLD,
          message: 'The quoted minimum output (2475000000) is below the requested minAmountOut (2475000001).'
        })
      })

      test('should execute a swap whose quoted minimum output meets minAmountOut', async () => {
        const result = await createProtocol(evmAccount()).swidge({ ...TOKEN_OPTIONS, minAmountOut: 2_475_000_000 })

        expect(result.hash).toBe(DUMMY_SWAP_HASH)
      })

      test.each([
        [{ maxNetworkFeeBps: 100 }, {}, 'The network fee (157.5 bps) exceeds maxNetworkFeeBps (100).'],
        [{ maxNetworkFeeBps: 100 }, { maxNetworkFeeBps: undefined }, 'The network fee (157.5 bps) exceeds maxNetworkFeeBps (100).'],
        [{}, { maxNetworkFeeBps: 150n }, 'The network fee (157.5 bps) exceeds maxNetworkFeeBps (150).'],
        [{ maxProtocolFeeBps: 50 }, {}, 'The protocol and bridge fees (80.0 bps) exceed maxProtocolFeeBps (50).'],
        [{ maxProtocolFeeBps: 50 }, { maxProtocolFeeBps: undefined, maxNetworkFeeBps: undefined }, 'The protocol and bridge fees (80.0 bps) exceed maxProtocolFeeBps (50).']
      ])('should throw if a fee exceeds its cap (configured %p, per call %p)', async (configured, perCall, message) => {
        const promise = createProtocol(evmAccount(), configured).swidge(TOKEN_OPTIONS, perCall)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({ message })
        expect(rpcMock).not.toHaveBeenCalledWith(RPC_URL, 'eth_sendRawTransaction', expect.anything())
      })

      test('should count the bridge fee in maxProtocolFeeBps', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ bridgeFee: true })] } }))

        const promise = createProtocol(evmAccount(), { maxProtocolFeeBps: 500 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({ message: 'The protocol and bridge fees (580.0 bps) exceed maxProtocolFeeBps (500).' })
      })

      test.each([
        [{ maxNetworkFeeBps: 200, maxProtocolFeeBps: 100 }, {}],
        [{ maxNetworkFeeBps: 100 }, { maxNetworkFeeBps: 200 }],
        [{ maxNetworkFeeBps: 2n ** 64n }, {}]
      ])('should execute a swap whose fees are within the caps (configured %p, per call %p)', async (configured, perCall) => {
        const result = await createProtocol(evmAccount(), configured).swidge(TOKEN_OPTIONS, perCall)

        expect(result.hash).toBe(DUMMY_SWAP_HASH)
      })

      test.each([
        ['maxNetworkFeeBps', -1],
        ['maxProtocolFeeBps', Number.NaN]
      ])('should throw if the per-call %s is %p', async (name, value) => {
        const promise = createProtocol(evmAccount()).swidge(TOKEN_OPTIONS, { [name]: value })

        await expect(promise).rejects.toBeInstanceOf(ValueError)
        await expect(promise).rejects.toMatchObject({ message: `The '${name}' option must be a finite, non-negative number or a non-negative bigint.` })
      })

      test.each([
        ['the input has no USD value', (quote) => { delete quote.attributes.input_amount.usd_value }, { maxProtocolFeeBps: 100 }, 'The configured fee cap cannot be verified because the quote has no valid input USD value.'],
        ['the network fee has no USD value', (quote) => { delete quote.attributes.network_fee.amount.usd_value }, { maxNetworkFeeBps: 1000 }, 'maxNetworkFeeBps cannot be verified because the quote has no valid network-fee USD value.'],
        ['the estimate of Zerion is zero', (quote) => { quote.attributes.network_fee.amount.quantity = '0' }, { maxNetworkFeeBps: 1000 }, 'maxNetworkFeeBps cannot be verified from a zero provider network-fee estimate.'],
        ['the protocol fee has no USD value', (quote) => { delete quote.attributes.protocol_fee.amount.usd_value }, { maxProtocolFeeBps: 1000 }, 'maxProtocolFeeBps cannot be verified because the protocol fee has no valid USD value.']
      ])('should throw if a fee cap is set and %s', async (_, change, caps, message) => {
        const QUOTE = makeQuote()
        change(QUOTE)
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [QUOTE] } }))

        const promise = createProtocol(evmAccount(), caps).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({ message })
      })

      test('should throw an insufficient balance error if the account was created with one rpc url and the rpc refuses the broadcast', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_sendRawTransaction: () => { throw new RpcError(-32000, 'insufficient funds for gas * price + value: balance 0, tx cost 1000000000000000000') } }))

        const promise = createProtocol(evmAccount()).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({
          reason: SwidgeErrorReason.INSUFFICIENT_BALANCE,
          message: 'The wallet refused to send the transaction: the account does not have enough funds to pay the network fee.',
          transactions: []
        })
        expect(rpcMock.mock.calls.filter(([, method]) => method === 'eth_sendRawTransaction')).toHaveLength(1)
      })

      // A wallet manager gives its accounts a provider object, which does not
      // show whether it sends a call again on another rpc.
      test('should report an unknown broadcast outcome if the account has a provider object and the rpc refuses the broadcast', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_sendRawTransaction: () => { throw new RpcError(-32000, 'insufficient funds for gas * price + value: balance 0, tx cost 1000000000000000000') } }))

        const promise = createProtocol(evmAccount({ provider: new JsonRpcProvider(RPC_URL) })).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.BROADCAST_OUTCOME_UNKNOWN,
          message: 'The outcome of the transaction broadcast is unknown, the transaction may have been sent: insufficient funds for intrinsic transaction cost (transaction="' + SIGNED_SWAP + '", info={ "error": { "code": -32000, "message": "insufficient funds for gas * price + value: balance 0, tx cost 1000000000000000000" } }, code=INSUFFICIENT_FUNDS, version=6.17.0)',
          transactions: []
        })
      })

      // The first rpc may have broadcast the transaction before its answer was
      // lost, so no answer of the second rpc proves that the send was refused.
      test.each([
        ['a json-rpc error', new RpcError(-32603, 'internal error'), 'UNKNOWN_ERROR'],
        ['insufficient funds', new RpcError(-32000, 'insufficient funds for gas * price + value: balance 0, tx cost 1000000000000000000'), 'INSUFFICIENT_FUNDS'],
        ['an unavailable method', new RpcError(-32601, 'the method eth_sendRawTransaction does not exist/is not available'), 'UNSUPPORTED_OPERATION']
      ])('should report an unknown broadcast outcome if the first rpc times out and the second answers %s', async (_, answer, code) => {
        const TIMEOUT = Object.assign(new Error('request timeout'), { code: 'TIMEOUT' })
        rpcMock.mockImplementation(rpcAnswers({ eth_sendRawTransaction: (params, url) => { throw url === RPC_URL ? TIMEOUT : answer } }))

        const promise = createProtocol(evmAccount({ provider: [RPC_URL, SECOND_RPC_URL] })).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.BROADCAST_OUTCOME_UNKNOWN, cause: { code }, transactions: [] })
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_sendRawTransaction', [SIGNED_SWAP])
        expect(rpcMock).toHaveBeenCalledWith(SECOND_RPC_URL, 'eth_sendRawTransaction', [SIGNED_SWAP])
      })

      test('should report an unknown broadcast outcome if a node already knows the transaction', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_sendRawTransaction: () => { throw new RpcError(-32000, 'already known') } }))

        const promise = createProtocol(evmAccount()).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.BROADCAST_OUTCOME_UNKNOWN, transactions: [] })
      })

      test('should throw a provider error if the rpcs refuse a call that comes before the broadcast', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_getTransactionCount: () => { throw new RpcError(-32000, 'header not found') } }))

        const promise = createProtocol(evmAccount({ provider: [RPC_URL, SECOND_RPC_URL] })).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.RPC_ERROR,
          message: 'The wallet refused to send the transaction: could not coalesce error',
          transactions: []
        })
        expect(rpcMock).not.toHaveBeenCalledWith(expect.anything(), 'eth_sendRawTransaction', expect.anything())
      })

      test('should throw an insufficient balance error if the estimate of the send reports insufficient funds', async () => {
        let estimates = 0
        rpcMock.mockImplementation(rpcAnswers({
          eth_estimateGas: () => {
            if (estimates++ === 0) return '0x33450'

            throw new RpcError(-32000, 'insufficient funds for gas * price + value')
          }
        }))

        const promise = createProtocol(evmAccount({ provider: [RPC_URL, SECOND_RPC_URL] })).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({ reason: SwidgeErrorReason.INSUFFICIENT_BALANCE, transactions: [] })
        expect(rpcMock).not.toHaveBeenCalledWith(expect.anything(), 'eth_sendRawTransaction', expect.anything())
      })

      test('should throw a reverted swidge error if the swap reverts in the estimate of the send', async () => {
        let estimates = 0
        rpcMock.mockImplementation(rpcAnswers({
          eth_estimateGas: () => {
            if (estimates++ === 0) return '0x33450'

            throw new RpcError(3, 'execution reverted')
          }
        }))

        const promise = createProtocol(evmAccount()).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(SwidgeError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.REVERTED,
          message: 'The wallet refused to send the transaction: the transaction reverts.',
          transactions: []
        })
      })

      describe('when it holds the signed fee to maxNetworkFeeBps', () => {
        // The priority fee is 1 gwei for the quote, then `later` gwei: the fee
        // rate of 3 gwei (twice the base fee plus the priority fee) rises.
        const risingPriorityFee = (...later) => {
          const fees = [1n, ...later]

          return () => ethers.toQuantity((fees.length > 1 ? fees.shift() : fees[0]) * 1_000_000_000n)
        }

        const sentTransactions = () => rpcMock.mock.calls
          .filter(([, method]) => method === 'eth_sendRawTransaction')
          .map(([, , [raw]]) => ethers.Transaction.from(raw))

        test('should refuse to send the swap if its fee rises above maxNetworkFeeBps', async () => {
          rpcMock.mockImplementation(rpcAnswers({ eth_maxPriorityFeePerGas: risingPriorityFee(2n) }))

          const promise = createProtocol(evmAccount(), { maxNetworkFeeBps: 200 }).swidge(TOKEN_OPTIONS)

          await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
          await expect(promise).rejects.toMatchObject({ message: 'The network fee (210.0 bps) exceeds maxNetworkFeeBps (200).', transactions: [] })
          expect(rpcMock).not.toHaveBeenCalledWith(RPC_URL, 'eth_sendRawTransaction', expect.anything())
        })

        test('should sign the checked gas price on a network without EIP-1559 fees', async () => {
          const { baseFeePerGas: _, ...LEGACY_BLOCK } = DUMMY_BLOCK
          rpcMock.mockImplementation(rpcAnswers({ eth_getBlockByNumber: LEGACY_BLOCK }))

          const result = await createProtocol(evmAccount(), { maxNetworkFeeBps: 200 }).swidge(TOKEN_OPTIONS)

          expect(sentTransactions()).toEqual([expect.objectContaining({ type: 0, gasLimit: 210_000n, gasPrice: 2_000_000_000n })])
          expect(result.fees[0].amount).toBe(420_000_000_000_000n)
        })

        test('should keep the estimate of Zerion for the swap free when it sends the approval', async () => {
          // The approval rises from 37.5 to 62.5 bps: with the 250 bps that Zerion estimates for the swap, 312.5 bps.
          rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas, eth_maxPriorityFeePerGas: risingPriorityFee(3n) }))
          zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

          const promise = createProtocol(evmAccount(), { approvalPollIntervalMs: 0, maxNetworkFeeBps: 300 }).swidge(TOKEN_OPTIONS)

          await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
          await expect(promise).rejects.toMatchObject({ message: 'The network fee (312.5 bps) exceeds maxNetworkFeeBps (300).', transactions: [] })
          expect(rpcMock).not.toHaveBeenCalledWith(RPC_URL, 'eth_sendRawTransaction', expect.anything())
        })

        test('should send the swap after the approval if both fit maxNetworkFeeBps', async () => {
          // 37.5 bps for the approval at 3 gwei, then 210 bps for the swap at 4 gwei: 247.5 bps.
          rpcMock.mockImplementation(rpcAnswers({ eth_estimateGas: estimateGas, eth_maxPriorityFeePerGas: risingPriorityFee(1n, 2n) }))
          zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ approve: true })] } }))

          const result = await createProtocol(evmAccount(), { approvalPollIntervalMs: 0, maxNetworkFeeBps: 300 }).swidge(TOKEN_OPTIONS)

          expect(sentTransactions().map(tx => tx.maxFeePerGas)).toEqual([3_000_000_000n, 4_000_000_000n])
          expect(result.fees[0].amount).toBe(APPROVAL_FEE + 840_000_000_000_000n)
        })
      })

      test('should pass the fee cap error of the wallet through', async () => {
        const promise = createProtocol(evmAccount({ provider: RPC_URL, transactionMaxFee: 1n })).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({ message: 'Exceeded maximum fee cost for transaction operation.', transactions: [] })
      })

      test('should report an unknown broadcast outcome if the wallet reports a provider timeout', async () => {
        const FAILURE = new WalletProviderError('The provider timed out.', { reason: ProviderErrorReason.REQUEST_TIMEOUT })

        const promise = createProtocol(track(new WalletAccountEvm(new DummySigner(FAILURE), { provider: RPC_URL }))).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.BROADCAST_OUTCOME_UNKNOWN,
          message: 'The outcome of the transaction broadcast is unknown, the transaction may have been sent: The provider timed out.',
          cause: FAILURE,
          transactions: []
        })
      })

      test('should throw if the account has been disposed', async () => {
        const account = evmAccount()
        account.dispose()

        const promise = createProtocol(account).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(DisposalError)
        await expect(promise).rejects.toMatchObject({ message: 'The account has been disposed.', transactions: [] })
      })

      test('should throw if the account is read-only', async () => {
        const promise = createProtocol(track(new WalletAccountReadOnlyEvm(ACCOUNT_ADDRESS, { provider: RPC_URL }))).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(AccountRequiredError)
        await expect(promise).rejects.toMatchObject({ message: "The 'swidge(options)' method requires the protocol to be initialized with a non read-only evm account." })
      })

      test('should throw if the protocol has no account', async () => {
        const promise = createProtocol(undefined).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(AccountRequiredError)
        await expect(promise).rejects.toMatchObject({ message: "The 'swidge(options)' method requires the protocol to be initialized with a non read-only evm account." })
      })
    })

    describe('for a bridge', () => {
      test('should return an id with the source and destination chains', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ outputChain: 'base' })] } }))

        const result = await createProtocol(evmAccount()).swidge({ ...TOKEN_OPTIONS, toToken: TOKEN_OUT_ON_BASE, toChain: 'base' })

        expect(result.id).toBe(`ethereum:base:${DUMMY_SWAP_HASH}`)
        expect(result.hash).toBe(DUMMY_SWAP_HASH)
      })
    })

    describe('with an ERC-4337 account', () => {
      test('should send the approval and the swap in one user operation', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS, approve: true })] } }))

        const result = await createProtocol(erc4337Account()).swidge(TOKEN_OPTIONS)

        expect(result).toEqual({
          id: DUMMY_SWAP_HASH,
          hash: DUMMY_SWAP_HASH,
          fees: [{ ...DUMMY_NETWORK_FEE, amount: 1_166_400_000_000_000n }, DUMMY_PROTOCOL_FEE],
          transactions: [
            { hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'approval' },
            { hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }
          ],
          fromTokenAmount: 10n ** 18n,
          toTokenAmount: 2_500_000_000n,
          toTokenAmountMin: 2_475_000_000n
        })
        expect(bundlerMock).toHaveBeenCalledWith(BUNDLER_URL, 'eth_sendUserOperation', [SENT_BATCH_OPERATION, ENTRYPOINT])
        expect(rpcMock).not.toHaveBeenCalledWith(expect.anything(), 'eth_sendRawTransaction', expect.anything())
      })

      test('should refuse the user operation if its fee rises above maxNetworkFeeBps when the account builds it again', async () => {
        // The quote of the operation costs 291.6 bps. Before the send, another operation takes its nonce, so the
        // account builds it again, at a higher gas price.
        let quoted = false
        rpcMock.mockImplementation(rpcAnswers({
          eth_gasPrice: () => quoted ? '0xee6b2800' : '0x77359400',
          eth_call: () => '0x' + (quoted ? '01' : '00').padStart(64, '0')
        }))
        bundlerMock.mockImplementation(bundlerAnswers({
          eth_estimateUserOperationGas: () => {
            quoted = true

            return DUMMY_BUNDLER_RESULTS.eth_estimateUserOperationGas
          }
        }))
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS, approve: true })] } }))

        const promise = createProtocol(erc4337Account(), { maxNetworkFeeBps: 300 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({ message: 'Exceeded maximum fee cost for transaction operation.', transactions: [] })
        expect(bundlerMock).not.toHaveBeenCalledWith(BUNDLER_URL, 'eth_sendUserOperation', expect.anything())
      })

      test('should send the user operation if its fee stays within maxNetworkFeeBps', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS, approve: true })] } }))

        const result = await createProtocol(erc4337Account(), { maxNetworkFeeBps: 300 }).swidge(TOKEN_OPTIONS)

        expect(result.fees[0].amount).toBe(1_166_400_000_000_000n)
        expect(bundlerMock).toHaveBeenCalledWith(BUNDLER_URL, 'eth_sendUserOperation', [SENT_BATCH_OPERATION, ENTRYPOINT])
      })

      test('should send a single call when no approval is needed', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))

        const result = await createProtocol(erc4337Account()).swidge(TOKEN_OPTIONS)

        expect(result.transactions).toEqual([{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }])
      })

      test('should pay the network fee in the paymaster token that the call configures', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))

        const result = await createProtocol(erc4337Account()).swidge(TOKEN_OPTIONS, { ...PAYMASTER_TOKEN_CONFIG, useNativeCoins: false })

        expect(result.fees).toEqual([{ ...DUMMY_NETWORK_FEE, amount: 4_600_800n, token: 'paymaster-token-id' }, DUMMY_PROTOCOL_FEE])
        expect(bundlerMock).toHaveBeenCalledWith(PAYMASTER_URL, 'pimlico_getTokenQuotes', [{ tokens: [PAYMASTER_TOKEN] }, ENTRYPOINT, '0x1'])
      })

      test('should throw if the paymaster-token fee exceeds maxNetworkFeeBps', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))

        const promise = createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG), { maxNetworkFeeBps: 400 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({ message: 'The network fee (460.1 bps) exceeds maxNetworkFeeBps (400).' })
      })

      test('should execute if the paymaster-token fee is within maxNetworkFeeBps', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))

        const result = await createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG), { maxNetworkFeeBps: 500 }).swidge(TOKEN_OPTIONS)

        expect(result.hash).toBe(DUMMY_SWAP_HASH)
        expect(zerionFetchMock.mock.calls.filter(([url]) => url === zerionRequest(`/v1/fungibles/by-implementation?implementation=ethereum%3A${PAYMASTER_TOKEN.toLowerCase()}`)[0])).toHaveLength(2)
      })

      test('should not read the price of the paymaster token if no network fee cap is set', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))

        await createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG)).swidge(TOKEN_OPTIONS)

        expect(zerionFetchMock.mock.calls.filter(([url]) => url === zerionRequest(`/v1/fungibles/by-implementation?implementation=ethereum%3A${PAYMASTER_TOKEN.toLowerCase()}`)[0])).toHaveLength(1)
      })

      test('should throw if maxNetworkFeeBps cannot be verified because Zerion has no price for the paymaster token', async () => {
        const { market_data: _, ...attributes } = DUMMY_PAYMASTER_TOKEN.attributes
        zerionFetchMock.mockImplementation(zerionApi({
          quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] },
          byImplementation: { ...DUMMY_FUNGIBLES_BY_IMPLEMENTATION, [`ethereum:${PAYMASTER_TOKEN.toLowerCase()}`]: { ...DUMMY_PAYMASTER_TOKEN, attributes } }
        }))

        const promise = createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG), { maxNetworkFeeBps: 1000 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({ message: `maxNetworkFeeBps cannot be verified because the paymaster token ('${PAYMASTER_TOKEN.toLowerCase()}') has no known decimals or USD price.` })
      })

      test('should label the fee with the paymaster token address if Zerion does not know the token', async () => {
        const { [`ethereum:${PAYMASTER_TOKEN.toLowerCase()}`]: _, ...byImplementation } = DUMMY_FUNGIBLES_BY_IMPLEMENTATION
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] }, byImplementation }))

        const quote = await createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG)).quoteSwidge(TOKEN_OPTIONS)

        expect(quote.fees).toEqual([{ ...DUMMY_NETWORK_FEE, amount: 4_600_800n, token: PAYMASTER_TOKEN.toLowerCase() }, DUMMY_PROTOCOL_FEE])
      })

      test('should throw if maxNetworkFeeBps cannot be verified because Zerion does not know the paymaster token', async () => {
        const { [`ethereum:${PAYMASTER_TOKEN.toLowerCase()}`]: _, ...byImplementation } = DUMMY_FUNGIBLES_BY_IMPLEMENTATION
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] }, byImplementation }))

        const promise = createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG), { maxNetworkFeeBps: 1000 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(MaximumFeeExceededError)
        await expect(promise).rejects.toMatchObject({ message: `maxNetworkFeeBps cannot be verified because the paymaster token ('${PAYMASTER_TOKEN}') has no known decimals or USD price.` })
      })

      test('should throw if the Zerion API fails to report the price of the paymaster token', async () => {
        let lookups = 0
        const api = zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } })
        zerionFetchMock.mockImplementation(async (url) => {
          if (url.endsWith(`implementation=ethereum%3A${PAYMASTER_TOKEN.toLowerCase()}`) && lookups++ > 0) {
            return jsonResponse({ errors: [{ title: 'Bad Request', detail: 'Malformed parameters' }] }, 400)
          }

          return await api(url)
        })

        const promise = createProtocol(erc4337Account(PAYMASTER_TOKEN_CONFIG), { maxNetworkFeeBps: 1000 }).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.BAD_REQUEST, code: 'Bad Request', status: 400, message: 'Malformed parameters' })
      })

      test('should report a sponsored user operation without a network fee', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))

        const result = await createProtocol(erc4337Account({ isSponsored: true, paymasterUrl: PAYMASTER_URL })).swidge(TOKEN_OPTIONS)

        expect(result.fees).toEqual([{ ...DUMMY_NETWORK_FEE, amount: 0n }, DUMMY_PROTOCOL_FEE])
      })

      test('should throw a provider error if the bundler refuses the user operation', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))
        bundlerMock.mockImplementation(bundlerAnswers({ eth_sendUserOperation: () => { throw new RpcError(-32500, 'AA23 reverted') } }))

        const promise = createProtocol(erc4337Account()).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.RPC_ERROR,
          message: 'The wallet refused to send the transaction: bundler eth_sendUserOperation rpc call failed',
          transactions: []
        })
      })

      test('should report an unknown broadcast outcome if the request to the bundler fails', async () => {
        zerionFetchMock.mockImplementation(zerionApi({ quotes: { data: [makeQuote({ from: SAFE_ADDRESS })] } }))
        bundlerMock.mockImplementation(bundlerAnswers({ eth_sendUserOperation: () => { throw new TypeError('fetch failed') } }))

        const promise = createProtocol(erc4337Account()).swidge(TOKEN_OPTIONS)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.BROADCAST_OUTCOME_UNKNOWN, transactions: [] })
      })
    })
  })

  describe('getSwidgeStatus', () => {
    describe('with a standard account', () => {
      test('should report a same-chain swap whose transaction succeeded as completed', async () => {
        const result = await createProtocol(evmAccount()).getSwidgeStatus(DUMMY_SWAP_HASH)

        expect(result).toEqual({ status: 'completed', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_getTransactionByHash', [DUMMY_SWAP_HASH])
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_getTransactionReceipt', [DUMMY_SWAP_HASH])
      })

      test('should report a same-chain id with both chains as completed', async () => {
        const result = await createProtocol(evmAccount()).getSwidgeStatus(`ethereum:ethereum:${DUMMY_SWAP_HASH}`)

        expect(result).toEqual({ status: 'completed', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
      })

      test('should look up the status with a read-only account', async () => {
        const result = await createProtocol(track(new WalletAccountReadOnlyEvm(ACCOUNT_ADDRESS, { provider: RPC_URL }))).getSwidgeStatus(DUMMY_SWAP_HASH)

        expect(result).toEqual({ status: 'completed', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
      })

      test.each([
        ['a bridge id', `ethereum:base:${DUMMY_SWAP_HASH}`, undefined],
        ['a hash with chain hints', DUMMY_SWAP_HASH, { fromChain: 1, toChain: 'base' }]
      ])('should report a bridge whose source transaction succeeded as pending (%s)', async (_, id, options) => {
        const result = await createProtocol(evmAccount()).getSwidgeStatus(id, options)

        expect(result).toEqual({ status: 'pending', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
      })

      test('should report a reverted source transaction as failed', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_getTransactionReceipt: ([hash]) => rpcReceipt(hash, { status: '0x0' }) }))

        const result = await createProtocol(evmAccount()).getSwidgeStatus(DUMMY_SWAP_HASH)

        expect(result).toEqual({ status: 'failed', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
      })

      test('should report a source transaction that is not mined yet as pending', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_getTransactionReceipt: null }))

        const result = await createProtocol(evmAccount()).getSwidgeStatus(DUMMY_SWAP_HASH)

        expect(result).toEqual({ status: 'pending', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_getTransactionCount', [ACCOUNT_ADDRESS.toLowerCase(), 'latest'])
      })

      test('should report a source transaction that another transaction with its nonce replaced as cancelled', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_getTransactionReceipt: null, eth_getTransactionCount: '0x6' }))

        const result = await createProtocol(evmAccount()).getSwidgeStatus(DUMMY_SWAP_HASH)

        expect(result).toEqual({ status: 'cancelled', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
        expect(rpcMock.mock.calls.filter(([, method]) => method === 'eth_getTransactionReceipt')).toHaveLength(2)
      }, 10_000)

      test('should report a source transaction from its receipt if the node that answered first was behind', async () => {
        // The receipt only shows up a block later; a read right away still misses it.
        const minedAt = Date.now() + 1_000
        rpcMock.mockImplementation(rpcAnswers({
          eth_getTransactionReceipt: ([hash]) => Date.now() < minedAt ? null : rpcReceipt(hash),
          eth_getTransactionCount: '0x6'
        }))

        const result = await createProtocol(evmAccount()).getSwidgeStatus(DUMMY_SWAP_HASH)

        expect(result).toEqual({ status: 'completed', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
      }, 10_000)

      test('should throw if no transaction exists for the id', async () => {
        rpcMock.mockImplementation(rpcAnswers({ eth_getTransactionReceipt: null, eth_getTransactionByHash: null }))

        const promise = createProtocol(evmAccount()).getSwidgeStatus(DUMMY_SWAP_HASH)

        await expect(promise).rejects.toBeInstanceOf(NoSuchElementError)
        await expect(promise).rejects.toMatchObject({
          message: `No swidge found for id ('${DUMMY_SWAP_HASH}').`,
          cause: { name: 'NoSuchElementError', message: `No transaction found for '${DUMMY_SWAP_HASH}'.` }
        })
      })

      test('should throw if the node fails to return the transaction', async () => {
        const TIMEOUT = Object.assign(new Error('request timeout'), { code: 'TIMEOUT' })
        rpcMock.mockImplementation(rpcAnswers({ eth_getTransactionReceipt: () => { throw TIMEOUT } }))

        const promise = createProtocol(evmAccount()).getSwidgeStatus(DUMMY_SWAP_HASH)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ProviderErrorReason.REQUEST_TIMEOUT,
          message: `The transaction ('${DUMMY_SWAP_HASH}') could not be read: request timeout`,
          cause: TIMEOUT
        })
      })

      test.each([
        '',
        'not-a-hash',
        `ethereum:${DUMMY_SWAP_HASH}`,
        `a:b:ethereum:base:${DUMMY_SWAP_HASH}`,
        'ethereum:base:0x1234'
      ])('should throw if the id is %p', async (id) => {
        const promise = createProtocol(evmAccount()).getSwidgeStatus(id)

        await expect(promise).rejects.toBeInstanceOf(ValueError)
        await expect(promise).rejects.toMatchObject({ message: `Invalid swidge id ('${id}'): expected a transaction hash or 'fromChain:toChain:hash'.` })
      })

      test('should throw if Zerion does not support a chain of the id', async () => {
        const promise = createProtocol(evmAccount()).getSwidgeStatus(`ethereum:unknown-chain:${DUMMY_SWAP_HASH}`)

        await expect(promise).rejects.toBeInstanceOf(ValueError)
        await expect(promise).rejects.toMatchObject({ message: "Unknown chain ('unknown-chain'). Use a Zerion chain id (see getSupportedChains) or an EIP-155 chain id." })
      })

      test('should throw if the source chain is not the chain of the account', async () => {
        const promise = createProtocol(evmAccount()).getSwidgeStatus(`base:ethereum:${DUMMY_SWAP_HASH}`)

        await expect(promise).rejects.toBeInstanceOf(ValueError)
        await expect(promise).rejects.toMatchObject({ message: "Swidge status lookups must be performed with an account on the source chain ('base')." })
      })

      test('should throw if the account is not connected to a provider', async () => {
        const promise = createProtocol(track(new WalletAccountReadOnlyEvm(ACCOUNT_ADDRESS))).getSwidgeStatus(DUMMY_SWAP_HASH)

        await expect(promise).rejects.toBeInstanceOf(ProviderRequiredError)
        await expect(promise).rejects.toMatchObject({ message: 'The wallet must be connected to a provider in order to perform swidge operations.' })
      })

      test('should throw if the protocol has no account', async () => {
        const promise = createProtocol(undefined).getSwidgeStatus(DUMMY_SWAP_HASH)

        await expect(promise).rejects.toBeInstanceOf(ProviderRequiredError)
        await expect(promise).rejects.toMatchObject({ message: 'The protocol must be created with a wallet account that is connected to a provider to look up a swidge.' })
      })
    })

    describe('with an ERC-4337 account', () => {
      const userOperationByHash = (transactionHash) => ({
        userOperation: { ...SENT_BATCH_OPERATION, factory: undefined, factoryData: undefined },
        entryPoint: ENTRYPOINT,
        blockNumber: transactionHash ? '0x10' : null,
        blockHash: transactionHash ? DUMMY_BLOCK_HASH : null,
        transactionHash
      })

      const userOperationReceipt = (success) => ({
        userOpHash: DUMMY_SWAP_HASH,
        entryPoint: ENTRYPOINT,
        sender: SAFE_ADDRESS,
        nonce: '0x0',
        paymaster: '0x0000000000000000000000000000000000000000',
        actualGasCost: '0x5208',
        actualGasUsed: '0x5208',
        success,
        logs: [],
        receipt: rpcReceipt(DUMMY_BUNDLE_HASH, { from: ACCOUNT_ADDRESS, to: ENTRYPOINT })
      })

      beforeEach(() => {
        rpcMock.mockImplementation(rpcAnswers({
          eth_getTransactionByHash: ([hash]) => rpcTransaction(hash, { to: ENTRYPOINT }),
          eth_getTransactionReceipt: ([hash]) => rpcReceipt(hash, { to: ENTRYPOINT })
        }))
      })

      test.each([
        [true, 'completed'],
        [false, 'failed']
      ])('should read the success of the user operation, not of its bundle (%p)', async (success, status) => {
        bundlerMock.mockImplementation(bundlerAnswers({
          eth_getUserOperationByHash: userOperationByHash(DUMMY_BUNDLE_HASH),
          eth_getUserOperationReceipt: userOperationReceipt(success)
        }))

        const result = await createProtocol(erc4337Account()).getSwidgeStatus(DUMMY_SWAP_HASH)

        expect(result).toEqual({ status, transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
        expect(bundlerMock).toHaveBeenCalledWith(BUNDLER_URL, 'eth_getUserOperationByHash', [DUMMY_SWAP_HASH])
        expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_getTransactionReceipt', [DUMMY_BUNDLE_HASH])
      })

      test('should report a bridge whose user operation succeeded as pending', async () => {
        bundlerMock.mockImplementation(bundlerAnswers({
          eth_getUserOperationByHash: userOperationByHash(DUMMY_BUNDLE_HASH),
          eth_getUserOperationReceipt: userOperationReceipt(true)
        }))

        const result = await createProtocol(erc4337Account()).getSwidgeStatus(`ethereum:base:${DUMMY_SWAP_HASH}`)

        expect(result).toEqual({ status: 'pending', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
      })

      test('should report a user operation that is not bundled yet as pending', async () => {
        bundlerMock.mockImplementation(bundlerAnswers({ eth_getUserOperationByHash: userOperationByHash(null) }))

        const result = await createProtocol(erc4337Account()).getSwidgeStatus(DUMMY_SWAP_HASH)

        expect(result).toEqual({ status: 'pending', transactions: [{ hash: DUMMY_SWAP_HASH, chain: 'ethereum', type: 'source' }] })
      })

      test('should throw if the bundler does not know the user operation', async () => {
        const promise = createProtocol(erc4337Account()).getSwidgeStatus(DUMMY_SWAP_HASH)

        await expect(promise).rejects.toBeInstanceOf(NoSuchElementError)
        await expect(promise).rejects.toMatchObject({
          message: `No swidge found for id ('${DUMMY_SWAP_HASH}').`,
          cause: { name: 'NoSuchElementError', message: `No user operation found for '${DUMMY_SWAP_HASH}'.` }
        })
      })

      test('should throw if the bundler fails', async () => {
        bundlerMock.mockImplementation(bundlerAnswers({ eth_getUserOperationByHash: () => { throw new RpcError(-32603, 'internal error') } }))

        const promise = createProtocol(erc4337Account()).getSwidgeStatus(DUMMY_SWAP_HASH)

        await expect(promise).rejects.toBeInstanceOf(ProviderError)
        await expect(promise).rejects.toMatchObject({
          reason: ZerionErrorReason.RPC_ERROR,
          message: `The transaction ('${DUMMY_SWAP_HASH}') could not be read: bundler eth_getUserOperationByHash rpc call failed`
        })
      })
    })
  })

  describe('getSupportedChains', () => {
    test('should list the chains that support trading, with their native coins', async () => {
      const chains = await createProtocol(undefined).getSupportedChains()

      expect(chains).toEqual(DUMMY_SUPPORTED_CHAINS)
      expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest('/v1/chains/'))
      expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest('/v1/fungibles/by-implementation?implementation=dummychain'))
      expect(zerionFetchMock).toHaveBeenCalledTimes(2)
    })

    test('should throw if Zerion does not know the native coin of a chain', async () => {
      const { dummychain: _, ...byImplementation } = DUMMY_FUNGIBLES_BY_IMPLEMENTATION
      zerionFetchMock.mockImplementation(zerionApi({ byImplementation }))

      const promise = createProtocol(undefined).getSupportedChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.NOT_FOUND, status: 404, message: 'Fungible not found' })
    })

    test('should throw if the native coin of a chain has no deployment on it', async () => {
      zerionFetchMock.mockImplementation(zerionApi({ byImplementation: { ...DUMMY_FUNGIBLES_BY_IMPLEMENTATION, dummychain: DUMMY_ETH } }))

      const promise = createProtocol(undefined).getSupportedChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.INVALID_RESPONSE, message: "The Zerion API returned no native coin for chain ('dummychain')." })
    })

    test('should throw if the Zerion API fails, and ask it again on the next call', async () => {
      zerionFetchMock.mockImplementation(async () => jsonResponse({ errors: [{ title: 'Bad Request', detail: 'Malformed parameters' }] }, 400))

      const protocol = createProtocol(undefined)

      const promise = protocol.getSupportedChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({ reason: ZerionErrorReason.BAD_REQUEST, code: 'Bad Request', status: 400, message: 'Malformed parameters' })

      zerionFetchMock.mockImplementation(zerionApi())

      expect(await protocol.getSupportedChains()).toEqual(DUMMY_SUPPORTED_CHAINS)
    })
  })

  describe('getSupportedTokens', () => {
    const DUMMY_ETHEREUM_TOKENS = [
      { token: 'eth', chain: 'ethereum', symbol: 'ETH', decimals: 18, name: 'Ethereum' },
      { token: 'token-out-id', chain: 'ethereum', symbol: 'TOUT', decimals: 6, address: TOKEN_OUT.toLowerCase(), name: 'Token Out' }
    ]

    const DUMMY_BASE_TOKENS = [
      { token: 'eth', chain: 'base', symbol: 'ETH', decimals: 18, name: 'Ethereum' },
      { token: 'token-out-id', chain: 'base', symbol: 'TOUT', decimals: 6, address: TOKEN_OUT_ON_BASE, name: 'Token Out' }
    ]

    test('should list the top tokens of one chain', async () => {
      const tokens = await createProtocol(undefined).getSupportedTokens({ fromChain: 'ethereum' })

      expect(tokens).toEqual(DUMMY_ETHEREUM_TOKENS)
      expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest('/v1/fungibles/?filter%5Bimplementation_chain_id%5D=ethereum&sort=-market_data.market_cap'))
    })

    test('should list the tokens of the destination chain alone', async () => {
      const tokens = await createProtocol(undefined).getSupportedTokens({ toChain: 8453 })

      expect(tokens).toEqual(DUMMY_BASE_TOKENS)
      expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest('/v1/fungibles/?filter%5Bimplementation_chain_id%5D=base&sort=-market_data.market_cap'))
    })

    test('should list the tokens of both sides of a route, and ignore fromToken', async () => {
      const tokens = await createProtocol(undefined).getSupportedTokens({ fromChain: 'ethereum', fromToken: TOKEN_IN, toChain: 'base' })

      expect(tokens).toEqual([...DUMMY_ETHEREUM_TOKENS, ...DUMMY_BASE_TOKENS])
      expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest('/v1/swap/fungibles/?input%5Bchain_id%5D=ethereum&output%5Bchain_id%5D=base&direction=input'))
      expect(zerionFetchMock).toHaveBeenCalledWith(...zerionRequest('/v1/swap/fungibles/?input%5Bchain_id%5D=ethereum&output%5Bchain_id%5D=base&direction=output'))
    })

    test('should list the tokens of Ethereum without an account', async () => {
      const tokens = await createProtocol(undefined).getSupportedTokens()

      expect(tokens).toEqual(DUMMY_ETHEREUM_TOKENS)
    })

    test('should list the tokens of the chain of the provider of the account', async () => {
      rpcMock.mockImplementation(rpcAnswers({ eth_chainId: '0x2105' }))

      const tokens = await createProtocol(evmAccount()).getSupportedTokens()

      expect(tokens).toEqual(DUMMY_BASE_TOKENS)
      expect(rpcMock).toHaveBeenCalledWith(RPC_URL, 'eth_chainId', [])
    })

    test('should list the tokens of the configured chain of an ERC-4337 account', async () => {
      const tokens = await createProtocol(erc4337Account()).getSupportedTokens()

      expect(tokens).toEqual(DUMMY_ETHEREUM_TOKENS)
    })

    test('should list the tokens of Ethereum for an account that has neither a provider nor a chain', async () => {
      const tokens = await createProtocol(track(new WalletAccountReadOnlyEvm(ACCOUNT_ADDRESS))).getSupportedTokens()

      expect(tokens).toEqual(DUMMY_ETHEREUM_TOKENS)
    })

    test.each([
      [{ fromChain: 'unknown-chain' }],
      [{ toChain: 'unknown-chain' }],
      [{ fromChain: 'ethereum', toChain: 999 }]
    ])('should return no tokens for a chain that Zerion does not support (%p)', async (options) => {
      const tokens = await createProtocol(undefined).getSupportedTokens(options)

      expect(tokens).toEqual([])
    })

    test('should return no tokens if Zerion does not support the chain of the account', async () => {
      rpcMock.mockImplementation(rpcAnswers({ eth_chainId: '0x89' }))

      const tokens = await createProtocol(evmAccount()).getSupportedTokens()

      expect(tokens).toEqual([])
    })

    test('should throw if the provider of the account cannot report its network', async () => {
      const TIMEOUT = Object.assign(new Error('request timeout'), { code: 'TIMEOUT' })
      rpcMock.mockImplementation(rpcAnswers({ eth_chainId: () => { throw TIMEOUT } }))

      const promise = createProtocol(evmAccount()).getSupportedTokens()

      await expect(promise).rejects.toBeInstanceOf(ProviderError)
      await expect(promise).rejects.toMatchObject({ reason: ProviderErrorReason.REQUEST_TIMEOUT, message: 'The provider of the account could not report its network: request timeout' })
    })

    test('should throw if the Zerion API fails to list the tokens', async () => {
      const api = zerionApi()
      zerionFetchMock.mockImplementation(async (url) => url.includes('/v1/fungibles/?')
        ? jsonResponse({ errors: [{ title: 'Internal Error', detail: 'Something went wrong' }] }, 500)
        : await api(url))

      const promise = createProtocol(undefined, { maxRetries: 0 }).getSupportedTokens({ fromChain: 'ethereum' })

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({ reason: ProviderErrorReason.INTERNAL_SERVER_ERROR, code: 'Internal Error', status: 500, message: 'Something went wrong' })
    })
  })
})
