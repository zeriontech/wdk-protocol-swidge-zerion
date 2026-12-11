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

import { ProviderErrorReason } from '@tetherto/wdk-wallet'
import { ProviderError, SwidgeError, SwidgeErrorReason } from '@tetherto/wdk-wallet/protocols'

/**
 * The reasons that this module sets on the errors it throws when `ProviderErrorReason` and `SwidgeErrorReason`
 * have no value for the case.
 *
 * Reasons of a `ProviderError` (and of its sub-class `ZerionApiError`):
 * - `NOT_FOUND`: the Zerion API answered 404.
 * - `RATE_LIMITED`: the Zerion API answered 429.
 * - `BAD_REQUEST`: the Zerion API answered with another 4xx status.
 * - `INVALID_RESPONSE`: the Zerion API, the node or the bundler returned data that the module cannot use.
 * - `RPC_ERROR`: the node, the bundler or the paymaster of the account answered a call with an error.
 * - `CHAIN_MISMATCH`: the provider of the account is on another network than the chain of the quote.
 * - `BROADCAST_OUTCOME_UNKNOWN`: a send failed in a way that does not prove that the transaction was not broadcast.
 * - `APPROVAL_TIMEOUT`: the approval of a standard account was not confirmed within `approvalTimeoutMs`.
 *
 * Reasons of a `SwidgeError` (and of its sub-class `ZerionQuoteError`):
 * - `NO_ROUTE_FOUND`: Zerion has no executable route for the request.
 * - `REVERTED`: the swap or bridge transaction reverts.
 * - `APPROVAL_REVERTED`: the approval of a standard account reverted.
 * - `APPROVAL_DROPPED`: the approval of a standard account was replaced by another transaction with its nonce.
 * - `INCOMPLETE_EXECUTION`: the swidge failed after it sent transactions, with an error that cannot carry them.
 *
 * @type {Readonly<{
 *   NOT_FOUND: 'NOT_FOUND',
 *   RATE_LIMITED: 'RATE_LIMITED',
 *   BAD_REQUEST: 'BAD_REQUEST',
 *   INVALID_RESPONSE: 'INVALID_RESPONSE',
 *   RPC_ERROR: 'RPC_ERROR',
 *   CHAIN_MISMATCH: 'CHAIN_MISMATCH',
 *   BROADCAST_OUTCOME_UNKNOWN: 'BROADCAST_OUTCOME_UNKNOWN',
 *   APPROVAL_TIMEOUT: 'APPROVAL_TIMEOUT',
 *   NO_ROUTE_FOUND: 'NO_ROUTE_FOUND',
 *   REVERTED: 'REVERTED',
 *   APPROVAL_REVERTED: 'APPROVAL_REVERTED',
 *   APPROVAL_DROPPED: 'APPROVAL_DROPPED',
 *   INCOMPLETE_EXECUTION: 'INCOMPLETE_EXECUTION'
 * }>}
 */
export const ZerionErrorReason = Object.freeze({
  NOT_FOUND: 'NOT_FOUND',
  RATE_LIMITED: 'RATE_LIMITED',
  BAD_REQUEST: 'BAD_REQUEST',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
  RPC_ERROR: 'RPC_ERROR',
  CHAIN_MISMATCH: 'CHAIN_MISMATCH',
  BROADCAST_OUTCOME_UNKNOWN: 'BROADCAST_OUTCOME_UNKNOWN',
  APPROVAL_TIMEOUT: 'APPROVAL_TIMEOUT',
  NO_ROUTE_FOUND: 'NO_ROUTE_FOUND',
  REVERTED: 'REVERTED',
  APPROVAL_REVERTED: 'APPROVAL_REVERTED',
  APPROVAL_DROPPED: 'APPROVAL_DROPPED',
  INCOMPLETE_EXECUTION: 'INCOMPLETE_EXECUTION'
})

/**
 * The swidge error reason for a request that Zerion has no executable route for. Equal to
 * `ZerionErrorReason.NO_ROUTE_FOUND`.
 *
 * @type {'NO_ROUTE_FOUND'}
 */
export const NO_ROUTE_FOUND = ZerionErrorReason.NO_ROUTE_FOUND

/**
 * The context of a failed Zerion API request.
 *
 * @typedef {Object} ZerionApiErrorDetails
 * @property {string} [reason] - The provider error reason (default: the reason that `toProviderErrorReason` maps
 *   the HTTP status to).
 * @property {string} [url] - The url of the request that failed.
 * @property {unknown} [body] - The parsed body of the error response, when the Zerion API sent one in JSON.
 * @property {unknown} [cause] - The error that made the request fail, when there is one.
 */

