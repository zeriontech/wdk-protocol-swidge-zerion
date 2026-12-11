// Copyright 2026 Zerion
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

'use strict'

import {
  SwidgeProtocol,
  SwidgeError,
  SwidgeErrorReason,
  AccountRequiredError,
  InvalidTokenError,
  MaximumFeeExceededError,
  NoSuchElementError,
  ProviderError,
  ProviderRequiredError,
  ReadOnlyAccountRequiredError,
  ValueError
} from '@tetherto/wdk-wallet/protocols'

import { ZerionApiClient } from './zerion-api-client.js'
import { formatQuantity, invalidResponse, isZeroQuantity, parseQuantity, toPercent } from './amounts.js'
import { ZerionApiError, ZerionErrorReason, ZerionQuoteError, toSwidgeErrorReason } from './errors.js'
import { hasErrorClass, isRejectedSend, toOperationFailure, toProviderFailure } from './failures.js'

/** @typedef {import('@tetherto/wdk-wallet').IWalletAccount} IWalletAccount */
/** @typedef {import('@tetherto/wdk-wallet').IWalletAccountReadOnly} IWalletAccountReadOnly */

/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeProtocolConfig} SwidgeProtocolConfig */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeOptions} SwidgeOptions */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeQuote} SwidgeQuote */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeResult} SwidgeResult */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeFee} SwidgeFee */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeTransaction} SwidgeTransaction */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeStatusOptions} SwidgeStatusOptions */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeStatusResult} SwidgeStatusResult */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeSupportedChain} SwidgeSupportedChain */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeSupportedToken} SwidgeSupportedToken */
/** @typedef {import('@tetherto/wdk-wallet/protocols').SwidgeSupportedTokensOptions} SwidgeSupportedTokensOptions */

/** @typedef {import('@tetherto/wdk-wallet-evm').EvmTransaction} EvmTransaction */
/** @typedef {import('@tetherto/wdk-wallet-evm').WalletAccountReadOnlyEvm} WalletAccountReadOnlyEvm */
/** @typedef {import('@tetherto/wdk-wallet-evm').WalletAccountEvm} WalletAccountEvm */

/** @typedef {import('@tetherto/wdk-wallet-evm-erc-4337').WalletAccountReadOnlyEvmErc4337} WalletAccountReadOnlyEvmErc4337 */
/** @typedef {import('@tetherto/wdk-wallet-evm-erc-4337').WalletAccountEvmErc4337} WalletAccountEvmErc4337 */
/** @typedef {import('@tetherto/wdk-wallet-evm-erc-4337').EvmErc4337WalletPaymasterTokenConfig} EvmErc4337WalletPaymasterTokenConfig */
/** @typedef {import('@tetherto/wdk-wallet-evm-erc-4337').EvmErc4337WalletSponsorshipPolicyConfig} EvmErc4337WalletSponsorshipPolicyConfig */
/** @typedef {import('@tetherto/wdk-wallet-evm-erc-4337').EvmErc4337WalletNativeCoinsConfig} EvmErc4337WalletNativeCoinsConfig */

/** @typedef {import('./zerion-api-client.js').ZerionApiClientConfig} ZerionApiClientConfig */

/**
 * The settings of a Zerion protocol that do not depend on how it reaches the Zerion API.
 *
 * @typedef {Object} ZerionProtocolSettings
 * @property {number} [slippagePercent] - The maximum slippage in percent, from 0 up to (not including) 100, for the
 *   requests that set no `slippage` (default: a slippage that Zerion picks for the pair). The unit differs from the
 *   `slippage` option of a request, which is a decimal fraction.
 * @property {string} [currency] - The currency of the fiat values in the Zerion API responses (default: 'usd').
 * @property {number} [approvalPollIntervalMs] - How often a standard account checks whether its approval is
 *   confirmed, in milliseconds (default: 3,000).
 * @property {number} [approvalTimeoutMs] - How long a standard account waits for its approval to be confirmed, in
 *   milliseconds (default: 180,000).
 */

/**
 * The configuration of a Zerion protocol that brings its own Zerion API client.
 *
 * @typedef {Object} ZerionCustomClientConfig
 * @property {ZerionApiClient} client - The Zerion API client to send every request with.
 */

/**
 * The Zerion-specific configuration of a protocol: its settings, plus either an API key (with the options of the
 * client that the protocol creates) or a Zerion API client.
 *
 * @typedef {ZerionProtocolSettings & (ZerionApiClientConfig | ZerionCustomClientConfig)} ZerionProtocolSpecificConfig
 */

/**
 * The configuration of a Zerion protocol: the fee caps of the swidge protocol plus the Zerion-specific configuration.
 *
 * @typedef {SwidgeProtocolConfig & ZerionProtocolSpecificConfig} ZerionProtocolConfig
 */

/**
 * The execution configuration of one `swidge` call: fee caps that replace the configured ones, and, for an ERC-4337
 * account, fee payment settings that the account merges with its own configuration for this call.
 *
 * @typedef {SwidgeProtocolConfig & Partial<EvmErc4337WalletPaymasterTokenConfig | EvmErc4337WalletSponsorshipPolicyConfig | EvmErc4337WalletNativeCoinsConfig>} ZerionSwidgeConfig
 */

/**
 * The options of a Zerion swap or bridge: the options of a swidge.
 *
 * @typedef {SwidgeOptions} ZerionSwidgeOptions
 */

/**
 * The options of a Zerion swidge status lookup: the chains of the swidge.
 *
 * @typedef {SwidgeStatusOptions} ZerionSwidgeStatusOptions
 */

/**
 * The status of a Zerion swidge, with its source transaction.
 *
 * @typedef {SwidgeStatusResult} ZerionSwidgeStatusResult
 */

/**
 * A chain on which Zerion supports trading.
 *
 * @typedef {SwidgeSupportedChain} ZerionSwidgeSupportedChain
 */

/**
 * A token that a Zerion swap or bridge can use.
 *
 * @typedef {SwidgeSupportedToken} ZerionSwidgeSupportedToken
 */

/**
 * The filters of a Zerion token lookup: the chains of a route.
 *
 * @typedef {SwidgeSupportedTokensOptions} ZerionSwidgeSupportedTokensOptions
 */

/**
 * A chain of the Zerion API.
 *
 * @internal
 * @typedef {Object} ZerionChain
 * @property {string} id - The Zerion chain id, such as 'ethereum'.
 * @property {string | undefined} externalId - The EIP-155 chain id in hex, for EVM chains.
 * @property {string} name - The display name of the chain.
 * @property {Record<string, boolean>} flags - The capabilities of the chain, such as `supports_trading`.
 */

/**
 * A token on one chain.
 *
 * @internal
 * @typedef {Object} ZerionToken
 * @property {string} fungibleId - The Zerion fungible id of the token.
 * @property {string} symbol - The symbol of the token.
 * @property {number | undefined} decimals - The number of decimals of the token on the chain, when Zerion knows it.
 * @property {string | null} address - The address of the token contract, or null for the native coin.
 * @property {string} chain - The Zerion id of the chain.
 */

const NATIVE_TOKEN_SENTINELS = new Set(['native', '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'])

const EVM_ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/
const EVM_DATA_PATTERN = /^0x(?:[0-9a-fA-F]{2})*$/
const EVM_QUANTITY_PATTERN = /^(?:0x[0-9a-fA-F]+|\d+)$/
const TRANSACTION_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/
const ERC20_APPROVE_SELECTOR = '095ea7b3'
const ERC20_APPROVE_DATA_LENGTH = 2 + 8 + 64 + 64

