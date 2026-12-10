import { describe, expect, test } from '@jest/globals'

import { ProviderErrorReason, WdkError } from '@tetherto/wdk-wallet'

import {
  NO_ROUTE_FOUND,
  ProviderError,
  SwidgeError,
  SwidgeErrorReason,
  ZerionApiError,
  ZerionErrorReason,
  ZerionQuoteError,
  toProviderErrorReason,
  toSwidgeErrorReason
} from '../index.js'

describe('ZerionApiError', () => {
  describe('constructor', () => {
    test('should create an error with the code, status and details of a failed request', () => {
      const BODY = { errors: [{ title: 'dummy-title', detail: 'dummy-detail' }] }
      const CAUSE = new Error('dummy-cause')
      const DETAILS = { url: 'https://dummy-api.url/v1/chains/', body: BODY, cause: CAUSE }

      const error = new ZerionApiError('dummy-title', 'dummy-detail', 503, DETAILS)

      expect(error).toBeInstanceOf(ProviderError)
      expect(error).toBeInstanceOf(WdkError)
      expect(error.name).toBe('ZerionApiError')
      expect(error.message).toBe('dummy-detail')
      expect(error.code).toBe('dummy-title')
      expect(error.status).toBe(503)
      expect(error.reason).toBe(ProviderErrorReason.INTERNAL_SERVER_ERROR)
      expect(error.cause).toBe(CAUSE)
      expect(error.details).toEqual({ url: 'https://dummy-api.url/v1/chains/', body: BODY, cause: CAUSE })
    })

    test('should use the reason of the details over the reason of the status', () => {
      const error = new ZerionApiError('REQUEST_TIMEOUT', 'dummy-message', 0, { reason: ProviderErrorReason.REQUEST_TIMEOUT })

      expect(error.reason).toBe(ProviderErrorReason.REQUEST_TIMEOUT)
      expect(error.details).toEqual({ reason: ProviderErrorReason.REQUEST_TIMEOUT })
    })

    test('should default the details to an empty object', () => {
      const error = new ZerionApiError('dummy-title', 'dummy-detail', 401)

      expect(error.reason).toBe(ProviderErrorReason.UNAUTHORIZED)
      expect(error.cause).toBeUndefined()
      expect(error.details).toEqual({})
    })
  })
})

describe('ZerionQuoteError', () => {
  describe('constructor', () => {
    test('should create an error with the default reason', () => {
      const error = new ZerionQuoteError('dummy-message')

      expect(error).toBeInstanceOf(SwidgeError)
      expect(error).toBeInstanceOf(WdkError)
      expect(error.name).toBe('ZerionQuoteError')
      expect(error.message).toBe('dummy-message')
      expect(error.reason).toBe('NO_ROUTE_FOUND')
      expect(error.code).toBeUndefined()
      expect(error.hint).toBeUndefined()
      expect(error.cause).toBeUndefined()
    })

    test('should create an error with the reason, code, hint and cause of the details', () => {
      const CAUSE = new Error('dummy-cause')

      const error = new ZerionQuoteError('dummy-message', {
        reason: SwidgeErrorReason.INSUFFICIENT_TOKEN_BALANCE,
        code: 'not_enough_input_asset_balance',
        hint: 'topup',
        cause: CAUSE
      })

      expect(error.message).toBe('dummy-message')
      expect(error.reason).toBe(SwidgeErrorReason.INSUFFICIENT_TOKEN_BALANCE)
      expect(error.code).toBe('not_enough_input_asset_balance')
      expect(error.hint).toBe('topup')
      expect(error.cause).toBe(CAUSE)
    })
  })
})

describe('ZerionErrorReason', () => {
  test('should hold the documented reasons', () => {
    expect(ZerionErrorReason).toEqual({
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
  })

  test('should be frozen', () => {
    expect(Object.isFrozen(ZerionErrorReason)).toBe(true)
  })
})

describe('NO_ROUTE_FOUND', () => {
  test('should be the no route reason', () => {
    expect(NO_ROUTE_FOUND).toBe('NO_ROUTE_FOUND')
  })
})

describe('toProviderErrorReason', () => {
  test.each([
    [0, ProviderErrorReason.NETWORK_ERROR],
    [400, 'BAD_REQUEST'],
    [401, ProviderErrorReason.UNAUTHORIZED],
    [403, ProviderErrorReason.FORBIDDEN],
    [404, 'NOT_FOUND'],
    [408, ProviderErrorReason.REQUEST_TIMEOUT],
    [422, 'BAD_REQUEST'],
    [429, 'RATE_LIMITED'],
    [500, ProviderErrorReason.INTERNAL_SERVER_ERROR],
    [503, ProviderErrorReason.INTERNAL_SERVER_ERROR],
    [200, 'INVALID_RESPONSE']
  ])('should map the status %d to %s', (status, reason) => {
    expect(toProviderErrorReason(status)).toBe(reason)
  })
})

describe('toSwidgeErrorReason', () => {
  test.each([
    ['not_enough_input_asset_balance', SwidgeErrorReason.INSUFFICIENT_TOKEN_BALANCE],
    ['not_enough_base_asset_balance', SwidgeErrorReason.INSUFFICIENT_BALANCE],
    ['dummy-code', 'NO_ROUTE_FOUND'],
    [undefined, 'NO_ROUTE_FOUND']
  ])('should map the code %s to %s', (code, reason) => {
    expect(toSwidgeErrorReason(code)).toBe(reason)
  })
})
