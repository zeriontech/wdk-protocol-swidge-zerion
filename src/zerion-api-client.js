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
import { ValueError } from '@tetherto/wdk-wallet/protocols'

import { ZerionApiError, ZerionErrorReason } from './errors.js'

const DEFAULT_BASE_URL = 'https://api.zerion.io'
const DEFAULT_TIMEOUT_MS = 30_000
const DEFAULT_MAX_RETRIES = 2
const DEFAULT_RETRY_DELAY_MS = 400
const MAX_RETRY_DELAY_MS = 10_000

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504])

/**
 * The configuration of a Zerion API client.
 *
 * @typedef {Object} ZerionApiClientConfig
 * @property {string} apiKey - The Zerion API key, sent as HTTP Basic auth.
 * @property {string} [baseUrl] - The base url of the Zerion API (default: 'https://api.zerion.io').
 * @property {typeof fetch} [fetch] - The fetch implementation to send the requests with (default: the global fetch).
 * @property {number} [timeoutMs] - The time after which a request is aborted, in milliseconds (default: 30,000).
 * @property {number} [maxRetries] - The number of times a request is sent again after a network failure, a timeout,
 *   or a 408, 429, 500, 502, 503 or 504 response (default: 2).
 * @property {number} [retryDelayMs] - The delay before the first retry, in milliseconds; it doubles with every
 *   retry, and a `Retry-After` header replaces it (default: 400).
 */

/**
 * An amount in a response of the Zerion API.
 *
 * @typedef {Object} ZerionApiAmount
 * @property {string} [quantity] - The amount as a decimal string in units of the token, such as `'0.001'`.
 * @property {number} [value] - The fiat value of the amount in the requested currency, when the API knows a price.
 * @property {number} [usd_value] - The fiat value of the amount in USD, when the API knows a price.
 * @property {string} [currency] - The currency code of `value`, in upper case.
 */

/**
 * A reference to another resource of the Zerion API.
 *
 * @typedef {Object} ZerionApiResourceReference
 * @property {string} type - The type of the resource, such as `'fungibles'` or `'chains'`.
 * @property {string} id - The Zerion id of the resource.
 */

/**
 * A fee of a quote of the Zerion API.
 *
 * @typedef {Object} ZerionApiFee
 * @property {ZerionApiAmount} amount - The amount of the fee.
 * @property {ZerionApiResourceReference} [fungible] - The token that the fee is taken in, when the API identifies it.
 * @property {boolean} [included_in_rate] - Whether the fee is already deducted from the output amount.
 * @property {number} [percentage] - The effective fee in percent of the input, for the Zerion protocol fee.
 * @property {number} [base_percentage] - The default fee in percent of the input, for the Zerion protocol fee.
 * @property {boolean} [free] - Whether the fee is sponsored, for the network fee.
 */

/**
 * An EVM transaction of a quote of the Zerion API. Numbers are hex strings.
 *
 * @typedef {Object} ZerionApiEvmTransaction
 * @property {string} type - The EIP-2718 transaction type, such as `'0x2'`.
 * @property {string} from - The address that must sign and send the transaction.
 * @property {string} to - The address that the transaction calls.
 * @property {string} nonce - The nonce of the sender when the quote was built.
 * @property {string} chain_id - The EIP-155 id of the chain that the transaction must be sent on.
 * @property {string} gas - The gas limit that the API estimated.
 * @property {string} value - The native value that the transaction sends, in wei.
 * @property {string} data - The calldata of the transaction.
 */

/**
 * A transaction of a quote of the Zerion API, for the virtual machine of its chain.
 *
 * @typedef {Object} ZerionApiTransaction
 * @property {ZerionApiEvmTransaction} [evm] - The transaction, when it must be sent on an EVM chain.
 */

/**
 * The reason that a quote of the Zerion API cannot be executed.
 *
 * @typedef {Object} ZerionApiQuoteError
 * @property {string} code - The machine-readable error code, such as `'not_enough_input_asset_balance'`.
 * @property {string} [message] - The error message, when the route provider sent one.
 * @property {string} hint - The action that the API suggests to the user, such as `'topup'`.
 */