const DEFAULT_APPROVAL_POLL_INTERVAL_MS = 3_000
const DEFAULT_APPROVAL_TIMEOUT_MS = 180_000
const DROPPED_RECHECK_DELAY_MS = 3_000
const NATIVE_SYMBOL_CONCURRENCY = 4
const BASIS_POINTS = 10_000

// The native coin symbols of common chains, so that getSupportedChains needs no
// request for them. Chains missing here are looked up through the Zerion API.
const NATIVE_TOKEN_SYMBOLS = new Map([
  ['arbitrum', 'ETH'],
  ['aurora', 'ETH'],
  ['avalanche', 'AVAX'],
  ['base', 'ETH'],
  ['binance-smart-chain', 'BNB'],
  ['blast', 'ETH'],
  ['celo', 'CELO'],
  ['ethereum', 'ETH'],
  ['fantom', 'FTM'],
  ['linea', 'ETH'],
  ['mantle', 'MNT'],
  ['optimism', 'ETH'],
  ['polygon', 'POL'],
  ['scroll', 'ETH'],
  ['solana', 'SOL'],
  ['xdai', 'XDAI'],
  ['zksync-era', 'ETH'],
  ['zora', 'ETH']
])

const NO_SUCH_ELEMENT = new Set(['NoSuchElementError'])

function sleep (ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// An EIP-155 chain id given as a number, a bigint, or a decimal or hex string.
function parseChainId (value) {
  if (typeof value === 'bigint') return value

  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : undefined

  return typeof value === 'string' && EVM_QUANTITY_PATTERN.test(value) ? BigInt(value) : undefined
}

function toBaseUnitAmount (value, name) {
  if (typeof value === 'number' ? Number.isSafeInteger(value) && value >= 0 : value >= 0n) return BigInt(value)

  throw new ValueError(`The '${name}' option must be a non-negative safe integer or a non-negative bigint.`)
}

function assertFeeCap (value, name) {
  if (value !== undefined && !(typeof value === 'bigint' ? value >= 0n : Number.isFinite(value) && value >= 0)) {
    throw new ValueError(`The '${name}' option must be a finite, non-negative number or a non-negative bigint.`)
  }
}

function assertDuration (value, name) {
  if (value !== undefined && !(Number.isFinite(value) && value >= 0)) {
    throw new ValueError(`The '${name}' option must be a finite number of milliseconds, 0 or more.`)
  }
}

function feeCapToNumber (value) {
  return typeof value === 'bigint' && value > BigInt(Number.MAX_SAFE_INTEGER) ? Number.POSITIVE_INFINITY : Number(value)
}

// A per-call configuration without its undefined entries, so that an explicit
// `undefined` never replaces a configured value.
function definedEntries (config) {
  return Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined))
}

function encodeApprove (spender, amount) {
  return `0x${ERC20_APPROVE_SELECTOR}${spender.slice(2).toLowerCase().padStart(64, '0')}${amount.toString(16).padStart(64, '0')}`
}

function toToken (fungible, chain) {
  const implementation = fungible?.attributes?.implementations?.find(entry => entry.chain_id === chain.id)

  if (!implementation) return undefined

  return {
    fungibleId: fungible.id,
    symbol: fungible.attributes.symbol ?? '',
    decimals: implementation.decimals,
    address: implementation.address || null,
    chain: chain.id
  }
}

function isErc4337Account (account) {
  // Detected by its user-operation surface, so no wallet package is imported at runtime and a second copy of the
  // erc-4337 package is recognised as well.
  return typeof account.getUserOperationReceipt === 'function'
}

// Attaches the transactions sent so far to an error thrown while executing a
// swidge, so that callers can reconcile a partial execution. An error that cannot
// carry them is wrapped in one that does.
function withTransactions (err, transactions) {
  const sent = [...transactions]

  if (typeof err === 'object' && err !== null && Reflect.set(err, 'transactions', sent)) return err

  return Object.assign(new SwidgeError(`The swidge failed after it sent ${sent.length} transaction(s): ${String(err)}`, {
    reason: ZerionErrorReason.INCOMPLETE_EXECUTION,
    cause: err
  }), { transactions: sent })
}

async function mapWithConcurrency (items, limit, fn) {
  const results = new Array(items.length)
  let next = 0

  const worker = async () => {
    while (next < items.length) {
      const index = next++

      results[index] = await fn(items[index])
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))

  return results
}

export default class ZerionProtocol extends SwidgeProtocol {
  /**
   * Creates a new Zerion swidge protocol without binding it to a wallet account. It can list the supported chains and
   * tokens.
   *
   * @overload
   * @param {undefined} [account] - The wallet account to use to interact with the protocol.
   * @param {ZerionProtocolConfig} [config] - The Zerion protocol configuration.
   * @throws {ValueError} If the configuration has neither an API key nor a Zerion API client.
   * @throws {ValueError} If `maxNetworkFeeBps` or `maxProtocolFeeBps` is not a finite, non-negative number or bigint.
   * @throws {ValueError} If `slippagePercent` is not a finite number from 0 up to (not including) 100.
   * @throws {ValueError} If `approvalPollIntervalMs` or `approvalTimeoutMs` is not a finite, non-negative number.
   * @throws {ValueError} If `timeoutMs`, `maxRetries` or `retryDelayMs` is not valid for the Zerion API client.
   */

  /**
   * Creates a new read-only Zerion swidge protocol. It can quote swaps and bridges, and look up their status.
   *
   * @overload
   * @param {IWalletAccountReadOnly} account - The wallet account to use to interact with the protocol.
   * @param {ZerionProtocolConfig} [config] - The Zerion protocol configuration.
   * @throws {ValueError} If the configuration has neither an API key nor a Zerion API client.
   * @throws {ValueError} If `maxNetworkFeeBps` or `maxProtocolFeeBps` is not a finite, non-negative number or bigint.
   * @throws {ValueError} If `slippagePercent` is not a finite number from 0 up to (not including) 100.
   * @throws {ValueError} If `approvalPollIntervalMs` or `approvalTimeoutMs` is not a finite, non-negative number.
   * @throws {ValueError} If `timeoutMs`, `maxRetries` or `retryDelayMs` is not valid for the Zerion API client.
   */

  /**
   * Creates a new Zerion swidge protocol. It can quote and execute swaps and bridges, and look up their status.
   *
   * @overload
   * @param {IWalletAccount} account - The wallet account to use to interact with the protocol.
   * @param {ZerionProtocolConfig} [config] - The Zerion protocol configuration.
   * @throws {ValueError} If the configuration has neither an API key nor a Zerion API client.
   * @throws {ValueError} If `maxNetworkFeeBps` or `maxProtocolFeeBps` is not a finite, non-negative number or bigint.
   * @throws {ValueError} If `slippagePercent` is not a finite number from 0 up to (not including) 100.
   * @throws {ValueError} If `approvalPollIntervalMs` or `approvalTimeoutMs` is not a finite, non-negative number.
   * @throws {ValueError} If `timeoutMs`, `maxRetries` or `retryDelayMs` is not valid for the Zerion API client.
   */
  constructor (account, config = /** @type {ZerionProtocolConfig} */ ({})) {
    super(account, config)

    assertFeeCap(config.maxNetworkFeeBps, 'maxNetworkFeeBps')
    assertFeeCap(config.maxProtocolFeeBps, 'maxProtocolFeeBps')

    if (config.slippagePercent !== undefined && !(Number.isFinite(config.slippagePercent) && config.slippagePercent >= 0 && config.slippagePercent < 100)) {
      throw new ValueError("The 'slippagePercent' option must be a finite number from 0 up to (not including) 100.")
    }

    assertDuration(config.approvalPollIntervalMs, 'approvalPollIntervalMs')
    assertDuration(config.approvalTimeoutMs, 'approvalTimeoutMs')

    /**
     * The Zerion protocol configuration.
     *
     * @protected
     * @type {ZerionProtocolConfig}
     */
    this._config = config

    /** @private */
    this._client = config.client ?? new ZerionApiClient(config)

    // Reuse the provider that the wallet account already built. This keeps its
    // failover behaviour when it was configured with several rpcs.
    /** @private */
    this._provider = /** @type {WalletAccountReadOnlyEvm | undefined} */ (account)?._provider

    /** @private */
    this._chainsPromise = undefined

    /** @private */
    this._providerChainIdPromise = undefined

    /** @private */
    this._fungibles = new Map()
  }

