import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals'

import { ProviderErrorReason } from '@tetherto/wdk-wallet'

import { ValueError, ZerionApiClient, ZerionApiError } from '../index.js'

const fetchMock = jest.fn()

function jsonResponse (body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
}

function stubResponse (status, json) {
  return { ok: status >= 200 && status < 300, status, headers: new Headers(), json }
}

function fetchError (code, message) {
  const error = new Error(message)

  error.name = 'FetchError'
  error.code = code

  return error
}

describe('ZerionApiClient', () => {
  const API_KEY = 'dummy-api-key'

  const BASE_URL = 'https://dummy-api.url'

  const REQUEST_INIT = {
    method: 'GET',
    headers: { accept: 'application/json', authorization: 'Basic ZHVtbXktYXBpLWtleTo=' },
    signal: expect.any(AbortSignal)
  }

  const DUMMY_CHAINS = {
    data: [{
      type: 'chains',
      id: 'base',
      attributes: { name: 'Base', external_id: '0x2105', flags: { supports_trading: true, supports_bridge: true } }
    }]
  }

  const DUMMY_FUNGIBLE = {
    data: {
      type: 'fungibles',
      id: 'eth',
      attributes: {
        name: 'Ethereum',
        symbol: 'ETH',
        implementations: [{ chain_id: 'base', address: null, decimals: 18 }],
        market_data: { price: 3500 }
      }
    }
  }

  const DUMMY_FUNGIBLES = { data: [DUMMY_FUNGIBLE.data] }

  const DUMMY_ERROR_BODY = { errors: [{ title: 'dummy-title', detail: 'dummy-detail' }] }

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] })
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
    fetchMock.mockReset()
  })

  describe('constructor', () => {
    test.each([
      ['the api key is empty', { apiKey: '' }, "A Zerion API key is required (config.apiKey). Get one at 'https://dashboard.zerion.io'."],
      ['timeoutMs is 0', { apiKey: API_KEY, timeoutMs: 0 }, "The 'timeoutMs' option must be a finite number of milliseconds above 0."],
      ['timeoutMs is negative', { apiKey: API_KEY, timeoutMs: -1 }, "The 'timeoutMs' option must be a finite number of milliseconds above 0."],
      ['timeoutMs is NaN', { apiKey: API_KEY, timeoutMs: NaN }, "The 'timeoutMs' option must be a finite number of milliseconds above 0."],
      ['timeoutMs is Infinity', { apiKey: API_KEY, timeoutMs: Infinity }, "The 'timeoutMs' option must be a finite number of milliseconds above 0."],
      ['maxRetries is negative', { apiKey: API_KEY, maxRetries: -1 }, "The 'maxRetries' option must be a non-negative integer."],
      ['maxRetries is not an integer', { apiKey: API_KEY, maxRetries: 1.5 }, "The 'maxRetries' option must be a non-negative integer."],
      ['maxRetries is NaN', { apiKey: API_KEY, maxRetries: NaN }, "The 'maxRetries' option must be a non-negative integer."],
      ['retryDelayMs is negative', { apiKey: API_KEY, retryDelayMs: -1 }, "The 'retryDelayMs' option must be a finite number of milliseconds, 0 or more."],
      ['retryDelayMs is NaN', { apiKey: API_KEY, retryDelayMs: NaN }, "The 'retryDelayMs' option must be a finite number of milliseconds, 0 or more."]
    ])('should throw a ValueError if %s', (_, CONFIG, MESSAGE) => {
      const act = () => new ZerionApiClient(CONFIG)

      expect(act).toThrow(ValueError)
      expect(act).toThrow(new ValueError(MESSAGE))
    })

    test('should send the requests to the default base url', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, fetch: fetchMock })

      await client.getChains()

      expect(fetchMock).toHaveBeenCalledWith('https://api.zerion.io/v1/chains/', REQUEST_INIT)
    })

    test('should strip the trailing slashes of a custom base url', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: 'https://dummy-api.url//', fetch: fetchMock })

      await client.getChains()

      expect(fetchMock).toHaveBeenCalledWith('https://dummy-api.url/v1/chains/', REQUEST_INIT)
    })

    test('should send the requests with the global fetch by default', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_CHAINS))
      jest.spyOn(globalThis, 'fetch').mockImplementation(fetchMock)

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL })

      await client.getChains()

      expect(fetchMock).toHaveBeenCalledWith('https://dummy-api.url/v1/chains/', REQUEST_INIT)
    })

    test('should encode the api key without btoa on runtimes that lack it', async () => {
      const { btoa } = globalThis

      fetchMock.mockResolvedValue(jsonResponse(DUMMY_CHAINS))
      globalThis.btoa = undefined

      try {
        const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

        await client.getChains()
      } finally {
        globalThis.btoa = btoa
      }

      expect(fetchMock).toHaveBeenCalledWith('https://dummy-api.url/v1/chains/', REQUEST_INIT)
    })

    test('should retry without delay if retryDelayMs is 0', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(DUMMY_ERROR_BODY, 503))
        .mockResolvedValueOnce(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, retryDelayMs: 0 })

      const promise = client.getChains()

      await jest.advanceTimersByTimeAsync(0)

      expect(await promise).toEqual(DUMMY_CHAINS)
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })
  })

  describe('getSwapQuotes', () => {
    const DUMMY_QUOTES = {
      data: [{
        type: 'swap_quotes',
        id: 'dummy-quote-id',
        attributes: {
          input_amount: { quantity: '0.001', value: 3.5, usd_value: 3.5, currency: 'USD' },
          output_amount: { quantity: '3.49', value: 3.49, usd_value: 3.49, currency: 'USD' },
          minimum_output_amount: { quantity: '3.45', value: 3.45, usd_value: 3.45, currency: 'USD' },
          slippage_percent: 1,
          transaction_swap: {
            evm: {
              type: '0x2',
              from: '0x1111111111111111111111111111111111111111',
              to: '0x3333333333333333333333333333333333333333',
              nonce: '0x0',
              chain_id: '0x2105',
              gas: '0x30d40',
              value: '0x38d7ea4c68000',
              data: '0x'
            }
          },
          estimated_time_seconds: 30
        },
        relationships: {
          input_chain: { data: { type: 'chains', id: 'base' } },
          output_chain: { data: { type: 'chains', id: 'arbitrum' } }
        }
      }]
    }

    test('should return the quotes', async () => {
      const PARAMS = {
        from: '0x1111111111111111111111111111111111111111',
        to: '0x2222222222222222222222222222222222222222',
        inputChainId: 'base',
        inputFungibleId: 'eth',
        amount: '0.001',
        outputChainId: 'arbitrum',
        outputFungibleId: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
        slippagePercent: 1,
        currency: 'usd',
        gasSponsored: true
      }

      fetchMock.mockResolvedValue(jsonResponse(DUMMY_QUOTES))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const quotes = await client.getSwapQuotes(PARAMS)

      expect(fetchMock).toHaveBeenCalledWith(
        'https://dummy-api.url/v1/swap/quotes/' +
        '?from=0x1111111111111111111111111111111111111111' +
        '&to=0x2222222222222222222222222222222222222222' +
        '&input%5Bchain_id%5D=base' +
        '&input%5Bfungible_id%5D=eth' +
        '&input%5Bamount%5D=0.001' +
        '&output%5Bchain_id%5D=arbitrum' +
        '&output%5Bfungible_id%5D=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' +
        '&slippage_percent=1' +
        '&currency=usd' +
        '&gas_sponsored=true',
        REQUEST_INIT
      )
      expect(quotes).toEqual(DUMMY_QUOTES)
    })

    test('should leave the omitted optional params out of the query', async () => {
      const PARAMS = {
        from: '0x1111111111111111111111111111111111111111',
        to: '0x2222222222222222222222222222222222222222',
        inputChainId: 'base',
        inputFungibleId: 'eth',
        amount: '0.001',
        outputFungibleId: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'
      }

      fetchMock.mockResolvedValue(jsonResponse(DUMMY_QUOTES))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const quotes = await client.getSwapQuotes(PARAMS)

      expect(fetchMock).toHaveBeenCalledWith(
        'https://dummy-api.url/v1/swap/quotes/' +
        '?from=0x1111111111111111111111111111111111111111' +
        '&to=0x2222222222222222222222222222222222222222' +
        '&input%5Bchain_id%5D=base' +
        '&input%5Bfungible_id%5D=eth' +
        '&input%5Bamount%5D=0.001' +
        '&output%5Bfungible_id%5D=0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
        REQUEST_INIT
      )
      expect(quotes).toEqual(DUMMY_QUOTES)
    })
  })

  describe('getChains', () => {
    const URL = 'https://dummy-api.url/v1/chains/'

    test('should return the chains', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const chains = await client.getChains()

      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(chains).toEqual(DUMMY_CHAINS)
    })

    test.each([
      [400, 'BAD_REQUEST'],
      [401, ProviderErrorReason.UNAUTHORIZED],
      [403, ProviderErrorReason.FORBIDDEN],
      [404, 'NOT_FOUND'],
      [408, ProviderErrorReason.REQUEST_TIMEOUT],
      [422, 'BAD_REQUEST'],
      [429, 'RATE_LIMITED'],
      [500, ProviderErrorReason.INTERNAL_SERVER_ERROR],
      [503, ProviderErrorReason.INTERNAL_SERVER_ERROR]
    ])('should throw a ZerionApiError with the error of a %d response', async (STATUS, REASON) => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_ERROR_BODY, STATUS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, maxRetries: 0 })

      const promise = client.getChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({
        reason: REASON,
        message: 'dummy-detail',
        code: 'dummy-title',
        status: STATUS,
        details: { url: URL, body: DUMMY_ERROR_BODY }
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    test.each([
      ['without an errors array', {}, 'api_error', 'HTTP 500'],
      ['of null', null, 'api_error', 'HTTP 500'],
      ['without a title', { errors: [{ detail: 'dummy-detail' }] }, 'api_error', 'dummy-detail'],
      ['without a detail', { errors: [{ title: 'dummy-title' }] }, 'dummy-title', 'HTTP 500']
    ])('should throw a ZerionApiError with the defaults for an error body %s', async (_, DUMMY_BODY, CODE, MESSAGE) => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_BODY, 500))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, maxRetries: 0 })

      const promise = client.getChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({
        reason: ProviderErrorReason.INTERNAL_SERVER_ERROR,
        message: MESSAGE,
        code: CODE,
        status: 500,
        details: { url: URL, body: DUMMY_BODY }
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test.each([
      ['that is not json (node)', () => stubResponse(502, async () => { throw new SyntaxError('Unexpected token \'<\', "<html>" is not valid JSON') })],
      ['that is not json (bare)', () => stubResponse(502, async () => { throw fetchError('INVALID_JSON', 'dummy-invalid-json') })]
    ])('should throw a ZerionApiError with the status for an error body %s', async (_, response) => {
      fetchMock.mockResolvedValue(response())

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, maxRetries: 0 })

      const promise = client.getChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({
        reason: ProviderErrorReason.INTERNAL_SERVER_ERROR,
        message: 'HTTP 502',
        code: 'api_error',
        status: 502,
        details: { url: URL, body: undefined }
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test.each([408, 429, 500, 502, 503, 504])('should retry a %d response up to maxRetries times and throw the last error', async (STATUS) => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse({ errors: [{ title: 'dummy-title', detail: 'dummy-detail-1' }] }, STATUS))
        .mockResolvedValueOnce(jsonResponse({ errors: [{ title: 'dummy-title', detail: 'dummy-detail-2' }] }, STATUS))
        .mockResolvedValueOnce(jsonResponse({ errors: [{ title: 'dummy-title', detail: 'dummy-detail-3' }] }, STATUS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getChains()
      const rejection = expect(promise).rejects.toBeInstanceOf(ZerionApiError)

      await jest.advanceTimersByTimeAsync(400 + 800)

      await rejection
      await expect(promise).rejects.toMatchObject({
        message: 'dummy-detail-3',
        code: 'dummy-title',
        status: STATUS
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })

    test('should wait retryDelayMs before the first retry and double it for every next one', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(DUMMY_ERROR_BODY, 503))
        .mockResolvedValueOnce(jsonResponse(DUMMY_ERROR_BODY, 503))
        .mockResolvedValueOnce(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, retryDelayMs: 100 })

      const promise = client.getChains()

      await jest.advanceTimersByTimeAsync(99)
      expect(fetchMock).toHaveBeenCalledTimes(1)

      await jest.advanceTimersByTimeAsync(1)
      expect(fetchMock).toHaveBeenCalledTimes(2)

      await jest.advanceTimersByTimeAsync(199)
      expect(fetchMock).toHaveBeenCalledTimes(2)

      await jest.advanceTimersByTimeAsync(1)

      expect(await promise).toEqual(DUMMY_CHAINS)
      expect(fetchMock).toHaveBeenCalledTimes(3)
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test.each([
      ['2', 2_000],
      ['Thu, 01 Jan 2026 00:00:03 GMT', 3_000],
      ['60', 10_000],
      ['Thu, 01 Jan 2026 00:01:00 GMT', 10_000],
      ['dummy-retry-after', 400]
    ])('should honour the Retry-After header %s', async (RETRY_AFTER, DELAY) => {
      jest.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))

      fetchMock
        .mockResolvedValueOnce(jsonResponse(DUMMY_ERROR_BODY, 429, { 'retry-after': RETRY_AFTER }))
        .mockResolvedValueOnce(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getChains()

      await jest.advanceTimersByTimeAsync(DELAY - 1)
      expect(fetchMock).toHaveBeenCalledTimes(1)

      await jest.advanceTimersByTimeAsync(1)

      expect(await promise).toEqual(DUMMY_CHAINS)
      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test('should retry at once if the date of the Retry-After header has passed', async () => {
      jest.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))

      fetchMock
        .mockResolvedValueOnce(jsonResponse(DUMMY_ERROR_BODY, 429, { 'retry-after': 'Wed, 31 Dec 2025 23:59:00 GMT' }))
        .mockResolvedValueOnce(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getChains()

      await jest.advanceTimersByTimeAsync(0)

      expect(await promise).toEqual(DUMMY_CHAINS)
      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test.each([400, 401, 403, 404])('should not retry a %d response', async (STATUS) => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_ERROR_BODY, STATUS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({ message: 'dummy-detail', code: 'dummy-title', status: STATUS })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    test.each([
      ['a TypeError (node)', new TypeError('fetch failed')],
      ['a FetchError with the code NETWORK_ERROR (bare)', fetchError('NETWORK_ERROR', 'fetch failed')]
    ])('should throw a ZerionApiError if the request fails on the network with %s', async (_, DUMMY_ERROR) => {
      fetchMock.mockRejectedValue(DUMMY_ERROR)

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, maxRetries: 0 })

      const promise = client.getChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({
        reason: ProviderErrorReason.NETWORK_ERROR,
        message: "The request to '/v1/chains/' failed: fetch failed",
        code: 'NETWORK_ERROR',
        status: 0,
        cause: DUMMY_ERROR,
        details: { reason: ProviderErrorReason.NETWORK_ERROR, url: URL, cause: DUMMY_ERROR }
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    test('should retry a request that fails on the network', async () => {
      fetchMock
        .mockRejectedValueOnce(new TypeError('fetch failed'))
        .mockResolvedValueOnce(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getChains()

      await jest.advanceTimersByTimeAsync(399)
      expect(fetchMock).toHaveBeenCalledTimes(1)

      await jest.advanceTimersByTimeAsync(1)

      expect(await promise).toEqual(DUMMY_CHAINS)
      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test.each([
      ['a successful', 200],
      ['an error', 503]
    ])('should throw a ZerionApiError if the body of %s response fails to download', async (_, STATUS) => {
      const DUMMY_ERROR = new TypeError('terminated')

      fetchMock.mockResolvedValue(stubResponse(STATUS, async () => { throw DUMMY_ERROR }))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, maxRetries: 0 })

      const promise = client.getChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({
        reason: ProviderErrorReason.NETWORK_ERROR,
        message: "The request to '/v1/chains/' failed: terminated",
        code: 'NETWORK_ERROR',
        status: 0,
        cause: DUMMY_ERROR
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test('should rethrow a failure of fetch that is neither a network failure nor a timeout without retrying', async () => {
      const DUMMY_ERROR = new RangeError('dummy-range-error')

      fetchMock.mockRejectedValue(DUMMY_ERROR)

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getChains()

      await expect(promise).rejects.toBeInstanceOf(RangeError)
      await expect(promise).rejects.toBe(DUMMY_ERROR)
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    test('should abort the request and throw a ZerionApiError if it times out', async () => {
      fetchMock.mockReturnValue(new Promise(() => {}))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, timeoutMs: 1_000, maxRetries: 0 })

      const promise = client.getChains()
      const rejection = expect(promise).rejects.toBeInstanceOf(ZerionApiError)

      await jest.advanceTimersByTimeAsync(1_000)

      await rejection
      await expect(promise).rejects.toMatchObject({
        reason: ProviderErrorReason.REQUEST_TIMEOUT,
        message: "The request to '/v1/chains/' failed: The request to '/v1/chains/' timed out after 1000ms.",
        code: 'REQUEST_TIMEOUT',
        status: 0,
        details: { reason: ProviderErrorReason.REQUEST_TIMEOUT, url: URL }
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true)
    })

    test.each([
      ['a successful', 200],
      ['an error', 503]
    ])('should throw a ZerionApiError if reading the body of %s response times out', async (_, STATUS) => {
      fetchMock.mockResolvedValue(stubResponse(STATUS, () => new Promise(() => {})))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, timeoutMs: 1_000, maxRetries: 0 })

      const promise = client.getChains()
      const rejection = expect(promise).rejects.toBeInstanceOf(ZerionApiError)

      await jest.advanceTimersByTimeAsync(1_000)

      await rejection
      await expect(promise).rejects.toMatchObject({
        reason: ProviderErrorReason.REQUEST_TIMEOUT,
        message: "The request to '/v1/chains/' failed: The request to '/v1/chains/' timed out after 1000ms.",
        code: 'REQUEST_TIMEOUT',
        status: 0
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test('should retry a request that times out', async () => {
      fetchMock
        .mockReturnValueOnce(new Promise(() => {}))
        .mockResolvedValueOnce(jsonResponse(DUMMY_CHAINS))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, timeoutMs: 1_000 })

      const promise = client.getChains()

      await jest.advanceTimersByTimeAsync(1_000 + 399)
      expect(fetchMock).toHaveBeenCalledTimes(1)

      await jest.advanceTimersByTimeAsync(1)

      expect(await promise).toEqual(DUMMY_CHAINS)
      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
    })

    test.each([
      ['a SyntaxError (node)', new SyntaxError('Unexpected token \'<\', "<html>" is not valid JSON')],
      ['a FetchError with the code INVALID_JSON (bare)', fetchError('INVALID_JSON', 'dummy-invalid-json')]
    ])('should throw a ZerionApiError without retrying if the body of a successful response fails to parse with %s', async (_, DUMMY_ERROR) => {
      fetchMock.mockResolvedValue(stubResponse(200, async () => { throw DUMMY_ERROR }))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getChains()

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({
        reason: 'INVALID_RESPONSE',
        message: "The response to '/v1/chains/' is not JSON.",
        code: 'invalid_response',
        status: 200,
        cause: DUMMY_ERROR,
        details: { reason: 'INVALID_RESPONSE', url: URL, cause: DUMMY_ERROR }
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    test.each([
      [0, 1],
      [1, 2]
    ])('should send a failing request with maxRetries %d exactly %d time(s)', async (MAX_RETRIES, CALLS) => {
      fetchMock.mockRejectedValue(new TypeError('fetch failed'))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock, maxRetries: MAX_RETRIES })

      const promise = client.getChains()
      const rejection = expect(promise).rejects.toBeInstanceOf(ZerionApiError)

      await jest.advanceTimersByTimeAsync(400)

      await rejection
      await expect(promise).rejects.toMatchObject({
        reason: ProviderErrorReason.NETWORK_ERROR,
        message: "The request to '/v1/chains/' failed: fetch failed",
        code: 'NETWORK_ERROR',
        status: 0
      })
      expect(fetchMock).toHaveBeenCalledWith(URL, REQUEST_INIT)
      expect(fetchMock).toHaveBeenCalledTimes(CALLS)
    })
  })

  describe('getSwapFungibles', () => {
    test('should return the tokens that can be bridged between two chains', async () => {
      const PARAMS = { inputChainId: 'base', outputChainId: 'arbitrum', direction: 'output' }

      fetchMock.mockResolvedValue(jsonResponse(DUMMY_FUNGIBLES))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const fungibles = await client.getSwapFungibles(PARAMS)

      expect(fetchMock).toHaveBeenCalledWith(
        'https://dummy-api.url/v1/swap/fungibles/?input%5Bchain_id%5D=base&output%5Bchain_id%5D=arbitrum&direction=output',
        REQUEST_INIT
      )
      expect(fungibles).toEqual(DUMMY_FUNGIBLES)
    })

    test('should send no query if every param is omitted', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_FUNGIBLES))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const fungibles = await client.getSwapFungibles({})

      expect(fetchMock).toHaveBeenCalledWith('https://dummy-api.url/v1/swap/fungibles/', REQUEST_INIT)
      expect(fungibles).toEqual(DUMMY_FUNGIBLES)
    })
  })

  describe('listFungibles', () => {
    test('should return the tokens of a chain in the given order', async () => {
      const PARAMS = { implementationChainId: 'base', sort: 'name', pageSize: 50 }

      fetchMock.mockResolvedValue(jsonResponse(DUMMY_FUNGIBLES))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const fungibles = await client.listFungibles(PARAMS)

      expect(fetchMock).toHaveBeenCalledWith(
        'https://dummy-api.url/v1/fungibles/?filter%5Bimplementation_chain_id%5D=base&sort=name&page%5Bsize%5D=50',
        REQUEST_INIT
      )
      expect(fungibles).toEqual(DUMMY_FUNGIBLES)
    })

    test('should sort the tokens by market cap by default', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_FUNGIBLES))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const fungibles = await client.listFungibles({})

      expect(fetchMock).toHaveBeenCalledWith('https://dummy-api.url/v1/fungibles/?sort=-market_data.market_cap', REQUEST_INIT)
      expect(fungibles).toEqual(DUMMY_FUNGIBLES)
    })
  })

  describe('getFungible', () => {
    test('should return the token', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_FUNGIBLE))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const fungible = await client.getFungible('eth')

      expect(fetchMock).toHaveBeenCalledWith('https://dummy-api.url/v1/fungibles/eth', REQUEST_INIT)
      expect(fungible).toEqual(DUMMY_FUNGIBLE)
    })

    test('should encode the fungible id in the path', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_FUNGIBLE))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      await client.getFungible('dummy/fungible id')

      expect(fetchMock).toHaveBeenCalledWith('https://dummy-api.url/v1/fungibles/dummy%2Ffungible%20id', REQUEST_INIT)
    })

    test('should throw a ZerionApiError with the status 404 if the id is unknown', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_ERROR_BODY, 404))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getFungible('dummy-fungible-id')

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({
        reason: 'NOT_FOUND',
        message: 'dummy-detail',
        code: 'dummy-title',
        status: 404
      })
      expect(fetchMock).toHaveBeenCalledWith('https://dummy-api.url/v1/fungibles/dummy-fungible-id', REQUEST_INIT)
    })
  })

  describe('getFungibleByImplementation', () => {
    test('should return the token of the deployment', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_FUNGIBLE))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const fungible = await client.getFungibleByImplementation('base:0x833589fcd6edb6e08f4c7c32d4f71b54bda02913')

      expect(fetchMock).toHaveBeenCalledWith(
        'https://dummy-api.url/v1/fungibles/by-implementation?implementation=base%3A0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
        REQUEST_INIT
      )
      expect(fungible).toEqual(DUMMY_FUNGIBLE)
    })

    test('should throw a ZerionApiError with the status 404 if the deployment is unknown', async () => {
      fetchMock.mockResolvedValue(jsonResponse(DUMMY_ERROR_BODY, 404))

      const client = new ZerionApiClient({ apiKey: API_KEY, baseUrl: BASE_URL, fetch: fetchMock })

      const promise = client.getFungibleByImplementation('base:0x0000000000000000000000000000000000000001')

      await expect(promise).rejects.toBeInstanceOf(ZerionApiError)
      await expect(promise).rejects.toMatchObject({
        reason: 'NOT_FOUND',
        message: 'dummy-detail',
        code: 'dummy-title',
        status: 404
      })
      expect(fetchMock).toHaveBeenCalledWith(
        'https://dummy-api.url/v1/fungibles/by-implementation?implementation=base%3A0x0000000000000000000000000000000000000001',
        REQUEST_INIT
      )
    })
  })
})