/**
 * The attributes of a quote of the Zerion API.
 *
 * @typedef {Object} ZerionApiQuoteAttributes
 * @property {ZerionApiAmount} input_amount - The amount of the input token that the quote sends.
 * @property {ZerionApiAmount} output_amount - The estimated amount of the output token, before slippage.
 * @property {ZerionApiAmount} minimum_output_amount - The minimum amount of the output token, after slippage.
 * @property {number} [slippage_percent] - The slippage that the route applies, in percent.
 * @property {ZerionApiFee} [protocol_fee] - The Zerion protocol fee, when the route has one.
 * @property {ZerionApiFee} [bridge_fee] - The fee of the bridge provider, when the route has one.
 * @property {ZerionApiFee} [network_fee] - The estimate of the network fee, when the route provider sent one.
 * @property {ZerionApiTransaction} [transaction_approve] - The ERC-20 approval that must be sent before the swap,
 *   when the allowance of the sender is too low.
 * @property {ZerionApiTransaction} [transaction_swap] - The swap or bridge transaction, when the quote is executable.
 * @property {ZerionApiQuoteError} [error] - The reason that the quote cannot be executed, when it cannot.
 * @property {number} [estimated_time_seconds] - The estimated time until the output arrives, in seconds.
 */

/**
 * A chain reference in the relationships of a quote of the Zerion API.
 *
 * @typedef {Object} ZerionApiChainRelationship
 * @property {ZerionApiResourceReference} data - The chain.
 */

/**
 * The chains of a quote of the Zerion API.
 *
 * @typedef {Object} ZerionApiQuoteRelationships
 * @property {ZerionApiChainRelationship} input_chain - The chain that the input token is sent on.
 * @property {ZerionApiChainRelationship} output_chain - The chain that the output token is received on.
 */

/**
 * A swap or bridge quote of the Zerion API.
 *
 * @typedef {Object} ZerionApiQuote
 * @property {string} type - The type of the resource, `'swap_quotes'`.
 * @property {string} id - The id of the quote.
 * @property {ZerionApiQuoteAttributes} attributes - The amounts, fees and transactions of the quote.
 * @property {ZerionApiQuoteRelationships} relationships - The chains of the quote.
 */

/**
 * The response of the Zerion API to a quote request.
 *
 * @typedef {Object} ZerionApiQuotesResponse
 * @property {ZerionApiQuote[]} data - The quotes, best first.
 */

/**
 * The attributes of a chain of the Zerion API.
 *
 * @typedef {Object} ZerionApiChainAttributes
 * @property {string} name - The display name of the chain.
 * @property {string} [external_id] - The EIP-155 chain id in hex (such as `'0x1'`), for EVM chains.
 * @property {Record<string, boolean>} flags - The capabilities of the chain, such as `supports_trading`.
 */

/**
 * A chain of the Zerion API.
 *
 * @typedef {Object} ZerionApiChain
 * @property {string} type - The type of the resource, `'chains'`.
 * @property {string} id - The Zerion chain id, such as `'ethereum'`.
 * @property {ZerionApiChainAttributes} attributes - The name, id and capabilities of the chain.
 */

/**
 * The response of the Zerion API to a request for its chains.
 *
 * @typedef {Object} ZerionApiChainsResponse
 * @property {ZerionApiChain[]} data - The chains.
 */

/**
 * A deployment of a token on one chain, in the Zerion API.
 *
 * @typedef {Object} ZerionApiImplementation
 * @property {string} chain_id - The Zerion id of the chain.
 * @property {string | null} address - The address of the token contract, or null for the native coin of the chain.
 * @property {number} decimals - The number of decimals of the token on the chain.
 */

/**
 * The market data of a token in the Zerion API.
 *
 * @typedef {Object} ZerionApiMarketData
 * @property {number | null} [price] - The price of the token in the requested currency, or null when the API knows
 *   none.
 */

/**
 * The attributes of a token of the Zerion API.
 *
 * @typedef {Object} ZerionApiFungibleAttributes
 * @property {string} [name] - The name of the token.
 * @property {string} [symbol] - The symbol of the token.
 * @property {ZerionApiImplementation[]} implementations - The deployments of the token, one per chain.
 * @property {ZerionApiMarketData} [market_data] - The market data of the token.
 */

