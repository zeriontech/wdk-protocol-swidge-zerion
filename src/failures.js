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

/**
 * Translation of the errors that wallet accounts, their providers and their bundlers throw.
 *
 * `@tetherto/wdk-wallet-evm` and `@tetherto/wdk-wallet-evm-erc-4337` let the errors of ethers and abstractionkit
 * through, so they are matched by their `code`. Wallet modules can ship their own copy of `@tetherto/wdk-wallet`, so
 * the typed errors they throw are matched by the names of their classes, never with `instanceof`.
 *
 * @internal
 * @module
 */

'use strict'

import { ProviderErrorReason } from '@tetherto/wdk-wallet'
import { ProviderError, SwidgeError, SwidgeErrorReason } from '@tetherto/wdk-wallet/protocols'

import { ZerionErrorReason } from './errors.js'

const MAX_CAUSE_DEPTH = 8

// The codes of ethers and abstractionkit errors that report a failure of the
// node, the bundler or the paymaster, and the provider error reason of each.
const PROVIDER_FAILURE_REASONS = new Map([
  // ethers, and abstractionkit for TIMEOUT and BAD_DATA
  ['TIMEOUT', ProviderErrorReason.REQUEST_TIMEOUT],
  ['NETWORK_ERROR', ProviderErrorReason.NETWORK_ERROR],
  ['SERVER_ERROR', ProviderErrorReason.INTERNAL_SERVER_ERROR],
  ['UNKNOWN_ERROR', ZerionErrorReason.RPC_ERROR],
  ['UNSUPPORTED_OPERATION', ZerionErrorReason.RPC_ERROR],
  ['BAD_DATA', ZerionErrorReason.INVALID_RESPONSE],
  // abstractionkit
  ['BUNDLER_ERROR', ZerionErrorReason.RPC_ERROR],
  ['PAYMASTER_ERROR', ZerionErrorReason.RPC_ERROR],
  ['NODE_ERROR', ZerionErrorReason.RPC_ERROR]
])

// A call that reverts: ethers CALL_EXCEPTION, or the EXECUTION_REVERTED answer
// of a bundler that abstractionkit wraps in its BUNDLER_ERROR.
const REVERT_CODES = new Set(['CALL_EXCEPTION', 'EXECUTION_REVERTED'])

// Codes that prove that the wallet, the node or the bundler refused the
// transaction, so it was not broadcast. Any other failure of a send leaves the
// outcome unknown: a timeout after eth_sendRawTransaction may have broadcast it,
// and a json-rpc error that ethers cannot classify proves nothing.
// NONCE_EXPIRED and REPLACEMENT_UNDERPRICED are not listed: with a failover
// provider, a retry on a second rpc gets them when the first rpc already
// broadcast the transaction.
const REJECTED_SEND_CODES = new Set([
  // ethers
  'CALL_EXCEPTION',
  'INSUFFICIENT_FUNDS',
  'UNSUPPORTED_OPERATION',
  // abstractionkit (bundler and paymaster validation)
  'EXECUTION_REVERTED',
  'EXPIRE_SHORTLY',
  'INSUFFICIENT_STAKE',
  'INVALID_FIELDS',
  'INVALID_PARAMS',
  'INVALID_REQUEST',
  'INVALID_SIGNATURE',
  'METHOD_NOT_FOUND',
  'OPCODE_VALIDATION',
  'PARSE_ERROR',
  'PAYMASTER_DEPOSIT_TOO_LOW',
  'PAYMASTER_ERROR',
  'REPUTATION',
  'SIMULATE_PAYMASTER_VALIDATION',
  'SIMULATE_VALIDATION',
  'UNSUPPORTED_SIGNATURE_AGGREGATOR'
])

// Typed wallet errors that a send throws before the broadcast: invalid input,
// a disposed account, no provider, or a fee above the wallet's own cap.
const REFUSING_WDK_ERRORS = new Set([
  'ValueError',
  'DisposalError',
  'ProviderRequiredError',
  'MaximumFeeExceededError',
  'AccountRequiredError'
])

// Answers that a node gives when it already has the transaction (or one with
// its nonce): the transaction may be live, so they never count as a refusal.
const ALREADY_SEEN_PATTERN = /already known|known transaction|already imported|nonce too low|nonce has already been used|replacement transaction underpriced/i

// The json-rpc methods that broadcast a transaction.
const BROADCAST_METHODS = new Set(['eth_sendRawTransaction', 'eth_sendTransaction'])

// The json-rpc methods that a wallet calls to prepare a transaction. A node's
// answer to one of them comes before the broadcast.
const PREPARATION_METHODS = new Set([
  'eth_chainId',
  'eth_estimateGas',
  'eth_feeHistory',
  'eth_gasPrice',
  'eth_getBlockByNumber',
  'eth_getTransactionCount',
  'eth_maxPriorityFeePerGas'
])

