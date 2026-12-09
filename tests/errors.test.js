import { describe, expect, test } from '@jest/globals'

import * as sdkExports from '@tetherto/wdk-wallet/protocols'

import { ProviderError, SwidgeError, SwidgeErrorReason, ISwidgeProtocol as SdkSwidgeInterface } from '@tetherto/wdk-wallet/protocols'

import * as moduleExports from '../index.js'

import DefaultExport, {
  ISwidgeProtocol,
  ZerionApiClient,
  ZerionApiError,
  ZerionProtocol,
  ZerionQuoteError,
  NO_ROUTE_FOUND,
  toProviderErrorReason,
  toSwidgeErrorReason
} from '../index.js'

describe('module exports', () => {
  test('should export the protocol as both default and named export', () => {
    expect(ZerionProtocol).toBe(DefaultExport)
    expect(typeof ZerionProtocol).toBe('function')
  })

  test('should re-export the swidge interface symbol from the wdk', () => {
    expect(ISwidgeProtocol).toBe(SdkSwidgeInterface)
  })

  test.each([
    'SwidgeProtocol',
    'SwidgeErrorReason',
    'AccountRequiredError',
    'ReadOnlyAccountRequiredError',
    'ValueError',
    'InvalidTokenError',
    'ProviderRequiredError',
    'ProviderError',
    'SwidgeError',
    'SwapError',
    'BridgeError',
    'MaximumFeeExceededError',
    'NoSuchElementError',
    'DisposalError'
  ])('should re-export %s from the wdk', (name) => {
    expect(moduleExports[name]).toBe(sdkExports[name])
  })

  test('should export the api client', () => {
    expect(typeof ZerionApiClient).toBe('function')
  })
})

describe('ZerionApiError', () => {
  test('should extend the wdk provider error', () => {
    const cause = new Error('socket hang up')
    const error = new ZerionApiError('NETWORK_ERROR', 'Request failed', 0, { url: 'https://api.zerion.io/v1/chains/', cause })

    expect(error).toBeInstanceOf(ProviderError)
    expect(error.name).toBe('ZerionApiError')
    expect(error.message).toBe('Request failed')
    expect(error.code).toBe('NETWORK_ERROR')
    expect(error.reason).toBe('NETWORK_ERROR')
    expect(error.status).toBe(0)
    expect(error.cause).toBe(cause)
    expect(error.details).toEqual({ url: 'https://api.zerion.io/v1/chains/', cause })
  })

  test('should default to empty details', () => {
    const error = new ZerionApiError('unauthenticated', 'Invalid api key', 401)

    expect(error.details).toEqual({})
    expect(error.cause).toBeUndefined()
    expect(error.reason).toBe('UNAUTHORIZED')
    expect(error.code).toBe('unauthenticated')
  })
})

describe('ZerionQuoteError', () => {
  test('should extend the wdk swidge error with a default reason', () => {
    const error = new ZerionQuoteError('No routes available for the requested pair.')

    expect(error).toBeInstanceOf(SwidgeError)
    expect(error.name).toBe('ZerionQuoteError')
    expect(error.reason).toBe('NO_ROUTE_FOUND')
    expect(error.reason).toBe(NO_ROUTE_FOUND)
    expect(error.code).toBeUndefined()
    expect(error.hint).toBeUndefined()
  })

  test('should carry the api error context', () => {
    const error = new ZerionQuoteError('Not enough balance', {
      reason: SwidgeErrorReason.INSUFFICIENT_TOKEN_BALANCE,
      code: 'not_enough_input_asset_balance',
      hint: 'topup'
    })

    expect(error.reason).toBe(SwidgeErrorReason.INSUFFICIENT_TOKEN_BALANCE)
    expect(error.code).toBe('not_enough_input_asset_balance')
    expect(error.hint).toBe('topup')
  })
})

describe('toSwidgeErrorReason', () => {
  test.each([
    ['not_enough_input_asset_balance', SwidgeErrorReason.INSUFFICIENT_TOKEN_BALANCE],
    ['not_enough_base_asset_balance', SwidgeErrorReason.INSUFFICIENT_BALANCE],
    ['no_routes', 'NO_ROUTE_FOUND'],
    [undefined, 'NO_ROUTE_FOUND']
  ])('should map %s to %s', (code, reason) => {
    expect(toSwidgeErrorReason(code)).toBe(reason)
  })
})

describe('toProviderErrorReason', () => {
  test.each([
    [0, 'NETWORK_ERROR'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [408, 'REQUEST_TIMEOUT'],
    [500, 'INTERNAL_SERVER_ERROR'],
    [502, 'INTERNAL_SERVER_ERROR'],
    [400, 'BAD_REQUEST'],
    [404, 'NOT_FOUND'],
    [422, 'BAD_REQUEST'],
    [429, 'RATE_LIMITED'],
    [200, 'INVALID_RESPONSE']
  ])('should map HTTP %s to %s', (status, reason) => {
    expect(toProviderErrorReason(status)).toBe(reason)
  })
})