  /**
   * Quotes the estimated costs and output of a swidge operation.
   * Returns a non-binding quote; the actual execution is performed
   * by {@link swidge}.
   *
   * Zerion returns the best route of the DEX aggregators and bridges it compares. The network fee is the estimate of
   * the wallet account for the transactions that {@link swidge} would send; for a standard account that must approve
   * the input token first, it is the estimate of the approval plus the estimate of Zerion for the swap. Quotes apply no
   * fee caps and no `minAmountOut`: {@link swidge} enforces them.
   *
   * @param {ZerionSwidgeOptions} options - The swidge options.
   * @returns {Promise<SwidgeQuote>} The quoted swidge details.
   * @throws {ReadOnlyAccountRequiredError} If the protocol was created without a wallet account.
   * @throws {ValueError} If the swidge options are not valid, including an exact-output request (`toTokenAmount`),
   *   which the Zerion API does not support.
   * @throws {ValueError} If Zerion does not support the chain of the account.
   * @throws {InvalidTokenError} If Zerion does not know a token, or the token has no deployment on its chain.
   * @throws {ProviderRequiredError} If the account is not connected to a provider.
   * @throws {ProviderError} If the Zerion API or the provider of the account fails; the Zerion API fails with the
   *   sub-class `ZerionApiError`.
   * @throws {SwidgeError} If the swidge fails with an error: Zerion has no executable route (`ZerionQuoteError`), the
   *   transaction reverts, or the account cannot pay the network fee.
   */
  async quoteSwidge (options) {
    const { request, context } = await this._buildQuoteRequest(options)

    const quote = this._selectQuote(await this._client.getSwapQuotes(request))

    const { mapped } = await this._prepareQuote(quote, context, undefined)

    return mapped
  }

  /**
   * Executes a swidge operation.
   *
   * When the input token is not approved yet, the approval is part of the swidge: an ERC-4337 account sends it with
   * the swap in one user operation, a standard account sends it first, waits until it is confirmed, then sends the
   * swap. The approval is always for the input amount, never more. The result lists every transaction sent.
   *
   * `maxNetworkFeeBps` also holds for the fee that the account signs, which the wallet estimates again when it sends:
   * a standard account signs the gas limit and fee rate that are checked right before each send (the approval leaves
   * the part of the cap that Zerion estimates for the swap), and an ERC-4337 account, which builds the quoted user
   * operation again if the quote is too old or its nonce was taken, gets the cap as its `transactionMaxFee` for the
   * call, unless its own is lower. If gas prices rise above the cap after the quote, nothing more is sent.
   *
   * An error thrown after the first transaction was sent carries `transactions`, the transactions sent so far. A
   * `ProviderError` with the reason `'BROADCAST_OUTCOME_UNKNOWN'` means the last transaction may have been broadcast:
   * check the account before you retry.
   *
   * @param {ZerionSwidgeOptions} options - The swidge options.
   * @param {ZerionSwidgeConfig} [config] - Optional provider-specific execution configuration: fee caps that
   *   replace the configured ones for this call (an `undefined` value keeps the configured cap), and, for an ERC-4337
   *   account, fee payment settings that the account merges with its own configuration for this call.
   * @returns {Promise<SwidgeResult>} The swidge execution result.
   * @throws {AccountRequiredError} If the protocol was created without a wallet account.
   * @throws {AccountRequiredError} If the protocol was created with a read-only account.
   * @throws {DisposalError} If the account has been disposed.
   * @throws {ValueError} If the swidge options are not valid, including an exact-output request (`toTokenAmount`),
   *   which the Zerion API does not support.
   * @throws {ValueError} If `maxNetworkFeeBps` or `maxProtocolFeeBps` in `config` is not a finite, non-negative number
   *   or bigint.
   * @throws {ValueError} If Zerion does not support the chain of the account.
   * @throws {InvalidTokenError} If Zerion does not know a token, or the token has no deployment on its chain.
   * @throws {ProviderRequiredError} If the account is not connected to a provider.
   * @throws {ProviderError} If the Zerion API or the provider of the account fails, or the provider is on another chain
   *   than the quote (`'CHAIN_MISMATCH'`); `'BROADCAST_OUTCOME_UNKNOWN'` means that the last transaction may have been
   *   broadcast.
   * @throws {SwidgeError} If the swidge fails with an error: Zerion has no executable route or cannot meet
   *   `minAmountOut` (`ZerionQuoteError`), a transaction reverts, the account cannot pay the network fee, or the
   *   approval of a standard account reverts or is replaced.
   * @throws {MaximumFeeExceededError} If `maxNetworkFeeBps` or `maxProtocolFeeBps` is set and the fee exceeds it, including
   *   a network fee that rises above the cap before a send (an ERC-4337 account throws its own error for it).
   * @throws {MaximumFeeExceededError} If `maxNetworkFeeBps` or `maxProtocolFeeBps` is set and the Zerion API does not
   *   return the USD values (or, for a paymaster token, the price) needed to check it.
   */
  async swidge (options, config = {}) {
    this._assertWritableAccount()

    const overrides = definedEntries(config)

    assertFeeCap(overrides.maxNetworkFeeBps, 'maxNetworkFeeBps')
    assertFeeCap(overrides.maxProtocolFeeBps, 'maxProtocolFeeBps')

    const settings = { ...this._config, ...overrides }

    // Everything but the fee caps configures the fee payment of an erc-4337 account.
    const { maxNetworkFeeBps, maxProtocolFeeBps, ...walletConfig } = overrides

    const { request, context } = await this._buildQuoteRequest(options)

    const quote = this._selectQuote(await this._client.getSwapQuotes(request))

    const { mapped, swapTx, approveTx, networkFee, swapFeeEstimate } = await this._prepareQuote(quote, context, walletConfig)

    this._enforceProtocolFeeCap(quote.attributes, settings.maxProtocolFeeBps)

    const networkCap = settings.maxNetworkFeeBps === undefined
      ? undefined
      : await this._networkFeeCap(quote.attributes, settings.maxNetworkFeeBps, networkFee, context.inputChain)

    networkCap?.assert(networkFee.amount)

    if (context.minAmountOut !== undefined && mapped.toTokenAmountMin < context.minAmountOut) {
      throw new ZerionQuoteError(
        `The quoted minimum output (${mapped.toTokenAmountMin}) is below the requested minAmountOut (${context.minAmountOut}).`,
        { reason: SwidgeErrorReason.COULD_NOT_MET_THRESHOLD }
      )
    }

    await this._assertProviderChain(context.inputChain)

    const account = /** @type {WalletAccountEvm | WalletAccountEvmErc4337} */ (this._account)
    const erc4337 = isErc4337Account(account)
    const chain = context.inputChain.id

    /** @type {SwidgeTransaction[]} */
    const transactions = []

    /** @type {bigint[]} */
    const paidFees = []

    // An account created with one rpc url sends each call once. Any other
    // provider may send a call again on another rpc: a list of rpcs does, and a
    // provider object (which a wallet manager also gives its accounts) does not
    // show whether it does.
    const mayRetry = typeof account.config.provider !== 'string'

    // The wallet estimates the fee again when it sends, and gas prices can rise
    // after the quote: the fee that the account signs is held to the cap too.
    // An erc-4337 account refuses an operation above its transactionMaxFee.
    const limit = networkCap?.limit
    const ownMaxFee = walletConfig.transactionMaxFee ?? account.config.transactionMaxFee
    const sendConfig = erc4337 && limit !== undefined
      ? { ...walletConfig, transactionMaxFee: ownMaxFee !== undefined && BigInt(ownMaxFee) < limit ? ownMaxFee : limit }
      : walletConfig

    // `reserved` is the part of the cap that the other transaction of the swidge takes.
    const send = async (tx, reserved = 0n) => {
      try {
        if (erc4337) return await /** @type {WalletAccountEvmErc4337} */ (account).sendTransaction(tx, sendConfig)

        if (limit === undefined) return await /** @type {WalletAccountEvm} */ (account).sendTransaction(tx)

        // A standard account signs the gas limit and fee rate that are checked here.
        const priced = await this._withCurrentGas(tx)

        networkCap.assert(reserved + priced.fee)

        return await /** @type {WalletAccountEvm} */ (account).sendTransaction(priced.tx)
      } catch (err) {
        // The only catch of this module that is not selective. A send can fail
        // after the node or the bundler received the transaction, so only an
        // error that proves a refusal before the broadcast is translated; any
        // other error, whatever its kind, means that the transaction may be on
        // its way, and the caller must be told so instead of retrying blindly.
        if (!isRejectedSend(err, mayRetry)) {
          throw new ProviderError(
            `The outcome of the transaction broadcast is unknown, the transaction may have been sent: ${err?.message ?? err}`,
            { reason: ZerionErrorReason.BROADCAST_OUTCOME_UNKNOWN, cause: err }
          )
        }

        const message = 'The wallet refused to send the transaction'

        throw toOperationFailure(err, message) ?? toProviderFailure(err, message) ?? err
      }
    }

    let hash

    try {
      if (erc4337) {
        const sent = await send(approveTx ? [approveTx, swapTx] : [swapTx])

        hash = sent.hash

        if (approveTx) transactions.push({ hash, chain, type: 'approval' })

        transactions.push({ hash, chain, type: 'source' })
        paidFees.push(sent.fee)
      } else {
        if (approveTx) {
          // The approval leaves the part of the cap that Zerion estimates for the swap.
          const approval = await send(approveTx, swapFeeEstimate)

          transactions.push({ hash: approval.hash, chain, type: 'approval' })
          paidFees.push(approval.fee)

          await this._waitForApproval(approval.hash, settings)
        }

        // After an approval, the swap is priced for the first time here: the
        // send checks its real cost together with the fee of the approval.
        const sent = await send(swapTx, paidFees[0] ?? 0n)

        hash = sent.hash

        transactions.push({ hash, chain, type: 'source' })
        paidFees.push(sent.fee)
      }
    } catch (err) {
      throw withTransactions(err, transactions)
    }

    const networkFeePaid = paidFees.reduce((sum, fee) => sum + fee, 0n)

    return {
      id: context.inputChain.id === context.outputChain.id ? hash : `${context.inputChain.id}:${context.outputChain.id}:${hash}`,
      hash,
      fees: mapped.fees.map(fee => fee.type === 'network' ? { ...fee, amount: networkFeePaid } : fee),
      transactions,
      fromTokenAmount: mapped.fromTokenAmount,
      toTokenAmount: mapped.toTokenAmount,
      toTokenAmountMin: mapped.toTokenAmountMin
    }
  }

