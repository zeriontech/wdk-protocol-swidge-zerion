# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `ZerionProtocol` named export, `ISwidgeProtocol` re-export and the `toSwidgeErrorReason` helper.
- Re-exports from `@tetherto/wdk-wallet/protocols`, so callers can import everything from this package: the error classes that the API can throw (`AccountRequiredError`, `ReadOnlyAccountRequiredError`, `ValueError`, `InvalidTokenError`, `ProviderRequiredError`, `ProviderError`, `SwidgeError`, `SwapError`, `BridgeError`, `MaximumFeeExceededError`, `NoSuchElementError`, `DisposalError`), `SwidgeProtocol`, `SwidgeErrorReason`, and the types `SwidgeStatus`, `SwidgeFeeType`, `SwidgeCommonOptions`, `SwidgeExactInOptions`, `SwidgeExactOutOptions`. Also the `ZerionProtocolSpecificConfig` type.
- `@throws` documentation for `ZerionApiClient`, the `ZerionProtocol` constructor and `DisposalError` on `swidge()`.
- `toProviderErrorReason` helper and the `NO_ROUTE_FOUND` reason constant.
- Type exports for the public API: `ZerionApiClientConfig`, `ZerionSwidgeStatusOptions`, `ZerionSwidgeStatusResult`, `ZerionSwidgeSupportedChain`, `ZerionSwidgeSupportedToken` and `ZerionSwidgeSupportedTokensOptions`.
- Errors thrown by `swidge()` after its first transaction was sent carry `transactions`, the transactions sent so far.
- `ProviderError` with reason `BROADCAST_OUTCOME_UNKNOWN` when a send fails in a way that does not prove the transaction was refused, including "already known" and "nonce too low" answers that a failover provider gets after an earlier broadcast, and JSON-RPC errors that cannot be classified. A refusal of the broadcast call itself (for example "insufficient funds" answered to `eth_sendRawTransaction`) also has this reason, unless the account was created directly with one RPC url: a provider with more than one RPC can send the call again after an earlier attempt broadcast the transaction, and an account from a wallet manager or WDK Core does not show which provider it has. A refusal of a call that comes before the broadcast keeps `SEND_FAILED` or `INSUFFICIENT_BALANCE`.
- `approvalPollIntervalMs` / `approvalTimeoutMs` configuration for standard-account approvals.
- Tests: the main flow through WDK Core, live quotes per network and live write flows (`npm run test:live`, gated on environment variables), and a Bare run of the packed module (`npm run test:bare`).
- `.env.example` with every variable that the demo, the examples and the tests read, a runnable read-only example in `examples/quote.js`, and coverage reporting (`npm run test:coverage`).
- README sections documenting the WDK status and fee mappings, configuration defaults, the supported interface version, the module's data flow, known limitations, and what to do for each error.

### Changed

- `@tetherto/wdk-wallet` is a caret dependency (`^1.0.0-beta.27`), so the module shares one copy with `@tetherto/wdk` and `registerProtocol` recognises it. The wallet modules (`@tetherto/wdk-wallet-evm`, `@tetherto/wdk-wallet-evm-erc-4337`) stay development dependencies; the module does not import them at runtime.
- `quoteSwidge()` (and `quoteSwap()` / `quoteBridge()`) no longer apply the fee caps and no longer throw `MaximumFeeExceededError`. `swidge()` still enforces them.
- `ZerionApiError.reason` is a `ProviderErrorReason` value where one exists (`UNAUTHORIZED`, `FORBIDDEN`, `REQUEST_TIMEOUT`, `INTERNAL_SERVER_ERROR`, `NETWORK_ERROR`); the rest use the module's own values `NOT_FOUND` (404), `RATE_LIMITED` (429), `BAD_REQUEST` (any other 4xx) and `INVALID_RESPONSE` (an invalid payload). `toProviderErrorReason` always returns a reason. `code` always keeps the title. Network failures use `code: 'NETWORK_ERROR'` (was `'network_error'`), timeouts `REQUEST_TIMEOUT`, and both carry the original error as `cause`.
- `ZerionQuoteError.reason` is `'NO_ROUTE_FOUND'` when no route exists (it was `undefined`, because `SwidgeErrorReason` has no `ROUTE_NOT_SUPPORTED`).
- Insufficient native funds (ethers `INSUFFICIENT_FUNDS`, or AA50 from an ERC-4337 paymaster) throw `SwidgeError` with reason `INSUFFICIENT_BALANCE`. Wallet errors that a method does not declare are wrapped in `ProviderError`.
- `getSwidgeStatus` maps receipt status `1` to completed (pending for bridges), `0` to failed and anything else to pending. A source transaction replaced by another with the same nonce reports `cancelled` instead of staying `pending`. ERC-4337 accounts use the user operation's `success` flag, so a reverted user operation reports `failed`.
- `getSupportedTokens` returns `[]` for a chain Zerion does not support, instead of throwing `ValueError`.
- `types/` is maintained by hand; the build no longer generates or patches it. `npm run build:types` is replaced by `npm run test:types`.
- Examples use USD₮.
- The Bare entry loads `bare-wdk-runtime` (it was `bare-node-runtime`), as `create-wdk-module` generates it.
- ERC-4337 accounts in token-paymaster mode: the network fee is quoted and reported in the paymaster token, and `maxNetworkFeeBps` converts it with that token's decimals and Zerion price. The cap fails closed (`MaximumFeeExceededError`) when the fee cannot be converted. Before, the fee was labelled with the native token and the cap never triggered.
- Built against `@tetherto/wdk-wallet` 1.0.0-beta.28 (range `^1.0.0-beta.27`); the README badge follows the reader's colour scheme.
- Errors follow the WDK taxonomy: `ZerionApiError` extends `ProviderError`, `ZerionQuoteError` extends `SwidgeError` and carries a standard `reason`; invalid options throw `ValueError`, unknown tokens `InvalidTokenError`, fee-cap violations `MaximumFeeExceededError`.
- Standard (EOA) accounts: `swidge()` sends a required approval itself and waits for it to confirm before sending the swap, instead of throwing `ZerionAllowanceError`.
- **Breaking:** same-chain swidge ids are the transaction hash; cross-chain ids keep the `fromChain:toChain:hash` form. `getSwidgeStatus` throws `NoSuchElementError` when no transaction exists for the id.
- The legacy `swap` / `quoteSwap` / `bridge` / `quoteBridge` methods are inherited from `SwidgeProtocol` instead of being overridden.
- `getSupportedChains` resolves native token symbols through the API for chains without a built-in symbol.