/**
 * A token (fungible asset) of the Zerion API.
 *
 * @typedef {Object} ZerionApiFungible
 * @property {string} type - The type of the resource, `'fungibles'`.
 * @property {string} id - The Zerion fungible id, which is the same on every chain.
 * @property {ZerionApiFungibleAttributes} attributes - The symbol, deployments and market data of the token.
 */

/**
 * The response of the Zerion API to a request for one token.
 *
 * @typedef {Object} ZerionApiFungibleResponse
 * @property {ZerionApiFungible} data - The token.
 */

/**
 * The response of the Zerion API to a request for a list of tokens.
 *
 * @typedef {Object} ZerionApiFungiblesResponse
 * @property {ZerionApiFungible[]} data - The tokens.
 */

function sleep (ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function encodeBasicAuth (apiKey) {
  const token = `${apiKey}:`

  if (typeof globalThis.btoa === 'function') return globalThis.btoa(token)

  return Buffer.from(token, 'utf8').toString('base64')
}

function makeQuery (query) {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }

  const encoded = params.toString()

  return encoded ? `?${encoded}` : ''
}

function retryDelayMs (attempt, baseDelayMs, response) {
  const retryAfter = response?.headers.get('retry-after')

  if (retryAfter) {
    const seconds = Number(retryAfter)

    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS)

    const retryAt = Date.parse(retryAfter)

    if (Number.isFinite(retryAt)) return Math.min(Math.max(retryAt - Date.now(), 0), MAX_RETRY_DELAY_MS)
  }

  return Math.min(baseDelayMs * (2 ** attempt), MAX_RETRY_DELAY_MS)
}

// The fetch of Node rejects with a TypeError when the request fails on the
// network, the fetch of Bare with its FetchError and the code NETWORK_ERROR.
// Matched by name: a fetch can come from another realm.
function isNetworkFailure (err) {
  return err?.name === 'TypeError' || (err?.name === 'FetchError' && err.code === 'NETWORK_ERROR')
}

// The body of a response is not JSON: a SyntaxError on Node, a FetchError with
// the code INVALID_JSON on Bare.
function isJsonFailure (err) {
  return err?.name === 'SyntaxError' || (err?.name === 'FetchError' && err.code === 'INVALID_JSON')
}

async function parseErrorBody (response) {
  let body

  try {
    body = await response.json()
  } catch (err) {
    if (!isJsonFailure(err)) throw err

    return { title: 'api_error', detail: `HTTP ${response.status}`, body: undefined }
  }

  const error = Array.isArray(body?.errors) ? body.errors[0] : undefined

  return {
    title: typeof error?.title === 'string' ? error.title : 'api_error',
    detail: typeof error?.detail === 'string' ? error.detail : `HTTP ${response.status}`,
    body
  }
}

function assertDuration (value, name, allowZero) {
  if (value !== undefined && !(Number.isFinite(value) && (value > 0 || (allowZero && value === 0)))) {
    throw new ValueError(`The '${name}' option must be a finite number of milliseconds${allowZero ? ', 0 or more' : ' above 0'}.`)
  }
}

/**
 * A minimal HTTP client for the REST API of Zerion.
 *
 * @see https://developers.zerion.io
 */