  /**
   * Retrieves the current status of an in-flight swidge.
   *
   * The status comes from the source transaction, read through the wallet account, which must be on the source chain.
   * A same-chain swap is 'completed' once its transaction succeeds. A bridge stays 'pending' after its source
   * transaction succeeds, because the Zerion API does not track the destination chain. A source transaction that
   * another transaction with its nonce replaced is 'cancelled'. For an ERC-4337 account the id holds the user
   * operation hash, and the success of the user operation decides.
   *
   * @param {string} id - The swidge execution identifier returned by swidge: the source transaction hash (the user
   *   operation hash for an ERC-4337 account) for a same-chain swap, or 'fromChain:toChain:hash' for a bridge.
   * @param {ZerionSwidgeStatusOptions} [options] - Optional hints to assist provider lookups: the chains of a swidge
   *   whose id is a bare hash; for a bridge, give `toChain`.
   * @returns {Promise<ZerionSwidgeStatusResult>} The current swidge status.
   * @throws {ValueError} If the id is neither a transaction hash nor 'fromChain:toChain:hash'.
   * @throws {ValueError} If Zerion does not support a chain of the id, of the options, or of the account.
   * @throws {ValueError} If the source chain of the swidge is not the chain of the account.
   * @throws {NoSuchElementError} If no transaction exists for the id.
   * @throws {ProviderRequiredError} If the protocol was created without a wallet account.
   * @throws {ProviderRequiredError} If the account is not connected to a provider.
   * @throws {ProviderError} If the Zerion API or the provider of the account fails.
   */
  async getSwidgeStatus (id, options = {}) {
    const parts = id.split(':')
    const hash = parts[parts.length - 1]

    if ((parts.length !== 1 && parts.length !== 3) || !TRANSACTION_HASH_PATTERN.test(hash)) {
      throw new ValueError(`Invalid swidge id ('${id}'): expected a transaction hash or 'fromChain:toChain:hash'.`)
    }

    if (!this._account) {
      throw new ProviderRequiredError('The protocol must be created with a wallet account that is connected to a provider to look up a swidge.')
    }

    const accountChain = await this._getAccountChain()

    const fromChainRef = options.fromChain ?? (parts.length === 3 ? parts[0] : undefined)
    const toChainRef = options.toChain ?? (parts.length === 3 ? parts[1] : undefined)

    if (fromChainRef !== undefined) {
      const fromChain = await this._normalizeChain(fromChainRef)

      if (fromChain.id !== accountChain.id) {
        throw new ValueError(`Swidge status lookups must be performed with an account on the source chain ('${fromChain.id}').`)
      }
    }

    const toChain = toChainRef !== undefined ? await this._normalizeChain(toChainRef) : accountChain

    /** @type {SwidgeTransaction[]} */
    const transactions = [{ hash, chain: accountChain.id, type: 'source' }]

    let receipt = await this._getTransaction(id, hash)

    // The wallet reads 'dropped' when the nonce of the account is above the
    // nonce of the transaction. That is also true when the transaction was
    // mined between its two reads, or when a load-balanced rpc answers them
    // from two nodes and the one without the receipt is a block behind. Read
    // it again a few seconds later before reporting it.
    if (receipt.finality === 'dropped') {
      await sleep(DROPPED_RECHECK_DELAY_MS)

      receipt = await this._getTransaction(id, hash)

      if (receipt.finality === 'dropped') return { status: 'cancelled', transactions }
    }

    if (receipt.finality !== 'confirmed' && receipt.finality !== 'final') return { status: 'pending', transactions }

    if (receipt.success === false) return { status: 'failed', transactions }

    // A receipt without a success flag is not recognised, so it reads as pending.
    if (receipt.success !== true) return { status: 'pending', transactions }

    return { status: toChain.id === accountChain.id ? 'completed' : 'pending', transactions }
  }

