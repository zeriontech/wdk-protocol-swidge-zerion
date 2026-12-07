// Main flow from the packed module, under Node (default entry) or Bare (`bare`
// entry): WDK Core registration, getSwidgeProtocol, then a quote, and a swidge
// when SEED and LIVE_WRITE=1 are set (REAL FUNDS). Run it with
// `npm run test:packed` (Node) or `npm run test:bare` (Bare), which pack the
// module into a fresh project and run this file there.
//
//   ZERION_API_KEY      required
//   LIVE_QUOTE_ADDRESS  required: a wallet with native gas on LIVE_CHAIN (quote only)
//   LIVE_CHAIN          default: base
//   RPC_<CHAIN>         optional RPC override
//   SEED, LIVE_WRITE=1  optional: also execute a swap from the seed's first account

import WDK from '@tetherto/wdk'
import WalletManagerEvm, { WalletAccountReadOnlyEvm } from '@tetherto/wdk-wallet-evm'
import ZerionProtocol from 'wdk-protocol-swidge-zerion'

const env = process.env
const runtime = typeof Bare === 'undefined' ? 'node' : 'bare'
const version = runtime === 'bare' ? Bare.version : process.version
const chain = env.LIVE_CHAIN ?? 'base'
const rpc = env[`RPC_${chain.toUpperCase().replaceAll('-', '_')}`] ?? {
  ethereum: 'https://ethereum-rpc.publicnode.com',
  base: 'https://mainnet.base.org',
  arbitrum: 'https://arb1.arbitrum.io/rpc',
  optimism: 'https://mainnet.optimism.io'
}[chain]
const usdt = {
  ethereum: '0xdac17f958d2ee523a2206206994597c13d831ec7',
  base: '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2',
  arbitrum: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9',
  optimism: '0x94b008aa00579c1307b0ef2c499ad98a8ce58e58'
}[chain]
const amount = BigInt(env.LIVE_SWAP_AMOUNT ?? 100_000_000_000_000n)

function assert (condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`)
}

assert(env.ZERION_API_KEY, 'ZERION_API_KEY is set')
assert(env.LIVE_QUOTE_ADDRESS, 'LIVE_QUOTE_ADDRESS is set')
assert(rpc && usdt, `a known network or RPC_${chain.toUpperCase()} (got '${chain}')`)

const seed = env.SEED ?? WDK.getRandomSeedPhrase()

const wdk = new WDK(seed)
  .registerWallet(chain, WalletManagerEvm, { provider: rpc })
  .registerProtocol(chain, 'zerion', ZerionProtocol, { apiKey: env.ZERION_API_KEY })

const account = await wdk.getAccount(chain, 0)
const swidge = account.getSwidgeProtocol('zerion')

assert(swidge instanceof ZerionProtocol, 'getSwidgeProtocol returns the Zerion module')
console.log(`[${runtime}] ${version}: registered through WDK Core on ${chain}`)

const reader = new ZerionProtocol(new WalletAccountReadOnlyEvm(env.LIVE_QUOTE_ADDRESS, { provider: rpc }), { apiKey: env.ZERION_API_KEY })
const quote = await reader.quoteSwidge({ fromToken: 'native', toToken: usdt, fromTokenAmount: amount })

assert(quote.toTokenAmount > 0n, 'the quote has an output amount')
console.log(`[${runtime}] quote on ${chain}: ${amount} native -> ${quote.toTokenAmount} USD₮ base units`)

if (env.SEED && env.LIVE_WRITE === '1') {
  const result = await swidge.swidge({ fromToken: 'native', toToken: usdt, fromTokenAmount: amount })

  console.log(`[${runtime}] swap on ${chain} from ${await account.getAddress()}: id=${result.id} hash=${result.hash}`)
}

console.log(`[${runtime}] ok`)