export class ZerionApiClient {
  /**
   * Creates a new Zerion API client.
   *
   * @param {ZerionApiClientConfig} config - The client configuration.
   * @throws {ValueError} If the API key is empty.
   * @throws {ValueError} If `timeoutMs` is not a finite number above 0.
   * @throws {ValueError} If `maxRetries` is not a non-negative integer.
   * @throws {ValueError} If `retryDelayMs` is not a finite, non-negative number.
   */
  constructor (config) {
    if (!config.apiKey) {
      throw new ValueError("A Zerion API key is required (config.apiKey). Get one at 'https://dashboard.zerion.io'.")
    }

    assertDuration(config.timeoutMs, 'timeoutMs', false)

    if (config.maxRetries !== undefined && !(Number.isSafeInteger(config.maxRetries) && config.maxRetries >= 0)) {
      throw new ValueError("The 'maxRetries' option must be a non-negative integer.")
    }

    assertDuration(config.retryDelayMs, 'retryDelayMs', true)

    /** @private */
    this._authorization = `Basic ${encodeBasicAuth(config.apiKey)}`

    /** @private */
    this._baseUrl = (config.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')

    /** @private */
    this._fetch = config.fetch ?? globalThis.fetch

    /** @private */
    this._timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS

    /** @private */
    this._maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES

    /** @private */
    this._retryDelayMs = config.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS
  }

  /**
   * Returns the swap and bridge quotes of the Zerion API for a pair of tokens, best first.
   *
   * @see https://developers.zerion.io/api-reference/swap/get-swap-and-bridge-quotes
   * @param {Object} params - The quote request.
   * @param {string} params.from - The address of the wallet that sends the input token.
   * @param {string} params.to - The address that receives the output token.
   * @param {string} params.inputChainId - The Zerion id of the chain of the input token.
   * @param {string} params.inputFungibleId - The Zerion fungible id of the input token.
   * @param {string} params.amount - The input amount as a decimal string in units of the token, such as `'0.001'`.
   * @param {string} [params.outputChainId] - The Zerion id of the chain of the output token (default: the input
   *   chain).
   * @param {string} params.outputFungibleId - The Zerion fungible id of the output token.
   * @param {number | string} [params.slippagePercent] - The maximum slippage in percent (default: a slippage that the
   *   API picks for the pair).
   * @param {string} [params.currency] - The currency of the fiat values in the response (default: 'usd').
   * @param {boolean} [params.gasSponsored] - True if something other than the native coin of the wallet pays the gas,
   *   such as a paymaster: the API then does not require native coin for gas (default: false).
   * @returns {Promise<ZerionApiQuotesResponse>} The quotes.
   * @throws {ZerionApiError} If the Zerion API cannot be reached, rejects the request, or returns a body that is not
   *   JSON.
   */
  async getSwapQuotes (params) {
    return await this._requestJson('/v1/swap/quotes/', {
      from: params.from,
      to: params.to,
      'input[chain_id]': params.inputChainId,
      'input[fungible_id]': params.inputFungibleId,
      'input[amount]': params.amount,
      'output[chain_id]': params.outputChainId,
      'output[fungible_id]': params.outputFungibleId,
      slippage_percent: params.slippagePercent,
      currency: params.currency,
      gas_sponsored: params.gasSponsored ? 'true' : undefined
    })
  }

  /**
   * Returns every chain that Zerion supports.
   *
   * @see https://developers.zerion.io/api-reference/chains/get-list-of-all-chains
   * @returns {Promise<ZerionApiChainsResponse>} The chains.
   * @throws {ZerionApiError} If the Zerion API cannot be reached, rejects the request, or returns a body that is not
   *   JSON.
   */
  async getChains () {
    return await this._requestJson('/v1/chains/', {})
  }

  /**
   * Returns the tokens that can be bridged between two chains. The Zerion API returns the whole list in one response.
   *
   * @see https://developers.zerion.io/api-reference/swap/list-fungibles-available-for-bridging
   * @param {Object} params - The request.
   * @param {string} [params.inputChainId] - The Zerion id of the source chain (default: 'ethereum').
   * @param {string} [params.outputChainId] - The Zerion id of the destination chain (default: 'ethereum').
   * @param {'input' | 'output' | 'both'} [params.direction] - Whether to list the tokens that can be sent from the
   *   source chain (`'input'`), received on the destination chain (`'output'`), or both (default: 'both').
   * @returns {Promise<ZerionApiFungiblesResponse>} The tokens.
   * @throws {ZerionApiError} If the Zerion API cannot be reached, rejects the request, or returns a body that is not
   *   JSON.
   */
  async getSwapFungibles (params) {
    return await this._requestJson('/v1/swap/fungibles/', {
      'input[chain_id]': params.inputChainId,
      'output[chain_id]': params.outputChainId,
      direction: params.direction
    })
  }

  /**
   * Returns one page of tokens, sorted by market cap (largest first) unless another order is given.
   *
   * @see https://developers.zerion.io/api-reference/fungibles/get-list-of-fungible-assets
   * @param {Object} params - The request.
   * @param {string} [params.implementationChainId] - The Zerion id of a chain: only tokens deployed on it are returned.
   * @param {string} [params.sort] - The sort order (default: '-market_data.market_cap').
   * @param {number} [params.pageSize] - The number of tokens to return, up to 100 (default: 100).
   * @returns {Promise<ZerionApiFungiblesResponse>} The first page of tokens.
   * @throws {ZerionApiError} If the Zerion API cannot be reached, rejects the request, or returns a body that is not
   *   JSON.
   */
  async listFungibles (params) {
    return await this._requestJson('/v1/fungibles/', {
      'filter[implementation_chain_id]': params.implementationChainId,
      sort: params.sort ?? '-market_data.market_cap',
      'page[size]': params.pageSize
    })
  }

  /**
   * Returns a token by its Zerion fungible id.
   *
   * @see https://developers.zerion.io/api-reference/fungibles/get-fungible-asset-by-id
   * @param {string} fungibleId - The Zerion fungible id, such as `'eth'`.
   * @returns {Promise<ZerionApiFungibleResponse>} The token.
   * @throws {ZerionApiError} If the Zerion API cannot be reached, rejects the request (with status 404 when it does
   *   not know the id), or returns a body that is not JSON.
   */
  async getFungible (fungibleId) {
    return await this._requestJson(`/v1/fungibles/${encodeURIComponent(fungibleId)}`, {})
  }

  /**
   * Returns a token by one of its deployments.
   *
   * @see https://developers.zerion.io/api-reference/fungibles/get-fungible-asset-by-implementation
   * @param {string} implementation - The deployment as `chain:address`, or a Zerion chain id alone for the native coin
   *   of that chain.
   * @returns {Promise<ZerionApiFungibleResponse>} The token.
   * @throws {ZerionApiError} If the Zerion API cannot be reached, rejects the request (with status 404 when it does
   *   not know the deployment), or returns a body that is not JSON.
   */
  async getFungibleByImplementation (implementation) {
    return await this._requestJson('/v1/fungibles/by-implementation', { implementation })
  }

  /** @private */
  async _requestJson (path, query) {
    const url = `${this._baseUrl}${path}${makeQuery(query)}`

    for (let attempt = 0; ; attempt++) {
      const retry = attempt < this._maxRetries
      const controller = new AbortController()

      let timer
      let timedOut = false

      const timeout = new Promise((resolve, reject) => {
        timer = setTimeout(() => {
          timedOut = true
          controller.abort()
          reject(new Error(`The request to '${path}' timed out after ${this._timeoutMs}ms.`))
        }, this._timeoutMs)
      })

      let response
      let failure

      try {
        response = await Promise.race([this._fetch(url, {
          method: 'GET',
          headers: { accept: 'application/json', authorization: this._authorization },
          signal: controller.signal
        }), timeout])

        if (response.ok) {
          try {
            return await Promise.race([response.json(), timeout])
          } catch (err) {
            if (timedOut || !isJsonFailure(err)) throw err

            throw new ZerionApiError('invalid_response', `The response to '${path}' is not JSON.`, response.status, {
              reason: ZerionErrorReason.INVALID_RESPONSE,
              url,
              cause: err
            })
          }
        }

        const { title, detail, body } = await Promise.race([parseErrorBody(response), timeout])

        failure = new ZerionApiError(title, detail, response.status, { url, body })

        if (!retry || !RETRYABLE_STATUS_CODES.has(response.status)) throw failure
      } catch (err) {
        if (err === failure || err instanceof ZerionApiError) throw err

        if (!timedOut && !isNetworkFailure(err)) throw err

        const reason = timedOut ? ProviderErrorReason.REQUEST_TIMEOUT : ProviderErrorReason.NETWORK_ERROR

        failure = new ZerionApiError(reason, `The request to '${path}' failed: ${err.message}`, 0, { reason, url, cause: err })

        if (!retry) throw failure
      } finally {
        clearTimeout(timer)
      }

      await sleep(retryDelayMs(attempt, this._retryDelayMs, failure.status === 0 ? undefined : response))
    }
  }
}
