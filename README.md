# wdk-protocol-swidge-zerion

<a href="https://docs.wdk.tether.io">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/tetherto/wdk-docs/refs/heads/main/public/assets/branding/wdk-badge-color-dark.svg">
    <img alt="Built with WDK" src="https://raw.githubusercontent.com/tetherto/wdk-docs/refs/heads/main/public/assets/branding/wdk-badge-color-light.svg" width="140" height="32">
  </picture>
</a>

**Note**: This package is currently in beta. Please test thoroughly in development environments before using in production.

A WDK Swidge protocol module that lets EVM wallet accounts swap and bridge tokens through the [Zerion API](https://developers.zerion.io). One integration covers same-chain swaps **and** cross-chain bridges: Zerion compares quotes from several DEX aggregators and bridge providers and returns the best executable route with ready-to-sign transactions.

| | |
|---|---|
| WDK interface | `SwidgeProtocol` / `ISwidgeProtocol` from `@tetherto/wdk-wallet/protocols` (the inherited `swap`, `quoteSwap`, `bridge` and `quoteBridge` methods work too) |
| WDK version | `@tetherto/wdk-wallet` `^1.0.0-beta.27` (tested with beta.28); tested with `@tetherto/wdk` `1.0.0-beta.24`, `@tetherto/wdk-wallet-evm` `1.0.0-beta.29`, `@tetherto/wdk-wallet-evm-erc-4337` `1.0.0-beta.29` |
| Runtimes | Node.js ≥ 20 (CI runs Node 20 and 22), Bare ≥ 1.37 (`bare.js` entry) |
| Provider | [Zerion API](https://developers.zerion.io): `GET /v1/swap/quotes/`, `/v1/chains/`, `/v1/fungibles/`, `/v1/swap/fungibles/` |
| Maintainer | [Zerion](https://zerion.io). Security reports: see [SECURITY.md](SECURITY.md) |

This module can be managed by the [`@tetherto/wdk`](https://github.com/tetherto/wdk) suite, which provides a unified interface for managing multiple WDK wallet and protocol modules across different blockchains.

## 🔍 About WDK

This module is part of the **WDK (Wallet Development Kit)** project, which enables developers to build secure, non-custodial wallets with unified blockchain access and complete user control.

For documentation on the complete WDK ecosystem, see https://docs.wdk.tether.io.

## 🌟 Features

- **Swap + Bridge in one module**: implements the WDK Swidge interface, so `swap`, `quoteSwap`, `bridge`, and `quoteBridge` work as well
- **Best-route aggregation**: Zerion compares quotes across DEX aggregators and bridge providers and returns them best-first (by output after fees)
- **Ready-to-sign transactions**: the API returns the exact transactions, including approvals. The module checks them (sender, chain, target, input amount, native value, approval token, spender and amount) before the wallet quotes or signs them
- **Account Abstraction**: works with standard EVM wallets and ERC-4337 smart accounts; approvals are bundled with the swap for ERC-4337 accounts
- **Auto-slippage**: when no slippage is configured, Zerion picks a value based on the pair's volatility and liquidity
- **Fee transparency and caps**: itemised network / protocol / bridge fees; `swidge()` enforces `maxNetworkFeeBps` and `maxProtocolFeeBps` (quotes apply no caps, so they always show the costs)
- **Chain and token discovery from the API**: `getSupportedChains` and `getSupportedTokens` read the Zerion API. Only the native coin symbols of common chains are built in, to save requests
- **WDK errors**: the public methods throw only the errors that their `SwidgeProtocol` definition declares, or sub-classes of them, so wallet apps handle them like any other WDK module. Every failure of the Zerion API, the node, the bundler or the paymaster is translated into one of them; see [Errors](#errors)
- **TypeScript definitions** and Bare runtime compatibility

## ⬇️ Installation

```bash
npm install wdk-protocol-swidge-zerion
```

The module depends on `@tetherto/wdk-wallet` with a caret range (`^1.0.0-beta.27`), so it shares one copy with `@tetherto/wdk`. WDK Core recognises protocols with `instanceof`, so a second copy would make `registerProtocol` ignore the module. It also depends on `@tetherto/wdk-wallet-evm` and `@tetherto/wdk-wallet-evm-erc-4337` (caret ranges), for their TypeScript types only: the module never imports them at runtime, so install the wallet module you use yourself.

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
  // An RPC that answers eth_getTransactionReceipt for any hash (see "Status semantics")
  .registerWallet('ethereum', WalletManagerEvm, { provider: 'YOUR_ETHEREUM_RPC_URL' })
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

> **Gasless accounts cannot swap yet.** The Zerion API builds no executable route for a wallet that holds no native coin; `quoteSwidge()` and `swidge()` then throw `ZerionQuoteError` with the reason `INSUFFICIENT_BALANCE` (Zerion code `not_enough_base_asset_balance`). An ERC-4337 account that pays gas with a paymaster therefore needs some native coin as well. See [Known limitations](#️-known-limitations).

```javascript
import ZerionProtocol from 'wdk-protocol-swidge-zerion'
import { WalletAccountEvmErc4337 } from '@tetherto/wdk-wallet-evm-erc-4337'

const smart = new WalletAccountEvmErc4337(seed, "0'/0/0", {
  chainId: 8453,
  provider: 'YOUR_BASE_RPC_URL',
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

// The approval is bundled with the swap in a single user operation (REAL FUNDS)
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

Because this module implements the WDK Swidge interface, the standalone interfaces also work. Read [Legacy swap and bridge results](#legacy-swap-and-bridge-results) before you use them:

```javascript
// SwapProtocol interface
const swapResult = await zerion.swap({
  tokenIn: USDT,
  tokenOut: 'native',
  tokenInAmount: 10_000_000n
})

// BridgeProtocol interface
const bridgeResult = await zerion.bridge({
  token: USDT,
  targetChain: 'arbitrum',
  amount: 10_000_000n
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

- `account` (`WalletAccountEvm | WalletAccountEvmErc4337 | WalletAccountReadOnlyEvm | WalletAccountReadOnlyEvmErc4337 | undefined`): the wallet account, or `undefined` for a discovery-only instance. A read-only account can quote and look up statuses; `swidge()` needs a full account.
- `config` (object): either `apiKey` (with the optional client options below) or `client`, plus the settings:

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiKey` | `string` | — | Your Zerion API key, sent as HTTP Basic auth. Required unless you give `client` |
| `client` | `ZerionApiClient` | — | A Zerion API client to send every request with, instead of an API key and the client options below |
| `baseUrl` | `string` | `'https://api.zerion.io'` | Zerion API base url (client option) |
| `timeoutMs` | `number` | `30000` | Per-request timeout, above 0 (client option) |
| `maxRetries` | `number` | `2` | Retries for `408`, `429`, `500`, `502`, `503`, `504`, timeouts and network failures, a non-negative integer (exponential backoff, honours `Retry-After`) (client option) |
| `retryDelayMs` | `number` | `400` | Base retry delay, 0 or more (client option) |
| `fetch` | `typeof fetch` | `globalThis.fetch` | Custom fetch implementation (client option) |
| `slippagePercent` | `number` | Zerion auto-slippage | Default slippage **in percent** (from 0 up to, not including, 100; e.g. `1` for 1%) for requests that set no `slippage`. Note the unit: the `slippage` option of a request is a decimal fraction (`0.01` for 1%) |
| `maxNetworkFeeBps` | `number \| bigint` | unlimited | Maximum network fee, in basis points of the input amount (finite, 0 or more) |
| `maxProtocolFeeBps` | `number \| bigint` | unlimited | Maximum protocol + bridge fees, in basis points of the input amount (finite, 0 or more) |
| `currency` | `string` | `'usd'` | Currency for fiat values in quotes |
| `approvalPollIntervalMs` | `number` | `3000` | How often a standard account checks whether its approval is confirmed |
| `approvalTimeoutMs` | `number` | `180000` | How long a standard account waits for its approval before failing |

The constructor throws `ValueError` when there is neither an API key nor a client, or when a numeric option is outside its range.

### Methods

| Method | Description | Returns |
|--------|-------------|---------|
| `quoteSwidge(options)` | Quotes a swap or bridge | `Promise<SwidgeQuote>` |
| `swidge(options, config?)` | Executes a swap or bridge | `Promise<SwidgeResult>` |
| `getSwidgeStatus(id, options?)` | Tracks an executed swidge | `Promise<SwidgeStatusResult>` |
| `getSupportedChains()` | Chains with Zerion trading support | `Promise<SwidgeSupportedChain[]>` |
| `getSupportedTokens(options?)` | Tokens available for a chain or route | `Promise<SwidgeSupportedToken[]>` |
| `swap(options)` | SwapProtocol interface (inherited, delegates to `swidge`) | `Promise<SwapResult>` |
| `quoteSwap(options)` | SwapProtocol interface (inherited, delegates to `quoteSwidge`) | `Promise<Omit<SwapResult, 'hash'>>` |
| `bridge(options)` | BridgeProtocol interface (inherited, delegates to `swidge`) | `Promise<BridgeResult>` |
| `quoteBridge(options)` | BridgeProtocol interface (inherited, delegates to `quoteSwidge`) | `Promise<Omit<BridgeResult, 'hash'>>` |

#### Swidge options

- `fromToken` (string): ERC-20 address, Zerion fungible id (a short alphanumeric id like `'eth'` or a uuid; discover them with `getSupportedTokens`), or a native sentinel (`'native'` / `0xeeee...eeee`). An address is only ever resolved as a token deployed at that address on the chain.
- `toToken` (string): same formats as `fromToken`, resolved on the destination chain. When `toToken` equals `fromToken` on a bridge, the destination token is the same asset (resolved by its Zerion fungible id, because addresses differ across chains).
- `toChain` (string | number, optional): Zerion chain id (`'base'`) or EIP-155 id (`8453`); defaults to the source chain
- `fromTokenAmount` (bigint | number): exact input amount in base units (**exact-input only**: `toTokenAmount` is not supported by the Zerion API)
- `recipient` (string, optional): output receiver; defaults to the account address (required for Solana destinations)
- `slippage` (number, optional): decimal slippage from 0 up to (not including) 1 (e.g. `0.01` for 1%); sent to Zerion as an exact percentage
- `minAmountOut` (bigint | number, optional): `swidge()` aborts when the quoted minimum output is below this value. `quoteSwidge()` validates it but does not apply it, so a quote always shows the route
- `refundAddress` (string, optional): Zerion routes always refund the sending wallet, so only the account's own address is accepted; any other value throws `ValueError`
- `toTokenAmount`: **not supported**: the Zerion API is exact-input only, exact-output requests throw `ValueError`

#### Swidge execution config

`swidge(options, config)` takes an optional second argument:

- `maxNetworkFeeBps`, `maxProtocolFeeBps`: replace the configured caps for this call. An `undefined` value keeps the configured cap; it never removes it.
- For an ERC-4337 account: fee payment settings, which the account merges with its own configuration for this call. Set both mode flags when you switch modes, because the account rejects `isSponsored` and `useNativeCoins` together: for example `{ useNativeCoins: false, isSponsored: true, paymasterUrl }`, or `{ useNativeCoins: false, paymasterUrl, paymasterAddress, paymasterToken }` for a token paymaster.

#### Status semantics

`swidge()` returns as `id` the source transaction hash for same-chain swaps (for an ERC-4337 account: the user operation hash), and `fromChain:toChain:hash` for cross-chain bridges. `getSwidgeStatus(id)` accepts exactly these two forms; anything else throws `ValueError`. It reads the source transaction through the account's `getTransaction` (the account must be on the source chain) and maps it to the WDK `SwidgeStatus` values:

| WDK status | Emitted when | Notes |
|------------|--------------|-------|
| `pending` | The source transaction is known but not yet mined, **or** a cross-chain source transaction succeeded | Destination settlement is executed by the routed bridge provider (typically within the quote's `estimatedDuration`) and is not tracked by the Zerion API |
| `completed` | A same-chain swap's transaction succeeded | |
| `failed` | The source transaction reverted | For ERC-4337 accounts, the user operation's own `success` flag decides, not the bundle transaction's status |
| `cancelled` | The source transaction was replaced by another transaction with the same nonce (a speed-up or a cancel in another wallet) | The module reads the transaction a second time, three seconds later, before it reports this, because the replacement check also matches a transaction that was just mined, for example when a load-balanced RPC answers from a node that is a block behind. A speed-up executes the swap under a new hash, so check the account's latest transactions before you retry |
| `action-required` | never | Approvals are executed by the module, no user action is pending |
| `refund-pending`, `refunded` | never | Bridge refunds go to the sending wallet and are not exposed by the Zerion API |
| `expired` | never | Quotes are executed immediately; there is no order book |
| `partial` | never | Routes fill atomically |

A transaction state the module does not recognise reads as `pending`. An id whose transaction (or user operation) does not exist throws `NoSuchElementError`. Right after `swidge` returns, the node or bundler may not know the transaction yet, so retry `NoSuchElementError` for a few seconds before you treat the id as unknown.

Status lookups need an RPC that answers `eth_getTransactionReceipt` for any hash. Some free public endpoints reject lookups of hashes they do not know yet as "archive requests"; `getSwidgeStatus` reports that as `ProviderError` (reason `RPC_ERROR`), while the approval wait inside `swidge()` keeps retrying such failures until `approvalTimeoutMs`.

#### Fee mapping

Quotes and results carry an itemised `fees` array. Each Zerion fee block maps to a WDK `SwidgeFee`:

| Zerion field | `SwidgeFee.type` | `SwidgeFee.token` / `chain` | `included` |
|--------------|------------------|-----------------------------|------------|
| Network fee (see below) | `network` | Source-chain native token, on the source chain. For an ERC-4337 account in token-paymaster mode: the paymaster token (its Zerion fungible id, or its address when Zerion does not know the token) | `false` |
| `protocol_fee` (Zerion) | `protocol` | The fee's token, on the chain where Zerion has that token (the source chain first). A protocol fee without a token is a fee in the native coin of the source chain, as the Zerion API documents | `included_in_rate` |
| `bridge_fee` (routed bridge provider) | `protocol` | The fee's token, on the chain where Zerion has that token (the source chain first) | `included_in_rate` |
| — | `affiliate`, `other` | not emitted | |

Fee amounts are in base units of `SwidgeFee.token`. Zero fees reported by the API without a token (e.g. a waived protocol fee) are omitted.

**The network fee** of a quote is the wallet's estimate (`account.quoteSendTransaction`) for the transactions that `swidge()` sends. For a standard account that must approve first, the swap cannot be simulated before the approval is on chain, so the quote is the wallet's estimate of the approval plus Zerion's estimate of the swap. In a `swidge()` result, the network fee is the sum of the fees that the wallet reported for the transactions it sent (WDK's `sendTransaction` reports the maximum cost of the transaction as signed). For ERC-4337 accounts in token-paymaster mode, the fee is in the paymaster token.

**Quotes apply no fee caps.** A quote exists to show the costs, so `quoteSwidge()` (and `quoteSwap()` / `quoteBridge()`) return them even when they exceed a configured cap. Only `swidge()` (and `swap()` / `bridge()`) enforce the caps:

- `maxNetworkFeeBps` applies to the `network` fee, `maxProtocolFeeBps` to the sum of the protocol and bridge fees, both in basis points of the input amount's USD value.
- The network fee is converted to USD at the rate of Zerion's network fee estimate; with an ERC-4337 token paymaster, with Zerion's current price of the paymaster token.
- A cap fails closed (`MaximumFeeExceededError`) when the quote lacks the USD data needed to check it, or when Zerion has no price for the paymaster token.
- `maxNetworkFeeBps` also holds for the fee that the account signs. The wallet estimates the fee again when it sends, and gas prices can rise after the quote; if they rise above the cap, nothing more is sent:
  - A standard account signs the gas limit and fee rate that the module reads from the network and checks right before each send.
  - An ERC-4337 account sends the user operation that it quoted, unless the quote is more than two minutes old or another operation took its nonce; then it builds the operation again, with current gas prices. For that case it gets the cap, converted to the unit of its fee (the native coin, or the paymaster token), as its `transactionMaxFee` for the call, unless its own `transactionMaxFee` is lower, and refuses an operation above it with its own `MaximumFeeExceededError`.
- For a standard account that approves first, the approval may use the cap minus Zerion's estimate for the swap, and the swap the cap minus the fee of the approval. The swap can only be estimated once the approval is confirmed; if it exceeds the cap then, the error carries the approval in `transactions`.

#### Approvals

When the input token is not yet approved, the approval is executed as part of `swidge()`:

- **ERC-4337 accounts**: the approval is bundled with the swap in a single user operation.
- **Standard accounts**: the approval is sent first and awaited (`approvalPollIntervalMs` / `approvalTimeoutMs`), then the swap is estimated, checked against the network fee cap together with the approval when a cap is set, and sent. If a step after the approval fails, the error carries `transactions` with the approval, so you can account for it before you retry. Both transactions are listed in the result's `transactions` array (`type: 'approval'` and `type: 'source'`).
- The approval is always for exactly the input amount, even when the API asks for a larger allowance.

#### Legacy swap and bridge results

`swap()`, `quoteSwap()`, `bridge()` and `quoteBridge()` are inherited from `SwidgeProtocol` unchanged:

- `bridge().hash` is the swidge `id`. For a cross-chain bridge this is `fromChain:toChain:hash`, not a transaction hash; pass it to `getSwidgeStatus`, or use `swidge()` for the bare `hash`.
- `swap().fee` and `quoteSwap().fee` are the sum of every entry of `fees`, whatever its token: the network fee (in the native coin) plus the protocol fee (often in the output token). Use `swidge()` / `quoteSwidge()` and read `fees` for amounts per token.
- `bridge()` and `quoteBridge()` split `fees` into `fee` (network) and `bridgeFee` (protocol and bridge fees), each summed across tokens in the same way.

### Errors

The module throws the WDK errors exported by `@tetherto/wdk-wallet/protocols`, plus two Zerion-specific sub-classes. The package re-exports every error class its methods can throw, so all of them can be imported from `wdk-protocol-swidge-zerion`. Each public method throws only the errors its `SwidgeProtocol` definition declares, or sub-classes of them. The `reason` values that WDK's enums do not have are in the exported, frozen `ZerionErrorReason` object.

| Error | Extends | When | What to do |
|-------|---------|------|------------|
| `ValueError` | `WdkError` | Invalid options: exact-output requests, non-positive or unsafe amounts, invalid slippage or `minAmountOut`, unknown chains, a `refundAddress` that is not the account's own address, malformed swidge ids, a status lookup with an account on another chain; invalid fee caps in the constructor or the `swidge` config; invalid constructor options | Fix the input. Do not retry unchanged. |
| `InvalidTokenError` | `WdkError` | A token is unknown to Zerion or has no deployment on the requested chain | Pick a token from `getSupportedTokens()` for that chain. |
| `ReadOnlyAccountRequiredError` / `AccountRequiredError` | `WdkError` | Quoting without an account / executing without a full account | Create the protocol with a wallet account (a full account for `swidge()`). |
| `ProviderRequiredError` | `WdkError` | The account is not connected to a provider, or a status lookup without an account | Configure the wallet account with an RPC provider. |
| `DisposalError` | `WdkError` | `swidge()` with a disposed account | Create a new account. |
| `ZerionApiError` | `ProviderError` | The Zerion API cannot be reached, rejects the request, or returns data the module cannot use. `reason`: `NETWORK_ERROR`, `REQUEST_TIMEOUT`, `UNAUTHORIZED`, `FORBIDDEN`, `INTERNAL_SERVER_ERROR` (WDK values), or `NOT_FOUND` (404), `RATE_LIMITED` (429), `BAD_REQUEST` (any other 4xx), `INVALID_RESPONSE` (a body that is not JSON, or data that fails the module's checks, such as a malformed amount or a transaction for another sender). `code` keeps the Zerion error title; also `status`, `details` | `UNAUTHORIZED` / `FORBIDDEN`: check the API key. `NETWORK_ERROR`, `REQUEST_TIMEOUT`, `INTERNAL_SERVER_ERROR`, `RATE_LIMITED`: retry later (the client already retried). `INVALID_RESPONSE`, `BAD_REQUEST`, `NOT_FOUND`: do not retry the same request; report the `code`. |
| `ProviderError` | `WdkError` | The account's node, bundler or paymaster failed. `reason`: `REQUEST_TIMEOUT`, `NETWORK_ERROR`, `INTERNAL_SERVER_ERROR` (WDK values), `RPC_ERROR` (the node, bundler or paymaster answered a call with an error), `INVALID_RESPONSE` (it returned data that cannot be read). `cause` holds the original error | Check the RPC, bundler or paymaster, then quote again. |
| `ProviderError` with `reason: 'CHAIN_MISMATCH'` | `WdkError` | Before the first send: the account's provider is on another network than the chain the quote was built for (for example an account configured with `chainId: 1` whose provider object is on Base) | Fix the account configuration. Nothing was sent. |
| `ProviderError` with `reason: 'APPROVAL_TIMEOUT'` | `WdkError` | Standard accounts: the approval was not confirmed within `approvalTimeoutMs`. `cause` holds the last lookup failure, if any. Carries `transactions` | Check the approval in `transactions` on chain; quote again once it is confirmed. |
| `ProviderError` with `reason: 'BROADCAST_OUTCOME_UNKNOWN'` | `WdkError` | The send failed in a way that does not prove the transaction was refused: an RPC timeout after `eth_sendRawTransaction`, a JSON-RPC error that cannot be classified, an "already known" / "nonce too low" answer, or a typed provider failure from the wallet. A refusal of the broadcast call itself (for example "insufficient funds" answered to `eth_sendRawTransaction`) also has this reason, unless the account was created directly with one RPC url: a provider with more than one RPC can send the call again after the first RPC broadcast the transaction, and an account that a wallet manager or WDK Core created does not show which provider it has. A refusal of a call that comes before the broadcast (for example the gas estimate) never has this reason | **Do not retry at once.** Check the account's nonce and recent transactions (and `error.transactions`) to find out if the transaction was broadcast. |
| `SwidgeError` with `reason: 'INSUFFICIENT_BALANCE'` | `WdkError` | The account cannot pay the network fee (ethers `INSUFFICIENT_FUNDS`, or AA50 from an ERC-4337 paymaster). `cause` holds the wallet error | Add native funds (or paymaster tokens) to the account, then quote again. |
| `SwidgeError` with `reason: 'REVERTED'` | `WdkError` | The wallet's simulation of a transaction reverts, at quote time or before the send | Quote again; the route may have changed. |
| `SwidgeError` with `reason: 'APPROVAL_REVERTED'` / `'APPROVAL_DROPPED'` | `WdkError` | Standard accounts: the approval reverted, or another transaction with its nonce replaced it (read twice). Carries `transactions` | Quote again. |
| `SwidgeError` with `reason: 'INCOMPLETE_EXECUTION'` | `WdkError` | `swidge()` failed after it sent transactions, with an error that cannot carry them. The original error is the `cause`; carries `transactions` | Check `transactions` on chain before you retry. |
| `ZerionQuoteError` | `SwidgeError` | No executable route (`NO_ROUTE_FOUND`), not enough input or native balance for the route (`INSUFFICIENT_TOKEN_BALANCE` / `INSUFFICIENT_BALANCE`), or the quoted minimum output is below `minAmountOut` (`COULD_NOT_MET_THRESHOLD`). Also `code` and `hint` from Zerion | `NO_ROUTE_FOUND`: try another pair, amount or chain. Balance reasons: top up the account. `COULD_NOT_MET_THRESHOLD`: quote again or lower `minAmountOut`. |
| `MaximumFeeExceededError` | `WdkError` | `swidge()` only, when a cap is set: a fee exceeds `maxNetworkFeeBps` / `maxProtocolFeeBps` (including gas prices that rise above the network fee cap before a send), or the quote lacks the data to check the cap. Also thrown by the wallet when its own `transactionMaxFee` is exceeded | Show the quoted fees to the user; raise the cap or try later. |
| `NoSuchElementError` | `WdkError` | `getSwidgeStatus` finds no transaction (or user operation) for the id | Right after a send, retry for a few seconds. Otherwise check the id and that the account is on the source chain. |

Errors thrown by `swidge()` after its first transaction was sent carry a `transactions` array (the same `SwidgeTransaction` shape as the result) with the transactions sent so far.

`SwidgeErrorReason` has no value for a missing route yet, so the module uses the string `'NO_ROUTE_FOUND'` (exported as `NO_ROUTE_FOUND` and `ZerionErrorReason.NO_ROUTE_FOUND`).

Through the legacy `swap()` / `bridge()` interfaces, a `SwidgeError` surfaces as `SwapError` / `BridgeError` with the same `reason`.

## 🌐 Supported Networks

All EVM chains where Zerion supports trading (Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain, Avalanche, and more; see `getSupportedChains()`), with bridging between them. Solana is currently supported as a bridge **destination**; Solana-native accounts are not yet supported as a source.

**Testnets**: the Zerion swap API serves mainnets only and has no testnet mode. For integration testing, quote freely (quotes are read-only and never move funds) and execute small amounts on a low-fee chain such as Base or Arbitrum.

## ⚠️ Known limitations

- **Gasless accounts.** For a wallet that holds no native coin, the Zerion API returns a quote without an executable transaction (Zerion code `not_enough_base_asset_balance`); the module throws `ZerionQuoteError` with the reason `INSUFFICIENT_BALANCE`. An ERC-4337 account that relies on a paymaster therefore cannot swap until it holds some native coin.
- **USD₮ allowance reset.** USD₮ on Ethereum rejects an approval from one non-zero allowance to another. The module does not send a reset to zero first. When an account holds a partial allowance for the route's spender (for example after an approval whose swap failed), the wallet's simulation of the approval reverts and the module throws `SwidgeError` with the reason `REVERTED`. Reset the allowance with your wallet (for example `account.approve({ token, spender, amount: 0 })` with `@tetherto/wdk-wallet-evm`), then quote again.
- **Solana is a destination only.** Solana-native accounts cannot be a source, and a Solana destination needs `recipient`.
- **Exact input only.** The Zerion API has no exact-output mode, so `toTokenAmount` throws `ValueError`.
- **Refunds go to the sender.** Zerion routes always refund the sending wallet; a different `refundAddress` throws `ValueError`.
- **No destination tracking for bridges.** `getSwidgeStatus` reads the source transaction. A bridge stays `pending` after its source transaction succeeds, because the Zerion API does not track the destination.
- **Quotes apply no fee caps.** Only `swidge()` enforces `maxNetworkFeeBps` and `maxProtocolFeeBps`.
- **Native value of bridge transactions.** For same-chain swaps the module rejects a transaction that sends more native coin than the input amount (for a native input) plus the native fees that the quote declares. Bridge transactions are not bounded this way yet, because their native messaging fees have not been compared with live quotes.
- **`getSupportedTokens` limits.** The Zerion API cannot filter a route's tokens by `fromToken`, so that option is ignored. For a single chain, the method returns the first 100 tokens by market cap; every token that Zerion knows on the chain can still be swapped.
- **Legacy `bridge().hash` and `swap().fee`.** See [Legacy swap and bridge results](#legacy-swap-and-bridge-results).
- **Gas limit.** The module drops the gas limit that the Zerion API suggests. The gas of each transaction is estimated right before it is sent: by the wallet, or, for a standard account with `maxNetworkFeeBps` set, by the module, which then signs that estimate.
- **Live test coverage.** The live suite quotes on Ethereum, Base, Arbitrum, Optimism, BNB Chain and Avalanche, and runs a same-chain swap and a bridge of the native coin with a standard account. The other networks in `getSupportedChains()` have no live quote test: each one needs a funded sender and a working public RPC. Polygon is excluded because ethers reads Polygon fees from the Polygon gas station, which blocks automated requests. The ERC-20 approval flow of a standard account (USD₮ to the native coin, with fee caps set) was run live on Ethereum and Base by hand; it is not part of the automated suite. ERC-4337 swaps were also run live by hand with a Pimlico bundler: paying gas in the native coin on Base and Ethereum (the first operation deployed the smart account), with the approval batched into the user operation on Base, and paying gas in USD₮ through Pimlico's token paymaster on Base. Sponsored operations have unit tests only, because they need a funded sponsorship balance at the paymaster.

## 🔒 Security Considerations

Vulnerabilities: please follow the process in [SECURITY.md](SECURITY.md) (private report to security@zerion.io).

### Data flow and telemetry

- **What leaves the device**: quote requests to `api.zerion.io` contain the wallet address, the recipient, the token identifiers, the input amount and the slippage, authenticated with your API key. Chain and token discovery requests contain only chain ids and token identifiers.
- **What never leaves the device**: seed phrases, private keys and signatures. Transactions returned by the API are checked, then signed and broadcast by the WDK wallet account through the RPC provider (and, for ERC-4337, the bundler and paymaster) you configured.
- **Calls to the node**: the module calls the account's provider itself only to read its network (`getNetwork`): to find the account's chain when it has no `chainId` configured, and before every `swidge()` to check that the provider is on the chain of the quote. Every other call goes through the wallet account.
- **Telemetry**: the module collects no analytics and sends no data anywhere other than the Zerion API. API usage is visible to Zerion under your API key, as with any Zerion API integration.

### Recommendations

- **Seed phrase security**: keep your seed phrase safe and never share it
- **API key**: treat your Zerion API key as a secret; do not ship it in client-side code you don't control
- **Quote first**: call `quoteSwidge` before `swidge` and inspect amounts and fees
- **Slippage**: set an explicit `slippage` or rely on Zerion's auto-slippage; `minAmountOut` adds a hard floor
- **Fee caps**: use `maxNetworkFeeBps` / `maxProtocolFeeBps` to bound costs programmatically. A configured cap fails closed if the quote lacks the data needed to check it.

## 🛠️ Development

```bash
# Install dependencies
npm install

# Unit tests, plus the integration tests (the live ones skip themselves without credentials)
npm test

# Lint code
npm run lint

# Check the TypeScript declarations
npm run test:types

# Coverage report
npm run test:coverage
```

The declarations in `types/` are written by hand, not generated. Update them in the same change as the JSDoc they describe.

Unit tests drive the real `WalletAccountEvm` and `WalletAccountEvmErc4337` classes; only their network edge is stubbed (the JSON-RPC provider, the bundler and paymaster requests, and the Zerion API `fetch`).

### Live tests

The integration tests in `tests/integration` call the Zerion API and real networks. Without the variables below they skip themselves, except the WDK Core registration test. Set the variables in [`.env.example`](.env.example), then:

```bash
# Quotes on each covered network: read-only, nothing is signed.
ZERION_API_KEY=... LIVE_QUOTE_ADDRESS=0x... npm run test:live
```

> **Real funds.** With `SEED=<test seed> LIVE_WRITE=1`, `npm run test:live` also runs the main flow through WDK Core (`registerWallet`, `registerProtocol`, `getSwidgeProtocol`, then `swidge`): a same-chain swap and a bridge on `LIVE_WRITE_CHAIN` (default `arbitrum`), on mainnet, because the Zerion API cannot quote against a fork. It logs the network and the transaction hashes. Use a test wallet with small amounts only.

### Packed module under Node and Bare

```bash
# Node, through the package's default entry
ZERION_API_KEY=... LIVE_QUOTE_ADDRESS=0x... npm run test:packed

# Bare 1.37 or newer, through the package's `bare` entry (the script installs bare into a temporary project)
ZERION_API_KEY=... LIVE_QUOTE_ADDRESS=0x... npm run test:bare

# Install and dependency check only (no API key needed)
PACKED_CHECK_ONLY=1 npm run test:packed
```

Both scripts pack the module and install the tarball with `@tetherto/wdk`, `@tetherto/wdk-wallet-evm` and `@tetherto/wdk-wallet-evm-erc-4337` into a fresh project. They fail if this module or WDK Core gets its own copy of `@tetherto/wdk-wallet`, or if this module gets its own copy of a wallet package. Then they run [`tests/packed/main-flow.js`](tests/packed/main-flow.js): WDK Core registration, `getSwidgeProtocol` and a quote.

> **Real funds.** With `SEED` and `LIVE_WRITE=1`, `test:packed` and `test:bare` also execute a swap on mainnet. Use a test wallet with small amounts only.

### Example

[`examples/quote.js`](examples/quote.js) quotes a same-chain swap and a cross-chain bridge as a read-only wallet. It signs nothing. It needs `LIVE_QUOTE_ADDRESS`, the wallet to quote as:

```bash
ZERION_API_KEY=... LIVE_QUOTE_ADDRESS=0x... node examples/quote.js
```

### Interactive demo

Copy `.env.example` to `.env` and fill in `ZERION_API_KEY` (the file is gitignored). `RPC_<CHAIN>` variables (for example `RPC_BASE`) override the demo's default RPCs. Token shortcuts are `native` (alias `eth`), `usdt` (USD₮) and `usdt0` (USD₮0); `--buy` defaults to USD₮, or USD₮0 on chains without USD₮. Token addresses and Zerion fungible ids work too.

```bash
# Read-only quote: no keys, nothing signed. The wallet comes from --wallet (address or ENS name) or LIVE_QUOTE_ADDRESS.
npm run demo -- quote --wallet 0xYourWallet --sell native --buy usdt --amount 0.1 --chain ethereum

# Cross-chain bridge quote
npm run demo -- quote --sell native --buy usdt0 --amount 0.01 --chain base --to-chain arbitrum
```

> **Real funds.** `demo -- execute` signs and broadcasts a real mainnet transaction. Add `SEED=<bip39 phrase>` of a TEST wallet with small amounts to `.env`. The demo shows the quote first and asks you to type `swap` before it broadcasts.

```bash
npm run demo -- execute --sell native --buy usdt0 --amount 0.01 --chain arbitrum

# Track an executed swidge
npm run demo -- status <swidge-id> --chain arbitrum

# Discover supported chains and route tokens
npm run demo -- chains
npm run demo -- tokens --chain ethereum --to-chain base
```

## 📦 Publishing

Publishing a GitHub release runs `.github/workflows/publish.yml`, which publishes to npm with [trusted publishing](https://docs.npmjs.com/trusted-publishers), so no npm token is needed. One-time setup:

1. Check that the `repository` field in `package.json` matches the GitHub repository (`zeriontech/wdk-protocol-swidge-zerion`).
2. Publish the first version by hand: `npm publish --access public --tag latest`.
3. On npmjs.com, add a GitHub Actions trusted publisher to the package with workflow `publish.yml`, environment `npm-publish` and `npm publish` allowed. Publish a release within 2 days, or the trusted publisher expires.

## 🔄 Migration

No version has been published to npm yet. Code written against the repository's 0.1.0 tag can follow the migration steps in [`CHANGELOG.md`](CHANGELOG.md) ("Migration from 0.1.0"); the unreleased changes list every change since.

## 📜 License

This project is licensed under the Apache License 2.0 - see the [LICENSE](LICENSE) file for details.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 🆘 Support

For support, please open an issue on the GitHub repository. For Zerion API questions, contact api@zerion.io.