  /**
   * Retrieves the chains supported by the provider for swidge operations.
   *
   * These are the chains on which Zerion supports trading. The native coin symbols of common chains are built in; the
   * others are looked up through the Zerion API.
   *
   * @returns {Promise<ZerionSwidgeSupportedChain[]>} The supported chains.
   * @throws {ProviderError} If the Zerion API fails to return the chains or the native coin of a chain.
   */
  async getSupportedChains () {
    const chains = (await this._getChains()).filter(chain => chain.flags.supports_trading)

    const nativeTokens = await mapWithConcurrency(chains, NATIVE_SYMBOL_CONCURRENCY, async (chain) => {
      return NATIVE_TOKEN_SYMBOLS.get(chain.id) ?? (await this._getNativeToken(chain)).symbol
    })

    return chains.map((chain, index) => ({
      id: chain.id,
      name: chain.name,
      type: chain.id === 'solana' ? 'svm' : 'evm',
      nativeToken: nativeTokens[index]
    }))
  }

  /**
   * Retrieves the tokens supported by the provider for swidge operations.
   *
   * For a route between two chains, the tokens that Zerion can bridge from `fromChain` and to `toChain` are returned,
   * each with its chain. For one chain, the first 100 tokens deployed on it by market cap are returned. Without chain
   * filters, the chain of the account is used, or Ethereum when the protocol has no account connected to a chain. A
   * chain that Zerion does not support has no tokens, so the method returns an empty array. Zerion cannot filter the
   * tokens of a route by `fromToken`, so that option is ignored.
   *
   * @param {ZerionSwidgeSupportedTokensOptions} [options] - Optional filters for chain- or route-scoped token
   *   discovery.
   * @returns {Promise<ZerionSwidgeSupportedToken[]>} The supported tokens.
   * @throws {ProviderError} If the Zerion API fails to return the tokens, or the provider of the account fails to
   *   report its network.
   */
  async getSupportedTokens (options = {}) {
    let fromChain, toChain

    if (options.fromChain !== undefined || options.toChain !== undefined) {
      [fromChain, toChain] = await Promise.all([
        options.fromChain !== undefined ? this._findChain(options.fromChain) : undefined,
        options.toChain !== undefined ? this._findChain(options.toChain) : undefined
      ])

      if ((options.fromChain !== undefined && !fromChain) || (options.toChain !== undefined && !toChain)) return []
    } else if (this._account && (this._provider || this._account.config.chainId !== undefined)) {
      fromChain = await this._findChain(await this._getAccountChainId())

      if (!fromChain) return []
    } else {
      fromChain = await this._findChain('ethereum')
    }

    if (fromChain && toChain && fromChain.id !== toChain.id) {
      const [inputSide, outputSide] = await Promise.all([
        this._client.getSwapFungibles({ inputChainId: fromChain.id, outputChainId: toChain.id, direction: 'input' }),
        this._client.getSwapFungibles({ inputChainId: fromChain.id, outputChainId: toChain.id, direction: 'output' })
      ])

      return [
        ...this._mapSupportedTokens(inputSide.data, fromChain),
        ...this._mapSupportedTokens(outputSide.data, toChain)
      ]
    }

    const chain = /** @type {ZerionChain} */ (fromChain ?? toChain)

    const response = await this._client.listFungibles({ implementationChainId: chain.id })

    return this._mapSupportedTokens(response.data, chain)
  }

  /** @private */
  _mapSupportedTokens (fungibles, chain) {
    const tokens = []

    for (const fungible of fungibles ?? []) {
      const token = toToken(fungible, chain)

      if (!token) continue

      tokens.push({
        token: token.fungibleId,
        chain: token.chain,
        symbol: token.symbol,
        decimals: token.decimals,
        ...(token.address ? { address: token.address } : {}),
        ...(fungible.attributes.name ? { name: fungible.attributes.name } : {})
      })
    }

    return tokens
  }

  /** @private */
  _assertWritableAccount () {
    if (typeof (/** @type {IWalletAccount | undefined} */ (this._account))?.sendTransaction === 'function') return

    throw new AccountRequiredError("The 'swidge(options)' method requires the protocol to be initialized with a non read-only evm account.")
  }

  /** @private */
  async _getTransaction (id, hash) {
    try {
      return await /** @type {WalletAccountReadOnlyEvm | WalletAccountReadOnlyEvmErc4337} */ (this._account).getTransaction(hash)
    } catch (err) {
      if (hasErrorClass(err, NO_SUCH_ELEMENT)) {
        throw new NoSuchElementError(`No swidge found for id ('${id}').`, { cause: err })
      }

      throw toProviderFailure(err, `The transaction ('${hash}') could not be read`) ?? err
    }
  }

  /** @private */
  async _waitForApproval (hash, settings) {
    const interval = settings.approvalPollIntervalMs ?? DEFAULT_APPROVAL_POLL_INTERVAL_MS
    const timeout = settings.approvalTimeoutMs ?? DEFAULT_APPROVAL_TIMEOUT_MS
    const deadline = Date.now() + timeout
    const account = /** @type {WalletAccountEvm} */ (this._account)

    let dropped = 0
    let lastFailure

    while (true) {
      let receipt

      try {
        receipt = await account.getTransaction(hash)
      } catch (err) {
        // A node may not index the transaction yet (NoSuchElementError), and
        // some public rpcs reject lookups of hashes they do not know yet: keep
        // polling until the deadline.
        if (!hasErrorClass(err, NO_SUCH_ELEMENT)) {
          lastFailure = toProviderFailure(err, `The approval transaction ('${hash}') could not be read`)

          if (!lastFailure) throw err
        }
      }

      if (receipt?.finality === 'dropped') {
        // Two readings in a row, as the wallet's own waitForTransaction does.
        if (++dropped >= 2) {
          throw new SwidgeError(`The approval transaction ('${hash}') was replaced by another transaction with its nonce.`, {
            reason: ZerionErrorReason.APPROVAL_DROPPED
          })
        }
      } else {
        dropped = 0

        if (receipt?.finality === 'confirmed' || receipt?.finality === 'final') {
          if (!receipt.success) {
            throw new SwidgeError(`The approval transaction ('${hash}') reverted.`, { reason: ZerionErrorReason.APPROVAL_REVERTED })
          }

          return
        }
      }

      if (Date.now() >= deadline) {
        throw new ProviderError(`The approval transaction ('${hash}') was not confirmed within ${timeout}ms.`, {
          reason: ZerionErrorReason.APPROVAL_TIMEOUT,
          cause: lastFailure
        })
      }

      await sleep(interval)
    }
  }

  /** @private */
  async _getChains () {
    this._chainsPromise ??= this._client.getChains().then(
      response => (response.data ?? []).map(chain => ({
        id: chain.id,
        externalId: chain.attributes?.external_id,
        name: chain.attributes?.name ?? chain.id,
        flags: chain.attributes?.flags ?? {}
      })),
      err => {
        this._chainsPromise = undefined

        throw err
      }
    )

    return await this._chainsPromise
  }

