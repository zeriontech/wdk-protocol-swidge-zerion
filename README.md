# wdk-protocol-swidge-zerion

<a href="https://docs.wdk.tether.io">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/tetherto/wdk-docs/refs/heads/main/public/assets/branding/wdk-badge-color-dark.svg">
    <img alt="Built with WDK" src="https://raw.githubusercontent.com/tetherto/wdk-docs/refs/heads/main/public/assets/branding/wdk-badge-color-light.svg" width="140" height="32">
  </picture>
</a>

**Note**: This package is currently in beta. Please test thoroughly in development environments before using in production.

A WDK Swidge protocol module that lets EVM wallet accounts swap and bridge tokens through the [Zerion API](https://developers.zerion.io). One integration covers same-chain swaps **and** cross-chain bridges: Zerion aggregates quotes from multiple DEX aggregators and bridge providers and returns the best executable route with ready-to-sign transactions.

| | |
|---|---|
| WDK interface | `SwidgeProtocol` / `ISwidgeProtocol` from `@tetherto/wdk-wallet/protocols` (also exposes the legacy `SwapProtocol` and `BridgeProtocol` methods) |
| WDK version | `@tetherto/wdk-wallet` `^1.0.0-beta.27` (tested with beta.28); tested with `@tetherto/wdk` `1.0.0-beta.24`, `@tetherto/wdk-wallet-evm` `1.0.0-beta.29`, `@tetherto/wdk-wallet-evm-erc-4337` `1.0.0-beta.28` |
| Runtimes | Node.js ≥ 20, Bare ≥ 1.37 (`bare.js` entry) |
| Provider | [Zerion API](https://developers.zerion.io) — `GET /v1/swap/quotes/`, `/v1/chains/`, `/v1/fungibles/`, `/v1/swap/fungibles/` |
| Maintainer | [Zerion](https://zerion.io) — security reports: see [SECURITY.md](SECURITY.md) |

This module can be managed by the [`@tetherto/wdk`](https://github.com/tetherto/wdk) suite, which provides a unified interface for managing multiple WDK wallet and protocol modules across different blockchains.

## 🔍 About WDK

This module is part of the **WDK (Wallet Development Kit)** project, which enables developers to build secure, non-custodial wallets with unified blockchain access and complete user control.

For documentation on the complete WDK ecosystem, see https://docs.wdk.tether.io.

## 🌟 Features

- **Swap + Bridge in one module**: implements the WDK Swidge interface, so `swap`, `quoteSwap`, `bridge`, and `quoteBridge` all work out of the box
- **Best-route aggregation**: Zerion compares quotes across DEX aggregators and bridge providers and returns them best-first (by output after fees)
- **Ready-to-sign transactions**: no on-chain calldata construction in the client — the API returns the exact transaction, including approvals
- **Account Abstraction**: works with standard EVM wallets and ERC-4337 smart accounts; approvals are bundled atomically for ERC-4337 accounts
- **Auto-slippage**: when no slippage is configured, Zerion picks a value based on the pair's volatility and liquidity
- **Fee transparency and caps**: itemised network / protocol / bridge fees; `swidge()` enforces `maxNetworkFeeBps` and `maxProtocolFeeBps` (quotes apply no caps, so they always show the costs)
- **Data-driven token and chain discovery**: `getSupportedChains` and `getSupportedTokens` come straight from the Zerion API — no hardcoded lists
- **WDK-native errors**: every failure is a typed WDK error (`ValueError`, `InvalidTokenError`, `ProviderError`, `SwidgeError`, `MaximumFeeExceededError`, ...) so wallet apps handle it like any other WDK module
- **TypeScript definitions** and Bare runtime compatibility

## ⬇️ Installation

```bash
npm install wdk-protocol-swidge-zerion
```

The module depends on `@tetherto/wdk-wallet` with a caret range (`^1.0.0-beta.27`), so it shares one copy with `@tetherto/wdk`. WDK Core recognises protocols with `instanceof`, so a second copy would make `registerProtocol` ignore the module. Install the wallet module you use yourself, for example `@tetherto/wdk-wallet-evm` or `@tetherto/wdk-wallet-evm-erc-4337`; the module does not import either at runtime.

You will need a Zerion API key: create one at https://dashboard.zerion.io. Copy [`.env.example`](.env.example) to `.env` to run the demo and the examples locally.

## 🚀 Quick Start

> **Real funds.** The Zerion swap API serves mainnets only. Every `swidge()` call below signs and broadcasts a real transaction that spends real funds. Use a test wallet that holds only small amounts, and call `quoteSwidge()` first.

### Same-chain swap

```javascript
import WDK from '@tetherto/wdk'
import WalletManagerEvm from '@tetherto/wdk-wallet-evm'
import ZerionProtocol from 'wdk-protocol-swidge-zerion'

const seed = 'test only example nut use this real life secret phrase must random'

const USDT = '0xdac17f958d2ee523a2206206994597c13d831ec7' // USD₮ on Ethereum

const wdk = new WDK(seed)
  .registerWallet('ethereum', WalletManagerEvm, { provider: 'https://ethereum-rpc.publicnode.com' })
  .registerProtocol('ethereum', 'zerion', ZerionProtocol, { apiKey: 'YOUR_ZERION_API_KEY' })

const account = await wdk.getAccount('ethereum', 0)
const zerion = account.getSwidgeProtocol('zerion')

// Quote: 0.01 ETH -> USD₮ on the account's chain
const quote = await zerion.quoteSwidge({
  fromToken: 'native',
  toToken: USDT,
  fromTokenAmount: 10n ** 16n // 0.01 ETH (base units)
})

console.log(quote.toTokenAmount, quote.toTokenAmountMin, quote.fees)

// Execute (REAL FUNDS)
const result = await zerion.swidge({
  fromToken: 'native',
  toToken: USDT,
  fromTokenAmount: 10n ** 16n,
  slippage: 0.01 // 1%
})

console.log(result.hash)
```

You can also create the protocol directly from a wallet account: `new ZerionProtocol(account, { apiKey })`.

### Cross-chain bridge

```javascript
// Bridge USD₮ from Ethereum to Arbitrum (REAL FUNDS)
const result = await zerion.swidge({
  fromToken: USDT,
  toToken: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', // USD₮0 on Arbitrum (address or Zerion fungible id)
  toChain: 'arbitrum', // Zerion chain id or EIP-155 chain id (42161)
  fromTokenAmount: 10_000_000n // 10 USD₮
})

// Track it: same-chain swaps report 'completed' once mined; bridges report
// 'pending' after the source transaction succeeds (see Status semantics below)
const status = await zerion.getSwidgeStatus(result.id)
```

### ERC-4337 smart account

ERC-4337 accounts need a bundler URL (and a paymaster URL for sponsored or token-paid gas) from a provider that supports the target chain. Without them the account cannot send or quote user operations.

```javascript
import ZerionProtocol from 'wdk-protocol-swidge-zerion'
import { WalletAccountEvmErc4337 } from '@tetherto/wdk-wallet-evm-erc-4337'

const smart = new WalletAccountEvmErc4337(seed, "0'/0/0", {
  chainId: 8453,
  provider: 'https://mainnet.base.org',
  bundlerUrl: 'YOUR_BUNDLER_URL',
  safeModulesVersion: '0.3.0',
  // Pay gas with a token: the network fee is then quoted, reported and capped in this token
  paymasterUrl: 'YOUR_PAYMASTER_URL',
  paymasterAddress: 'YOUR_PAYMASTER_ADDRESS',
  paymasterToken: { address: '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2' } // USD₮ on Base
})

const zerion4337 = new ZerionProtocol(smart, {
  apiKey: 'YOUR_ZERION_API_KEY'
})

// Approvals are bundled with the swap in a single user operation (REAL FUNDS)
const result = await zerion4337.swidge({
  fromToken: '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2', // USD₮ on Base
  toToken: 'native',
  fromTokenAmount: 25_000_000n // 25 USD₮
})
```

### Discovery (no account needed)

```javascript
const zerion = new ZerionProtocol(undefined, { apiKey: 'YOUR_ZERION_API_KEY' })

const chains = await zerion.getSupportedChains()
const tokens = await zerion.getSupportedTokens({ fromChain: 'ethereum', toChain: 'base' })

// A chain Zerion does not support has no tokens
await zerion.getSupportedTokens({ fromChain: 'unknown-chain' }) // []
```

### Classic swap / bridge interfaces

Because this module implements the WDK Swidge interface, the standalone interfaces also work:

```javascript
// SwapProtocol interface
const swapResult = await zerion.swap({
  tokenIn: '0xTokenIn',
  tokenOut: '0xTokenOut',
  tokenInAmount: 1_000_000n
})

// BridgeProtocol interface
const bridgeResult = await zerion.bridge({
  token: '0xTokenAddress',
  targetChain: 'base',
  amount: 1_000_000n
})
```

## 📚 API Reference

### ZerionProtocol

Main class implementing the WDK Swidge protocol on the Zerion API.

#### Constructor

```javascript
new ZerionProtocol(account, config)
```

Parameters:

- `account` (`WalletAccountEvm | WalletAccountEvmErc4337 | WalletAccountReadOnlyEvm | WalletAccountReadOnlyEvmErc4337 | undefined`): the wallet account, or `undefined` for a discovery-only instance
- `config` (object):

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiKey` | `string` | — (required) | Your Zerion API key, sent as HTTP Basic auth |
| `slippagePercent` | `number` | Zerion auto-slippage | Default slippage in percent (e.g. `1` for 1%) when a request does not set `slippage` |
| `maxNetworkFeeBps` | `number \| bigint` | unlimited | Maximum network fee, in basis points of the input amount |
| `maxProtocolFeeBps` | `number \| bigint` | unlimited | Maximum protocol + bridge fees, in basis points of the input amount |
| `currency` | `string` | `'usd'` | Currency for fiat values in quotes |
| `approvalPollIntervalMs` | `number` | `3000` | How often a standard account polls for its approval transaction receipt |
| `approvalTimeoutMs` | `number` | `180000` | How long a standard account waits for its approval transaction before failing |
| `baseUrl` | `string` | `'https://api.zerion.io'` | Zerion API base url |
| `timeoutMs` | `number` | `30000` | Per-request timeout |
| `maxRetries` | `number` | `2` | Retries for `408`, `429`, `5xx` and network failures (exponential backoff, honours `Retry-After`) |
| `retryDelayMs` | `number` | `400` | Base retry delay |
| `fetch` | `typeof fetch` | `globalThis.fetch` | Custom fetch implementation |
| `client` | `ZerionApiClient` | — | Pre-configured API client (overrides the transport options above) |

### Methods

| Method | Description | Returns |
|--------|-------------|---------|
| `quoteSwidge(options)` | Quotes a swap or bridge | `Promise<SwidgeQuote>` |
| `swidge(options, config?)` | Executes a swap or bridge | `Promise<SwidgeResult>` |
| `getSwidgeStatus(id, options?)` | Tracks an executed swidge | `Promise<SwidgeStatusResult>` |
| `getSupportedChains()` | Chains with Zerion trading support | `Promise<SwidgeSupportedChain[]>` |
| `getSupportedTokens(options?)` | Tokens available for a route | `Promise<SwidgeSupportedToken[]>` |
| `swap(options)` / `quoteSwap(options)` | SwapProtocol interface (delegates to swidge) | `Promise<SwapResult>` |
| `bridge(options)` / `quoteBridge(options)` | BridgeProtocol interface (delegates to swidge) | `Promise<BridgeResult>` |

#### Swidge options

- `fromToken` (string): ERC-20 address, Zerion fungible id (a short alphanumeric id like `'eth'` or a uuid — discover them via `getSupportedTokens`), or a native sentinel (`'native'` / `0xeeee...eeee`)
- `toToken` (string): same formats as `fromToken`, resolved on the destination chain
- `toChain` (string | number, optional): Zerion chain id (`'base'`) or EIP-155 id (`8453`); defaults to the source chain
- `fromTokenAmount` (bigint | number): exact input amount in base units (**exact-input only** — `toTokenAmount` is not supported by the Zerion API)
- `recipient` (string, optional): output receiver; defaults to the account address (required for Solana destinations)
- `slippage` (number, optional): decimal slippage (e.g. `0.01` for 1%)
- `minAmountOut` (bigint | number, optional): abort if the quoted minimum output is below this value
- `refundAddress` (string, optional): Zerion routes always refund the sending wallet, so only the account's own address is accepted; any other value throws `ValueError`
- `toTokenAmount`: **not supported** — the Zerion API is exact-input only, exact-output requests throw `ValueError`

#### Status mapping

`swidge()` returns `id` as the source transaction hash for same-chain swaps, and as `fromChain:toChain:hash` for cross-chain bridges. `getSwidgeStatus(id)` reads the source transaction through the account's provider (the account must be on the source chain) and maps it to the WDK `SwidgeStatus` values:

| WDK status | Emitted when | Notes |
|------------|--------------|-------|
| `pending` | The source transaction is known but not yet mined, **or** a cross-chain source transaction succeeded | Destination settlement is executed by the routed bridge provider (typically within the quote's `estimatedDuration`) and is not yet tracked by the Zerion API |
| `completed` | A same-chain swap's transaction succeeded (receipt status `1`) | |
| `failed` | The source transaction reverted (receipt status `0`) | For ERC-4337 accounts, the user operation's own `success` flag decides, not the bundle transaction's status |
| `action-required` | never | Approvals are executed by the module, no user action is pending |
| `refund-pending`, `refunded` | never | Bridge refunds go to the sending wallet and are not exposed by the Zerion API yet |
| `cancelled` | The source transaction was replaced by another transaction with the same nonce (a speed-up or a cancel in another wallet) | This hash will never execute. A speed-up executes the swap under a new hash, so check the account's latest transactions before you retry |
| `expired` | never | Quotes are executed immediately; there is no order book |
| `partial` | never | Routes fill atomically |

Any other receipt status reads as `pending`. ERC-4337 accounts read the user operation receipt (`getUserOperationReceipt`): its `success` is `true` for `completed` (or `pending` for a bridge), `false` for `failed`, and anything else reads as `pending`.

Unknown or malformed ids throw `ValueError`; an id whose transaction does not exist throws `NoSuchElementError`. Right after `swidge` returns, the RPC node may not know the transaction yet, so retry `NoSuchElementError` for a few seconds before you treat the id as unknown.

Status lookups need an RPC that answers `eth_getTransactionReceipt` for any hash. Some free public endpoints (for example publicnode without a personal token) reject lookups of hashes they do not know yet as "archive requests"; `getSwidgeStatus` reports that as `ProviderError` (`reason: 'RECEIPT_LOOKUP_FAILED'`), while approval polling inside `swidge()` keeps retrying such failures until `approvalTimeoutMs`.

#### Fee mapping

Quotes and results carry an itemised `fees` array. Each Zerion fee block maps to a WDK `SwidgeFee` type, and the legacy `swap` / `bridge` methods aggregate them as follows:

| Zerion field | `SwidgeFee.type` | `SwidgeFee.token` | `included` | Legacy `swap`/`quoteSwap` | Legacy `bridge`/`quoteBridge` |
|--------------|------------------|-------------------|------------|---------------------------|-------------------------------|
| Wallet estimate (`account.quoteSendTransaction`); after execution, the wallet's fee quote for each transaction sent | `network` | Source-chain native token. For an ERC-4337 account in token-paymaster mode: the paymaster token (its Zerion fungible id, or its address when Zerion does not know the token) | `false` | summed into `fee` | `fee` |
| `protocol_fee` (Zerion) | `protocol` | The fee's `fungible` | `included_in_rate` | summed into `fee` | `bridgeFee` |
| `bridge_fee` (routed bridge provider) | `protocol` | The fee's `fungible` | `included_in_rate` | summed into `fee` | `bridgeFee` |
| — | `affiliate`, `other` | | | not emitted | not emitted |

Fee amounts are in base units of `SwidgeFee.token`. Zero fees reported by the API without a denomination (e.g. a waived protocol fee) are omitted.

**Quotes apply no fee caps.** A quote exists to show the costs, so `quoteSwidge()` (and `quoteSwap()` / `quoteBridge()`) return them even when they exceed a configured cap. Only `swidge()` (and `swap()` / `bridge()`) enforce the caps. `maxNetworkFeeBps` applies to the `network` fee, `maxProtocolFeeBps` to the sum of `protocol` fees, both expressed in basis points of the input amount's fiat value; a cap fails closed (`MaximumFeeExceededError`) when the quote lacks the fiat data needed to verify it.

#### Approvals

When the input token is not yet approved, the approval transaction returned by the API is executed as part of `swidge()`:

- **ERC-4337 accounts**: the approval is bundled atomically with the swap in a single user operation.
- **Standard accounts**: the approval is sent first and awaited (`approvalPollIntervalMs` / `approvalTimeoutMs`), then the swap is sent. If a step after the approval fails, the error carries `transactions` with the approval, so you can account for it before you retry. Both transactions are listed in the result's `transactions` array (`type: 'approval'` and `type: 'source'`), and the reported network fee is the sum of the wallet's fee quotes for the transactions that were sent (WDK's `sendTransaction` reports its pre-broadcast estimate).
- API-provided swap and approval transactions are checked for the expected sender, source chain, token, spender, and amount before they are quoted or signed.

### Errors

The module throws the standard WDK error types exported by `@tetherto/wdk-wallet/protocols`, plus two Zerion-specific subclasses. The package re-exports the WDK error classes that its methods can throw, so all of them can be imported from `wdk-protocol-swidge-zerion`:

| Error | Extends | When | What to do |
|-------|---------|------|------------|
| `ValueError` | `WdkError` | Invalid options: exact-output requests, non-positive or unsafe amounts, invalid slippage, unknown chains, a `refundAddress` that is not the account's own address, malformed swidge ids | Fix the input. Do not retry unchanged. |
| `InvalidTokenError` | `WdkError` | A token is unknown to Zerion or has no implementation on the requested chain | Pick a token from `getSupportedTokens()` for that chain. |
| `ReadOnlyAccountRequiredError` / `AccountRequiredError` | `WdkError` | Quoting without an account / executing with a read-only account | Create the protocol with a wallet account (a full account for `swidge()`). |
| `ProviderRequiredError` | `WdkError` | The account is not connected to a provider | Configure the wallet account with an RPC provider. |
| `ZerionApiError` | `ProviderError` | The Zerion API cannot be reached, rejects the request, or returns an invalid payload. `reason` is a `ProviderErrorReason` value where one exists (`NETWORK_ERROR`, `REQUEST_TIMEOUT`, `UNAUTHORIZED`, `FORBIDDEN`, `INTERNAL_SERVER_ERROR`); for the rest it is one of the module's own values: `NOT_FOUND` (404), `RATE_LIMITED` (429), `BAD_REQUEST` (any other 4xx) or `INVALID_RESPONSE` (an invalid payload). `code` always keeps the Zerion error title; also `status`, `details` | `UNAUTHORIZED` / `FORBIDDEN`: check the API key. `NETWORK_ERROR`, `REQUEST_TIMEOUT`, `INTERNAL_SERVER_ERROR`, or `status` 429: retry later (the client already retried). Other reasons: report the `code`. |
| `ProviderError` | `WdkError` | The account's provider cannot report its network, a receipt or transaction lookup fails, wallet estimation fails, a transaction is refused (`reason: 'SEND_FAILED'`), or a standard-account approval reverted or timed out (`APPROVAL_REVERTED`, `APPROVAL_TIMEOUT`) | Check the RPC provider and the account, then quote again. |
| `ProviderError` with `reason: 'BROADCAST_OUTCOME_UNKNOWN'` | `WdkError` | The send failed in a way that does not prove the transaction was refused: for example an RPC timeout after `eth_sendRawTransaction`, a JSON-RPC error that cannot be classified, or an "already known" / "nonce too low" answer. A refusal of the broadcast call itself (for example "insufficient funds" answered to `eth_sendRawTransaction`) also has this reason, unless the account was created directly with one RPC url. A provider with more than one RPC can send the call again after the first RPC broadcast the transaction, and an account that a wallet manager or WDK Core created does not show which provider it has. A refusal of a call that comes before the broadcast (for example the gas estimate) is never reported with this reason | **Do not retry at once.** Check the account's nonce and recent transactions (and `error.transactions`) to find out if the transaction was broadcast. |
| `SwidgeError` with `reason: 'INSUFFICIENT_BALANCE'` | `WdkError` | The account cannot pay the network fee (ethers `INSUFFICIENT_FUNDS`, or AA50 from an ERC-4337 paymaster). `cause` holds the wallet error | Add native funds (or paymaster tokens) to the account, then quote again. |
| `ZerionQuoteError` | `SwidgeError` | No executable route (`reason: 'NO_ROUTE_FOUND'`), not enough input or native balance for the route (`INSUFFICIENT_TOKEN_BALANCE` / `INSUFFICIENT_BALANCE`), or the quoted minimum output is below `minAmountOut` (`COULD_NOT_MET_THRESHOLD`). Also `code` and `hint` from Zerion | `NO_ROUTE_FOUND`: try another pair, amount or chain. Balance reasons: top up the account. `COULD_NOT_MET_THRESHOLD`: quote again or lower `minAmountOut`. |
| `MaximumFeeExceededError` | `WdkError` | `swidge()` only: a configured fee cap is exceeded, or cannot be verified from the quote | Show the quoted fees to the user; raise the cap or try later. |
| `NoSuchElementError` | `WdkError` | `getSwidgeStatus` finds no transaction for the id | Right after a send, retry for a few seconds. Otherwise check the id and that the account is on the source chain. |

Errors thrown by `swidge()` after its first transaction was sent carry a `transactions` array (the same `SwidgeTransaction` shape as the result) with the transactions sent so far.

`SwidgeErrorReason` has no value for a missing route yet, so the module uses the string `'NO_ROUTE_FOUND'` (exported as `NO_ROUTE_FOUND`).

Through the legacy `swap()` / `bridge()` interfaces, a `SwidgeError` surfaces as `SwapError` / `BridgeError` with the same `reason`.

## 🌐 Supported Networks

All EVM chains where Zerion supports trading (Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, and more — see `getSupportedChains()`), with bridging between them. Solana is currently supported as a bridge **destination**; Solana-native accounts are not yet supported as a source.

**Testnets**: the Zerion swap API serves mainnets only and has no testnet mode. For integration testing, quote freely (quotes are read-only and never move funds) and execute small amounts on a low-fee chain such as Base or Arbitrum.

## ⚠️ Known limitations

- **Solana is a destination only.** Solana-native accounts cannot be a source, and a Solana destination needs `recipient`.
- **Exact input only.** The Zerion API has no exact-output mode, so `toTokenAmount` throws `ValueError`.
- **Refunds go to the sender.** Zerion routes always refund the sending wallet; a different `refundAddress` throws `ValueError`.
- **No destination tracking for bridges.** `getSwidgeStatus` reads the source transaction. A bridge stays `pending` after its source transaction succeeds, because the Zerion API does not track the destination yet.
- **Quotes apply no fee caps.** Only `swidge()` enforces `maxNetworkFeeBps` and `maxProtocolFeeBps`.
- **Live test coverage.** The live suite quotes on Ethereum, Base, Arbitrum, Optimism, BNB Chain and Avalanche. The other networks in `getSupportedChains()` have no live quote test: each one needs a funded sender and a working public RPC. Polygon is excluded because ethers reads Polygon fees from the Polygon gas station, which blocks automated requests.


## 🔒 Security Considerations

Vulnerabilities: please follow the process in [SECURITY.md](SECURITY.md) (private report to security@zerion.io).

### Data flow and telemetry

- **What leaves the device**: quote requests to `api.zerion.io` contain the wallet address, the recipient, the token identifiers, the input amount and the slippage, authenticated with your API key. Chain and token discovery requests contain only chain ids and token identifiers.
- **What never leaves the device**: seed phrases, private keys and signatures. Transactions returned by the API are validated, then signed and broadcast by the WDK wallet account through the RPC provider you configured — the module never talks to a node itself.
- **Telemetry**: the module collects no analytics and sends no data anywhere other than the Zerion API. API usage is visible to Zerion under your API key, as with any Zerion API integration.

### Recommendations

- **Seed phrase security**: keep your seed phrase safe and never share it
- **API key**: treat your Zerion API key as a secret; do not ship it in client-side code you don't control
- **Quote first**: call `quoteSwidge` before `swidge` and inspect amounts and fees
- **Slippage**: set an explicit `slippage` or rely on Zerion's auto-slippage; `minAmountOut` adds a hard floor
- **Fee caps**: use `maxNetworkFeeBps` / `maxProtocolFeeBps` to bound costs programmatically. Network fees come from `account.quoteSendTransaction()` for the exact wallet transaction; a configured cap fails closed if the provider omits the fiat data needed to verify it. With an ERC-4337 token paymaster the fee is in the paymaster token: `maxNetworkFeeBps` then uses Zerion's price for that token, and fails closed when Zerion has no price for it.

## 🛠️ Development

```bash
# Install dependencies
npm install

# Run tests
npm test

# Lint code
npm run lint

# Check the TypeScript declarations
npm run test:types

# Coverage report
npm run test:coverage
```

The declarations in `types/` are written by hand, not generated. Update them in the same change as the JSDoc they describe.

### Live tests

The live tests call the Zerion API and real networks, so `npm test` skips them. Set the variables in [`.env.example`](.env.example), then:

```bash
# Quotes on each covered network: read-only, nothing is signed.
ZERION_API_KEY=... LIVE_QUOTE_ADDRESS=0x... npm run test:live
```

> **Real funds.** With `SEED=<test seed> LIVE_WRITE=1`, `npm run test:live` also runs the main flow through WDK Core (`registerWallet`, `registerProtocol`, `getSwidgeProtocol`, then `swidge`): a same-chain swap and a bridge on `LIVE_WRITE_CHAIN` (default `arbitrum`). It logs the network and the transaction hashes. Use a test wallet with small amounts only.

### Packed module under Node and Bare

```bash
# Node, through the package's default entry
ZERION_API_KEY=... LIVE_QUOTE_ADDRESS=0x... npm run test:packed

# Bare 1.37 or newer, through the package's `bare` entry (the script installs bare into a temporary project)
ZERION_API_KEY=... LIVE_QUOTE_ADDRESS=0x... npm run test:bare
```

Both scripts pack the module, install the tarball with `@tetherto/wdk` into a fresh project, check that only one copy of `@tetherto/wdk-wallet` serves both, and run [`tests/packed/main-flow.js`](tests/packed/main-flow.js): WDK Core registration, `getSwidgeProtocol` and a quote. With `SEED` and `LIVE_WRITE=1` they also execute a swap with **real funds**.

### Example

[`examples/quote.js`](examples/quote.js) quotes a same-chain swap and a cross-chain bridge as a read-only wallet. It signs nothing:

```bash
ZERION_API_KEY=... node examples/quote.js
```

### Interactive demo

Copy `.env.example` to `.env` and fill in `ZERION_API_KEY` (the file is gitignored). `RPC_<CHAIN>` variables (for example `RPC_BASE`) override the demo's default RPCs. Then:

```bash
# Read-only quote as any wallet — no keys, nothing signed.
# --sell/--buy accept symbols (eth, weth, usdc, usdt, usdt0, dai, wbtc),
# token addresses, or Zerion fungible ids; --wallet accepts ENS names.
npm run demo -- quote --wallet vitalik.eth --sell eth --buy usdt --amount 0.1 --chain ethereum

# Cross-chain bridge quote
npm run demo -- quote --sell usdt --buy usdt0 --amount 10 --chain ethereum --to-chain arbitrum
```

> **Real funds.** `demo -- execute` signs and broadcasts a real mainnet transaction. Add `SEED=<bip39 phrase>` of a TEST wallet with small amounts to `.env`. The demo shows the quote first and asks you to type `swap` before it broadcasts.

```bash
npm run demo -- execute --sell native --buy usdt --amount 0.01 --chain base

# Track an executed swidge
npm run demo -- status <swidge-id> --chain base

# Discover supported chains and route tokens
npm run demo -- chains
npm run demo -- tokens --chain ethereum --to-chain base
```

## 📜 License

This project is licensed under the Apache License 2.0 - see the [LICENSE](LICENSE) file for details.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 🆘 Support

For support, please open an issue on the GitHub repository. For Zerion API questions, contact api@zerion.io.
