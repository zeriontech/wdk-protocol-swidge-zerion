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
 * Conversions between the decimal strings of the Zerion API and amounts in base units.
 *
 * @internal
 * @module
 */

'use strict'

import { ZerionApiError, ZerionErrorReason } from './errors.js'

const DECIMAL_PATTERN = /^(\d*)(?:\.(\d*))?$/

const NUMBER_PATTERN = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/

/**
 * Creates the error for data of the Zerion API that the module cannot use.
 *
 * @internal
 * @param {string} message - The error message.
 * @param {unknown} [cause] - The error that the data caused, when there is one.
 * @returns {ZerionApiError} The error.
 */
export function invalidResponse (message, cause) {
  return new ZerionApiError('invalid_response', message, 200, { reason: ZerionErrorReason.INVALID_RESPONSE, cause })
}

/**
 * Converts a decimal string of the Zerion API into base units. Fraction digits beyond the precision of the token are
 * dropped.
 *
 * @internal
 * @param {unknown} quantity - The decimal string, such as `'0.001'`.
 * @param {number} decimals - The number of decimals of the token.
 * @param {string} label - What the quantity is, for the error message.
 * @returns {bigint} The amount in base units.
 * @throws {ZerionApiError} If the quantity is not a decimal string.
 */
export function parseQuantity (quantity, decimals, label) {
  const match = typeof quantity === 'string' ? DECIMAL_PATTERN.exec(quantity) : null

  if (!match || (match[1] === '' && !match[2])) {
    throw invalidResponse(`The Zerion API returned an invalid ${label} ('${quantity}').`)
  }

  const fraction = (match[2] ?? '').slice(0, decimals).padEnd(decimals, '0')

  return BigInt(match[1] || '0') * 10n ** BigInt(decimals) + BigInt(fraction || '0')
}

/**
 * Whether a decimal string of the Zerion API is zero.
 *
 * @internal
 * @param {unknown} quantity - The decimal string.
 * @returns {boolean} True if the quantity is a decimal string equal to zero.
 */
export function isZeroQuantity (quantity) {
  return typeof quantity === 'string' && /^0*(?:\.0*)?$/.test(quantity) && /\d/.test(quantity)
}

/**
 * Converts an amount in base units into the decimal string that the Zerion API expects.
 *
 * @internal
 * @param {bigint} amount - The non-negative amount in base units.
 * @param {number} decimals - The number of decimals of the token.
 * @returns {string} The decimal string, without trailing zeros.
 */
export function formatQuantity (amount, decimals) {
  if (decimals === 0) return amount.toString()

  const divisor = 10n ** BigInt(decimals)
  const fraction = (amount % divisor).toString().padStart(decimals, '0').replace(/0+$/, '')

  return fraction === '' ? `${amount / divisor}` : `${amount / divisor}.${fraction}`
}

/**
 * Converts a decimal fraction (`0.07`) into the exact decimal string of its percentage (`'7'`), without the rounding
 * errors of a floating-point multiplication.
 *
 * @internal
 * @param {number} value - The non-negative, finite decimal fraction.
 * @returns {string} The percentage as a decimal string.
 */
export function toPercent (value) {
  const [, integer, fraction = '', exponent = '0'] = NUMBER_PATTERN.exec(String(value))

  let digits = `${integer}${fraction}`
  let point = integer.length + Number(exponent) + 2

  if (point <= 0) {
    digits = `${'0'.repeat(1 - point)}${digits}`
    point = 1
  } else {
    digits = digits.padEnd(point, '0')
  }

  const whole = digits.slice(0, point).replace(/^0+(?=\d)/, '')
  const decimal = digits.slice(point).replace(/0+$/, '')

  return decimal === '' ? whole : `${whole}.${decimal}`
}