  /** @private */
  async _getProviderChainId () {
    this._providerChainIdPromise ??= this._provider.getNetwork().then(
      network => network.chainId,
      err => {
        this._providerChainIdPromise = undefined

        throw toProviderFailure(err, 'The provider of the account could not report its network') ?? err
      }
    )

    return await this._providerChainIdPromise
  }

  /** @private */
  async _getAccountChainId () {
    const { chainId } = /** @type {WalletAccountReadOnlyEvm | WalletAccountReadOnlyEvmErc4337} */ (this._account).config

    if (chainId !== undefined) return chainId

    if (!this._provider) {
      throw new ProviderRequiredError('The wallet must be connected to a provider in order to perform swidge operations.')
    }

    return await this._getProviderChainId()
  }

  /** @private */
  async _getAccountChain () {
    return await this._normalizeChain(await this._getAccountChainId())
  }

  /** @private */
  async _assertProviderChain (chain) {
    const chainId = await this._getProviderChainId()

    if (chainId !== parseChainId(chain.externalId)) {
      throw new ProviderError(`The provider of the account is on chain ${chainId}, but the quote is for chain '${chain.id}'.`, {
        reason: ZerionErrorReason.CHAIN_MISMATCH
      })
    }
  }

  /** @private */
  async _findChain (chainRef) {
    const chains = await this._getChains()
    const chainId = parseChainId(chainRef)

    if (chainId === undefined) return chains.find(chain => chain.id === chainRef)

    return chains.find(chain => parseChainId(chain.externalId) === chainId)
  }

  /** @private */
  async _normalizeChain (chainRef) {
    const chain = await this._findChain(chainRef)

    if (!chain) {
      throw new ValueError(`Unknown chain ('${chainRef}'). Use a Zerion chain id (see getSupportedChains) or an EIP-155 chain id.`)
    }

    return chain
  }

  /** @private */
  async _getFungible (key, request) {
    const cached = this._fungibles.get(key)

    if (cached) return cached

    const fungible = (await request()).data

    this._fungibles.set(key, fungible)

    return fungible
  }

  /** @private */
  async _getNativeToken (chain) {
    // A 404 stays a ZerionApiError: Zerion lists the chain, so it must know its native coin.
    const fungible = await this._getFungible(`native:${chain.id}`, () => this._client.getFungibleByImplementation(chain.id))

    const token = toToken(fungible, chain)

    if (!token) throw invalidResponse(`The Zerion API returned no native coin for chain ('${chain.id}').`)

    return token
  }

  /** @private */
  async _lookupToken (ref, chain, key, request) {
    let fungible

    try {
      fungible = await this._getFungible(key, request)
    } catch (err) {
      if (err instanceof ZerionApiError && err.status === 404) {
        throw new InvalidTokenError(`Token ('${ref}') is not known to Zerion.`, { cause: err })
      }

      throw err
    }

    const token = toToken(fungible, chain)

    if (!token) throw new InvalidTokenError(`Token ('${ref}') has no implementation on chain ('${chain.id}').`)

    return token
  }

  /** @private */
  async _resolveToken (ref, chain) {
    if (ref === '') throw new ValueError('A token is required: an address, a Zerion fungible id, or \'native\'.')

    if (NATIVE_TOKEN_SENTINELS.has(ref.toLowerCase())) return await this._getNativeToken(chain)

    // An address resolves only as a deployment on the chain. Zerion fungible ids
    // can have the form of an address too, but they may name another token.
    if (EVM_ADDRESS_PATTERN.test(ref)) {
      const implementation = `${chain.id}:${ref.toLowerCase()}`

      return await this._lookupToken(ref, chain, `address:${implementation}`, () => this._client.getFungibleByImplementation(implementation))
    }

    return await this._resolveFungible(ref, chain)
  }

  /** @private */
  async _resolveFungible (fungibleId, chain) {
    return await this._lookupToken(fungibleId, chain, `id:${fungibleId}`, () => this._client.getFungible(fungibleId))
  }

  /** @private */
  async _buildQuoteRequest (options) {
    if (!this._account) {
      throw new ReadOnlyAccountRequiredError('Swidge quotes require the protocol to be initialized with a wallet account.')
    }

    if (options.toTokenAmount !== undefined) {
      throw new ValueError('The Zerion swap API supports exact-input operations only. Specify fromTokenAmount instead of toTokenAmount.')
    }

    const amount = toBaseUnitAmount(options.fromTokenAmount, 'fromTokenAmount')

    if (amount === 0n) {
      throw new ValueError("The 'fromTokenAmount' option must be positive.")
    }

    const minAmountOut = options.minAmountOut === undefined ? undefined : toBaseUnitAmount(options.minAmountOut, 'minAmountOut')

    if (options.slippage !== undefined && !(Number.isFinite(options.slippage) && options.slippage >= 0 && options.slippage < 1)) {
      throw new ValueError("The 'slippage' option must be a decimal between 0 and 1 (e.g. 0.01 for 1%).")
    }

    const inputChain = await this._getAccountChain()

    const outputChain = options.toChain === undefined ? inputChain : await this._normalizeChain(options.toChain)

    if (outputChain.id === 'solana' && !options.recipient) {
      throw new ValueError("The 'recipient' option is required when the destination chain is 'solana'.")
    }

    const from = await this._account.getAddress()

    // Zerion routes always refund the sending wallet. The type check stays, as the
    // first review asked for a ValueError on any refundAddress that is not the
    // sender (an open question against rule C005).
    if (options.refundAddress !== undefined && (typeof options.refundAddress !== 'string' || options.refundAddress.toLowerCase() !== from.toLowerCase())) {
      throw new ValueError('Zerion routes always refund the sending wallet; a distinct refundAddress is not supported.')
    }

    const input = await this._resolveToken(options.fromToken, inputChain)

    // Identical identifiers on both sides of a bridge mean "the same asset", so
    // the destination is resolved by the fungible id of the input: token
    // addresses differ across chains, fungible ids do not.
    const output = options.toToken === options.fromToken && outputChain.id !== inputChain.id
      ? await this._resolveFungible(input.fungibleId, outputChain)
      : await this._resolveToken(options.toToken, outputChain)

    return {
      request: {
        from,
        to: options.recipient ?? from,
        inputChainId: inputChain.id,
        inputFungibleId: input.fungibleId,
        amount: formatQuantity(amount, input.decimals),
        outputChainId: outputChain.id,
        outputFungibleId: output.fungibleId,
        slippagePercent: options.slippage !== undefined ? toPercent(options.slippage) : this._config.slippagePercent,
        currency: this._config.currency
      },
      context: { amount, minAmountOut, from, input, output, inputChain, outputChain }
    }
  }

  /** @private */
  _selectQuote (response) {
    const quotes = response.data ?? []

    if (quotes.length === 0) {
      throw new ZerionQuoteError('No routes available for the requested pair.')
    }

    const executable = quotes.find(quote => quote.attributes?.transaction_swap?.evm && !quote.attributes.error)

    if (executable) return executable

    const error = quotes[0].attributes?.error

    throw new ZerionQuoteError(
      error?.message ?? 'No executable quote available for the requested pair.',
      { reason: toSwidgeErrorReason(error?.code), code: error?.code, hint: error?.hint }
    )
  }