/**
 * The context of a quote that Zerion cannot execute.
 *
 * @typedef {Object} ZerionQuoteErrorDetails
 * @property {string} [reason] - The swidge error reason (default: `'NO_ROUTE_FOUND'`).
 * @property {string} [code] - The machine-readable error code that the Zerion API reported for the quote, such as
 *   `'not_enough_input_asset_balance'`.
 * @property {string} [hint] - The action that the Zerion API suggests to the user, such as `'topup'`.
 * @property {unknown} [cause] - The error that made the quote fail, when there is one.
 */

/**
 * Maps the HTTP status of a Zerion API response to a provider error reason: a `ProviderErrorReason` value where one
 * fits, else `'NOT_FOUND'` (404), `'RATE_LIMITED'` (429), `'BAD_REQUEST'` (any other 4xx) or `'INVALID_RESPONSE'`
 * (any other status).
 *
 * @param {number} status - The HTTP status, or 0 when no response was received.
 * @returns {string} The provider error reason.
 */
export function toProviderErrorReason (status) {
  if (status === 0) return ProviderErrorReason.NETWORK_ERROR
  if (status === 401) return ProviderErrorReason.UNAUTHORIZED
  if (status === 403) return ProviderErrorReason.FORBIDDEN
  if (status === 408) return ProviderErrorReason.REQUEST_TIMEOUT
  if (status >= 500) return ProviderErrorReason.INTERNAL_SERVER_ERROR
  if (status === 404) return ZerionErrorReason.NOT_FOUND
  if (status === 429) return ZerionErrorReason.RATE_LIMITED
  if (status >= 400) return ZerionErrorReason.BAD_REQUEST

  return ZerionErrorReason.INVALID_RESPONSE
}

/**
 * A failure of the Zerion API: the API cannot be reached, rejects a request, or returns data that the module cannot
 * use.
 */
export class ZerionApiError extends ProviderError {
  /**
   * Creates a new Zerion API error.
   *
   * @param {string} code - The machine-readable error code: the title of the API error, `'NETWORK_ERROR'`,
   *   `'REQUEST_TIMEOUT'` or `'invalid_response'`.
   * @param {string} message - The error message.
   * @param {number} status - The HTTP status of the response, or 0 when no response was received.
   * @param {ZerionApiErrorDetails} [details] - The context of the failed request.
   */
  constructor (code, message, status, details = {}) {
    super(message, { reason: details.reason ?? toProviderErrorReason(status), cause: details.cause })

    this.name = 'ZerionApiError'

    /**
     * The machine-readable error code: the title of the API error, `'NETWORK_ERROR'`, `'REQUEST_TIMEOUT'` or
     * `'invalid_response'`.
     *
     * @type {string}
     */
    this.code = code

    /**
     * The HTTP status of the response, or 0 when no response was received.
     *
     * @type {number}
     */
    this.status = status

    /**
     * The context of the failed request.
     *
     * @type {ZerionApiErrorDetails}
     */
    this.details = details
  }
}

/**
 * A quote that Zerion cannot execute: there is no executable route, or the best route does not meet the constraints
 * of the request.
 */
export class ZerionQuoteError extends SwidgeError {
  /**
   * Creates a new Zerion quote error.
   *
   * @param {string} message - The error message.
   * @param {ZerionQuoteErrorDetails} [details] - The swidge error reason and the context that Zerion reported.
   */
  constructor (message, details = {}) {
    super(message, { reason: details.reason ?? NO_ROUTE_FOUND, cause: details.cause })

    this.name = 'ZerionQuoteError'

    /**
     * The machine-readable error code that the Zerion API reported for the quote, when it reported one.
     *
     * @type {string | undefined}
     */
    this.code = details.code

    /**
     * The action that the Zerion API suggests to the user, when it suggested one.
     *
     * @type {string | undefined}
     */
    this.hint = details.hint
  }
}

/**
 * Maps the error code that the Zerion API reports for a quote to a swidge error reason:
 * `'not_enough_input_asset_balance'` to `INSUFFICIENT_TOKEN_BALANCE`, `'not_enough_base_asset_balance'` to
 * `INSUFFICIENT_BALANCE`, and any other code to `'NO_ROUTE_FOUND'`.
 *
 * @param {string | undefined} code - The error code that the Zerion API reported for the quote.
 * @returns {string} The swidge error reason.
 */
export function toSwidgeErrorReason (code) {
  switch (code) {
    case 'not_enough_input_asset_balance':
      return SwidgeErrorReason.INSUFFICIENT_TOKEN_BALANCE
    case 'not_enough_base_asset_balance':
      return SwidgeErrorReason.INSUFFICIENT_BALANCE
    default:
      return NO_ROUTE_FOUND
  }
}