const WDK_ERROR = new Set(['WdkError'])

/**
 * Whether an error is an instance of a class with one of the given names, or of a sub-class of one.
 *
 * @internal
 * @param {unknown} err - The error.
 * @param {Set<string>} names - The class names.
 * @returns {boolean} True if a class in the prototype chain of the error has one of the names.
 */
export function hasErrorClass (err, names) {
  for (let proto = Object.getPrototypeOf(Object(err)); proto; proto = Object.getPrototypeOf(proto)) {
    if (names.has(proto.constructor?.name)) return true
  }

  return false
}

function isWdkError (err) {
  return hasErrorClass(err, WDK_ERROR)
}

function * errorChain (err) {
  for (let current = err, depth = 0; current && depth < MAX_CAUSE_DEPTH; current = current.cause, depth++) {
    yield current
  }
}

function isInsufficientFunds (err) {
  if (err.name === 'TransactionError' && err.reason === SwidgeErrorReason.INSUFFICIENT_BALANCE) return true

  if (isWdkError(err)) return false

  for (const current of errorChain(err)) {
    if (current.code === 'INSUFFICIENT_FUNDS') return true
  }

  return false
}

function isRevert (err) {
  if (isWdkError(err)) return false

  for (const current of errorChain(err)) {
    if (REVERT_CODES.has(current.code)) return true
  }

  return false
}

/**
 * Translates a failure of the node, the bundler or the paymaster of an account into a provider error. Typed wallet
 * errors are left alone: they are either declared by the caller, or cannot occur.
 *
 * @internal
 * @param {any} err - The error that the account, its provider or its bundler threw.
 * @param {string} message - What failed, as the start of the error message.
 * @returns {ProviderError | undefined} The provider error, or undefined if the error is no such failure.
 */
export function toProviderFailure (err, message) {
  if (isWdkError(err)) return undefined

  for (const current of errorChain(err)) {
    const reason = PROVIDER_FAILURE_REASONS.get(current.code)

    if (reason) return new ProviderError(`${message}: ${current.shortMessage ?? current.message}`, { reason, cause: err })
  }

  return undefined
}

/**
 * Translates a transaction that reverts, or that the account cannot pay the network fee of, into a swidge error.
 *
 * @internal
 * @param {any} err - The error that the account, its provider or its bundler threw.
 * @param {string} message - What failed, as the start of the error message.
 * @returns {SwidgeError | undefined} The swidge error, or undefined if the error is no such failure.
 */
export function toOperationFailure (err, message) {
  if (isInsufficientFunds(err)) {
    return new SwidgeError(`${message}: the account does not have enough funds to pay the network fee.`, {
      reason: SwidgeErrorReason.INSUFFICIENT_BALANCE,
      cause: err
    })
  }

  if (isRevert(err)) {
    return new SwidgeError(`${message}: the transaction reverts.`, { reason: ZerionErrorReason.REVERTED, cause: err })
  }

  return undefined
}

// The json-rpc method that an ethers error answers, when ethers names it.
function rpcMethodOf (err) {
  return err.info?.payload?.method ?? err.payload?.method ?? err.operation
}

// Whether an ethers error is a node's answer to the broadcast call itself.
// The INSUFFICIENT_FUNDS error of a broadcast names no method and carries no payload.
function isBroadcastAnswer (err) {
  if (BROADCAST_METHODS.has(rpcMethodOf(err))) return true

  return err.code === 'INSUFFICIENT_FUNDS' && err.info?.payload === undefined
}

/**
 * Whether a failed send was refused before any broadcast. With `mayRetry`, the provider of the account can send a
 * call again on another rpc: a refusal of the broadcast call then proves nothing, because an earlier attempt may have
 * broadcast the transaction.
 *
 * @internal
 * @param {any} err - The error that `sendTransaction` threw.
 * @param {boolean} mayRetry - Whether the provider of the account may send a call more than once.
 * @returns {boolean} True if the transaction was provably not broadcast.
 */
export function isRejectedSend (err, mayRetry) {
  if (isWdkError(err) && hasErrorClass(err, REFUSING_WDK_ERRORS)) return true

  for (const current of errorChain(err)) {
    if (ALREADY_SEEN_PATTERN.test(`${current.message} ${current.error?.message ?? ''}`)) return false
  }

  for (const current of errorChain(err)) {
    if (current.name === 'TransactionError' && current.reason === SwidgeErrorReason.INSUFFICIENT_BALANCE) return true

    if (PREPARATION_METHODS.has(rpcMethodOf(current))) return true

    if (REJECTED_SEND_CODES.has(current.code)) return !(mayRetry && isBroadcastAnswer(current))
  }

  return false
}