  /** @private */
  async _prepareQuote (quote, context, walletConfig) {
    const { attributes } = quote

    if (quote.relationships?.input_chain?.data?.id !== context.inputChain.id ||
        quote.relationships?.output_chain?.data?.id !== context.outputChain.id) {
      throw invalidResponse('The executable quote returned mismatched source or destination chain metadata.')
    }

    const inputAmount = parseQuantity(attributes.input_amount?.quantity, context.input.decimals, 'input amount')

    if (inputAmount !== context.amount) {
      throw invalidResponse(`The quote spends ${inputAmount} base units of the input token instead of the requested ${context.amount}.`)
    }

    const swapTx = this._toTransaction(attributes.transaction_swap.evm, context, 'swap')

    const approveTx = attributes.transaction_approve?.evm
      ? this._toApproval(attributes.transaction_approve.evm, swapTx, context)
      : undefined

    const nativeToken = await this._getNativeToken(context.inputChain)

    const fees = await this._mapFees(attributes, context, nativeToken)

    if (context.inputChain.id === context.outputChain.id) this._assertSwapValue(swapTx, fees, context, nativeToken)

    const networkFeeToken = attributes.network_fee?.fungible
      ? await this._resolveFeeToken(attributes.network_fee.fungible, context)
      : nativeToken

    const apiQuantity = attributes.network_fee?.amount?.quantity

    const erc4337 = isErc4337Account(this._account)

    let amount

    // The part of `amount` that the estimate of Zerion covers.
    let swapFeeEstimate

    if (!erc4337 && approveTx) {
      // The swap cannot be simulated before the approval is on chain, so the
      // wallet quotes the approval and the estimate of Zerion covers the swap.
      if (apiQuantity === undefined) {
        throw invalidResponse('The executable quote has no network fee estimate for the swap that follows the approval.')
      }

      swapFeeEstimate = parseQuantity(apiQuantity, networkFeeToken.decimals, 'network fee')
      amount = await this._quoteWithWallet(approveTx, undefined) + swapFeeEstimate
    } else {
      amount = erc4337
        ? await this._quoteWithWallet(approveTx ? [approveTx, swapTx] : [swapTx], walletConfig)
        : await this._quoteWithWallet(swapTx, undefined)
    }

    const paymasterToken = erc4337 ? await this._resolvePaymasterToken(walletConfig, context.inputChain) : undefined

    // With a token paymaster the wallet quotes the fee in the paymaster token,
    // so the estimate of Zerion in the native coin does not describe it.
    const networkFee = paymasterToken
      ? { amount, token: paymasterToken, paidInPaymasterToken: true }
      : { amount, token: networkFeeToken, apiQuantity }

    return {
      mapped: this._mapQuote(attributes, context, networkFee, fees),
      swapTx,
      approveTx,
      networkFee,
      swapFeeEstimate
    }
  }

  /** @private */
  async _resolvePaymasterToken (walletConfig, chain) {
    const account = /** @type {WalletAccountReadOnlyEvmErc4337} */ (this._account)
    const config = { ...account.config, ...walletConfig }

    // The rule of the erc-4337 account: a token paymaster takes the fee unless
    // the operation is sponsored or pays with native coins.
    if (config.isSponsored || config.useNativeCoins) return undefined

    const { address } = config.paymasterToken

    try {
      return await this._resolveToken(address, chain)
    } catch (err) {
      if (!(err instanceof InvalidTokenError)) throw err
    }

    // Zerion does not know the token on this chain: the fee keeps the address as its label.
    return { fungibleId: address.toLowerCase(), symbol: '', decimals: undefined, address, chain: chain.id }
  }

  /** @private */
  async _getUsdPrice (token, chain) {
    let response

    // Read on each call, not from the cache: the price must be current.
    try {
      response = await this._client.getFungibleByImplementation(`${chain.id}:${token.address.toLowerCase()}`)
    } catch (err) {
      if (!(err instanceof ZerionApiError && err.status === 404)) throw err
    }

    return response?.data?.attributes?.market_data?.price
  }

  /** @private */
  async _quoteWithWallet (transactions, walletConfig) {
    try {
      const { fee } = await /** @type {WalletAccountReadOnlyEvm | WalletAccountReadOnlyEvmErc4337} */ (this._account).quoteSendTransaction(transactions, walletConfig)

      return fee
    } catch (err) {
      const message = 'The wallet could not quote the transaction'

      throw toOperationFailure(err, message) ?? toProviderFailure(err, message) ?? err
    }
  }

  /** @private */
  _toTransaction (evm, context, label) {
    if (!EVM_ADDRESS_PATTERN.test(evm.to ?? '')) {
      throw invalidResponse(`The executable quote contains an invalid ${label} transaction target.`)
    }

    if (typeof evm.from !== 'string' || evm.from.toLowerCase() !== context.from.toLowerCase()) {
      throw invalidResponse(`The executable quote contains a ${label} transaction for a different sender.`)
    }

    const chainId = parseChainId(evm.chain_id)

    if (chainId === undefined || chainId !== parseChainId(context.inputChain.externalId)) {
      throw invalidResponse(`The executable quote contains a ${label} transaction for a different chain.`)
    }

    if (!EVM_DATA_PATTERN.test(evm.data ?? '')) {
      throw invalidResponse(`The executable quote contains invalid ${label} transaction data.`)
    }

    if (!EVM_QUANTITY_PATTERN.test(evm.value ?? '')) {
      throw invalidResponse(`The executable quote contains an invalid ${label} transaction value.`)
    }

    /** @type {EvmTransaction} */
    const transaction = { to: evm.to, value: BigInt(evm.value), data: evm.data }

    return transaction
  }

  /** @private */
  _toApproval (evm, swapTx, context) {
    const approval = this._toTransaction(evm, context, 'approval')

    if (context.input.address === null || approval.to.toLowerCase() !== context.input.address.toLowerCase()) {
      throw invalidResponse('The approval transaction does not target the expected input token.')
    }

    if (approval.value !== 0n) {
      throw invalidResponse('The approval transaction must not transfer native value.')
    }

    if (approval.data.length !== ERC20_APPROVE_DATA_LENGTH || approval.data.slice(2, 10).toLowerCase() !== ERC20_APPROVE_SELECTOR) {
      throw invalidResponse('The approval transaction does not contain a valid ERC-20 approve call.')
    }

    const spender = `0x${approval.data.slice(34, 74)}`

    if (spender.toLowerCase() !== swapTx.to.toLowerCase()) {
      throw invalidResponse('The approval transaction authorizes an unexpected spender.')
    }

    if (BigInt(`0x${approval.data.slice(74)}`) < context.amount) {
      throw invalidResponse('The approval transaction amount is below the quoted input amount.')
    }

    // Approve exactly the input amount, never more, whatever the quote asks for.
    /** @type {EvmTransaction} */
    const transaction = { to: approval.to, value: 0n, data: encodeApprove(spender, context.amount) }

    return transaction
  }

  /** @private */
  _assertSwapValue (swapTx, fees, context, nativeToken) {
    const nativeFees = fees
      .filter(fee => fee.chain === context.inputChain.id && fee.token === nativeToken.fungibleId)
      .reduce((sum, fee) => sum + fee.amount, 0n)

    const limit = (context.input.address === null ? context.amount : 0n) + nativeFees

    if (swapTx.value > limit) {
      throw invalidResponse(`The swap transaction sends ${swapTx.value} wei, more than the ${limit} wei that the quote accounts for.`)
    }
  }