### Removed

- **Breaking:** `ZerionError`, `ZerionCapabilityError` and `ZerionAllowanceError`.

### Fixed

- A non-string `refundAddress` (for example `null`) throws `ValueError` instead of `TypeError`.
- Waived protocol fees, which the API reports without a denomination or fiat value, no longer reject quotes or fail fee-cap checks.
- Receipt and transaction lookups, approval polling and broadcasting surface provider failures as `ProviderError`; unknown swidge ids throw the module's `NoSuchElementError` even when the wallet packages carry their own copy of `@tetherto/wdk-wallet`.

### Security

- Refreshed the dependency tree (`npm audit fix`). The runtime dependencies report no known vulnerabilities (`npm audit --omit=dev`). The remaining advisories are in development-only tools: jest's `glob` and `minimatch`, and the `ws` copy pinned by `ethers` in the wallet packages used by the tests.

### Migration from 0.1.0

1. **Replace the removed error classes.** In 0.1.0 every error extended `ZerionError`. Now every error is a WDK error from `@tetherto/wdk-wallet/protocols`: check `instanceof` against the WDK classes and switch on `reason`.

   | 0.1.0 | Now |
   |-------|-----|
   | `ZerionError` (`invalid_options`, `invalid_config`, `invalid_id`) | `ValueError` |
   | `ZerionError` (`missing_account`) | `ReadOnlyAccountRequiredError` |
   | `ZerionError` (`read_only_account`) | `AccountRequiredError` |
   | `ZerionError` (`min_amount_out_not_met`) | `ZerionQuoteError` (a `SwidgeError`) with `reason: 'COULD_NOT_MET_THRESHOLD'` |
   | `ZerionError` (`fee_cap_unverifiable`) | `MaximumFeeExceededError` (from `swidge()` only) |
   | `ZerionCapabilityError` | `ValueError` (exact-output requests, unknown chains, a Solana destination without `recipient`, a different `refundAddress`, a status lookup from the wrong chain), `InvalidTokenError` (a token with no implementation on the chain), or `ProviderRequiredError` (no provider) |
   | `ZerionAllowanceError` | Nothing: `swidge()` now sends the approval itself and waits for it. Remove your own approval step. |
   | `ZerionApiError`, `ZerionQuoteError` | Same names, now subclasses of `ProviderError` and `SwidgeError` |

2. **Read the new swidge ids.** In 0.1.0 every id was `fromChain:toChain:hash`. Now a same-chain swap's id is the plain transaction hash; cross-chain ids keep `fromChain:toChain:hash`. `getSwidgeStatus` accepts both forms, so ids stored before this release still resolve. Code that parses ids must accept a plain hash.
3. **Update error checks.** `ZerionApiError.reason` is now a `ProviderErrorReason` value; read the Zerion error title from `code`. Network failures have `code: 'NETWORK_ERROR'` instead of `'network_error'`. A missing route has `reason: 'NO_ROUTE_FOUND'`.
4. **Do not rely on `quoteSwidge()` for fee caps.** It returns the costs without checking them; `swidge()` still throws `MaximumFeeExceededError`.

## [0.1.0] - 2026-07-21

### Added

- `ZerionProtocol` implementing the WDK Swidge interface on the Zerion API (`GET /v1/swap/quotes/`): same-chain swaps and cross-chain bridges with best-route aggregation.
- `quoteSwidge` / `swidge` with EOA and ERC-4337 account support (atomic approval bundling for ERC-4337).
- `getSupportedChains` / `getSupportedTokens` driven by the Zerion chains and swap-fungibles endpoints.
- `getSwidgeStatus` via source-transaction receipts.
- Fee mapping (network / protocol / bridge) with `maxNetworkFeeBps` and `maxProtocolFeeBps` enforcement.
- Token references: ERC-20 addresses, Zerion fungible ids, and native sentinels (`'native'`, `0xeeee...eeee`).