  /** @private */
  _mapQuote (attributes, context, networkFee, fees) {
    const toTokenAmount = parseQuantity(attributes.output_amount?.quantity, context.output.decimals, 'output amount')
    const toTokenAmountMin = parseQuantity(attributes.minimum_output_amount?.quantity, context.output.decimals, 'minimum output amount')

    if (toTokenAmount === 0n || toTokenAmountMin > toTokenAmount) {
      throw invalidResponse('The executable quote contains inconsistent output amounts.')
    }

    /** @type {SwidgeFee} */
    const network = {
      type: 'network',
      amount: networkFee.amount,
      token: networkFee.token.fungibleId,
      chain: context.inputChain.id,
      included: false,
      description: 'Network (gas) fee'
    }

    return {
      fromTokenAmount: context.amount,
      toTokenAmount,
      toTokenAmountMin,
      fees: [network, ...fees],
      ...(attributes.estimated_time_seconds !== undefined ? { estimatedDuration: attributes.estimated_time_seconds } : {})
    }
  }

  /** @private */
  async _mapFees (attributes, context, nativeToken) {
    /** @type {SwidgeFee[]} */
    const fees = []

    const blocks = [
      [attributes.protocol_fee, `Zerion protocol fee (${attributes.protocol_fee?.percentage ?? 0}%)`, 'protocol fee'],
      [attributes.bridge_fee, 'Bridge provider fee', 'bridge fee']
    ]

    for (const [block, description, label] of blocks) {
      const quantity = block?.amount?.quantity

      if (quantity === undefined || (!block.fungible && isZeroQuantity(quantity))) continue

      let token

      if (block.fungible) {
        token = await this._resolveFeeToken(block.fungible, context)
      } else if (block === attributes.protocol_fee) {
        // The Zerion API omits the token of a protocol fee that it takes in the native coin.
        token = nativeToken
      } else {
        throw invalidResponse(`The ${label} of the quote has no token.`)
      }

      fees.push({
        type: 'protocol',
        amount: parseQuantity(quantity, token.decimals, label),
        token: token.fungibleId,
        chain: token.chain,
        included: block.included_in_rate ?? false,
        description
      })
    }

    return fees
  }

  /** @private */
  async _resolveFeeToken (fungible, context) {
    if (fungible.id === context.input.fungibleId) return context.input

    if (fungible.id === context.output.fungibleId) return context.output

    let token

    for (const chain of new Set([context.inputChain, context.outputChain])) {
      try {
        token = await this._resolveFungible(fungible.id, chain)

        break
      } catch (err) {
        if (!(err instanceof InvalidTokenError)) throw err
      }
    }

    if (!token) throw invalidResponse(`The reported fee token ('${fungible.id}') has no implementation on the quoted route.`)

    return token
  }

  /** @private */
  _inputUsd (attributes) {
    const inputUsd = attributes.input_amount?.usd_value

    if (!(Number.isFinite(inputUsd) && inputUsd > 0)) {
      throw new MaximumFeeExceededError('The configured fee cap cannot be verified because the quote has no valid input USD value.')
    }

    return inputUsd
  }

  /** @private */
  _enforceProtocolFeeCap (attributes, cap) {
    if (cap === undefined) return

    const inputUsd = this._inputUsd(attributes)

    let feesUsd = 0

    for (const [name, block] of [['protocol', attributes.protocol_fee], ['bridge', attributes.bridge_fee]]) {
      if (!block) continue

      const usd = block.amount?.usd_value

      if (usd === undefined && isZeroQuantity(block.amount?.quantity)) continue

      if (!(Number.isFinite(usd) && usd >= 0)) {
        throw new MaximumFeeExceededError(`maxProtocolFeeBps cannot be verified because the ${name} fee has no valid USD value.`)
      }

      feesUsd += usd
    }

    const bps = (feesUsd / inputUsd) * BASIS_POINTS

    if (bps > feeCapToNumber(cap)) {
      throw new MaximumFeeExceededError(`The protocol and bridge fees (${bps.toFixed(1)} bps) exceed maxProtocolFeeBps (${cap}).`)
    }
  }

  /**
   * Prices the network fee for `maxNetworkFeeBps`. Returns a check of a network fee amount (in the unit of
   * `networkFee`) against the cap, and the largest amount that the cap allows, which is undefined when the fee has
   * no price or the cap allows any amount.
   *
   * @private
   */
  async _networkFeeCap (attributes, cap, networkFee, chain) {
    const inputUsd = this._inputUsd(attributes)

    /** @type {(amount: bigint) => number} */
    let toUsd = () => 0

    if (networkFee.paidInPaymasterToken) {
      const { amount, token } = networkFee

      if (amount > 0n) {
        const usdPrice = token.decimals === undefined ? undefined : await this._getUsdPrice(token, chain)

        if (!(Number.isFinite(usdPrice) && usdPrice > 0)) {
          throw new MaximumFeeExceededError(`maxNetworkFeeBps cannot be verified because the paymaster token ('${token.address}') has no known decimals or USD price.`)
        }

        toUsd = (value) => Number(formatQuantity(value, token.decimals)) * usdPrice
      }
    } else {
      const reportedUsd = attributes.network_fee?.amount?.usd_value

      if (!(Number.isFinite(reportedUsd) && reportedUsd >= 0) || networkFee.apiQuantity === undefined) {
        throw new MaximumFeeExceededError('maxNetworkFeeBps cannot be verified because the quote has no valid network-fee USD value.')
      }

      const apiAmount = parseQuantity(networkFee.apiQuantity, networkFee.token.decimals, 'network fee')

      if (apiAmount === 0n) {
        if (networkFee.amount > 0n) {
          throw new MaximumFeeExceededError('maxNetworkFeeBps cannot be verified from a zero provider network-fee estimate.')
        }
      } else {
        // Amounts of the wallet, priced at the rate of the estimate of Zerion.
        toUsd = (value) => reportedUsd * Number(value) / Number(apiAmount)
      }
    }

    const capBps = feeCapToNumber(cap)

    const assert = (/** @type {bigint} */ amount) => {
      const bps = (toUsd(amount) / inputUsd) * BASIS_POINTS

      if (bps > capBps) {
        throw new MaximumFeeExceededError(`The network fee (${bps.toFixed(1)} bps) exceeds maxNetworkFeeBps (${cap}).`)
      }
    }

    const allowed = capBps / ((toUsd(1n) / inputUsd) * BASIS_POINTS)

    // Never below the quoted fee that passed the check, whatever the rounding.
    const limit = Number.isFinite(allowed)
      ? [BigInt(Math.floor(allowed)), networkFee.amount].reduce((a, b) => a > b ? a : b)
      : undefined

    return { assert, limit }
  }

  /**
   * Fixes the gas limit and the fee rate of a transaction of a standard account at the current values of the network,
   * which the account would read itself when it sends, and returns the fee that the account then signs.
   *
   * @private
   * @param {EvmTransaction} tx - The transaction.
   * @returns {Promise<{ tx: EvmTransaction, fee: bigint }>} The transaction with its gas fields, and its maximum fee.
   */
  async _withCurrentGas (tx) {
    const provider = /** @type {*} */ (this._provider)
    const from = await /** @type {WalletAccountEvm} */ (this._account).getAddress()

    const [gasLimit, feeData] = await Promise.all([provider.estimateGas({ from, ...tx }), provider.getFeeData()])

    const rate = feeData.maxFeePerGas != null
      ? { maxFeePerGas: feeData.maxFeePerGas, maxPriorityFeePerGas: feeData.maxPriorityFeePerGas }
      : { gasPrice: feeData.gasPrice }

    return {
      tx: { ...tx, gasLimit, ...rate },
      fee: gasLimit * (rate.maxFeePerGas ?? rate.gasPrice)
    }
  }
}
