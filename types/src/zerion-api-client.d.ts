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
    constructor(config: ZerionApiClientConfig);
    /** @private */
    private _authorization;
    /** @private */
    private _baseUrl;
    /** @private */
    private _fetch;
    /** @private */
    private _timeoutMs;
    /** @private */
    private _maxRetries;
    /** @private */
    private _retryDelayMs;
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
    getSwapQuotes(params: {
        from: string;
        to: string;
        inputChainId: string;
        inputFungibleId: string;
        amount: string;
        outputChainId?: string;
        outputFungibleId: string;
        slippagePercent?: number | string;
        currency?: string;
        gasSponsored?: boolean;
    }): Promise<ZerionApiQuotesResponse>;
    /**
     * Returns every chain that Zerion supports.
     *
     * @see https://developers.zerion.io/api-reference/chains/get-list-of-all-chains
     * @returns {Promise<ZerionApiChainsResponse>} The chains.
     * @throws {ZerionApiError} If the Zerion API cannot be reached, rejects the request, or returns a body that is not
     *   JSON.
     */
    getChains(): Promise<ZerionApiChainsResponse>;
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
    getSwapFungibles(params: {
        inputChainId?: string;
        outputChainId?: string;
        direction?: "input" | "output" | "both";
    }): Promise<ZerionApiFungiblesResponse>;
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
    listFungibles(params: {
        implementationChainId?: string;
        sort?: string;
        pageSize?: number;
    }): Promise<ZerionApiFungiblesResponse>;
    /**
     * Returns a token by its Zerion fungible id.
     *
     * @see https://developers.zerion.io/api-reference/fungibles/get-fungible-asset-by-id
     * @param {string} fungibleId - The Zerion fungible id, such as `'eth'`.
     * @returns {Promise<ZerionApiFungibleResponse>} The token.
     * @throws {ZerionApiError} If the Zerion API cannot be reached, rejects the request (with status 404 when it does
     *   not know the id), or returns a body that is not JSON.
     */
    getFungible(fungibleId: string): Promise<ZerionApiFungibleResponse>;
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
    getFungibleByImplementation(implementation: string): Promise<ZerionApiFungibleResponse>;
    /** @private */
    private _requestJson;
}
/**
 * The configuration of a Zerion API client.
 */
export type ZerionApiClientConfig = {
    /**
     * - The Zerion API key, sent as HTTP Basic auth.
     */
    apiKey: string;
    /**
     * - The base url of the Zerion API (default: 'https://api.zerion.io').
     */
    baseUrl?: string;
    /**
     * - The fetch implementation to send the requests with (default: the global fetch).
     */
    fetch?: typeof fetch;
    /**
     * - The time after which a request is aborted, in milliseconds (default: 30,000).
     */
    timeoutMs?: number;
    /**
     * - The number of times a request is sent again after a network failure, a timeout,
     * or a 408, 429, 500, 502, 503 or 504 response (default: 2).
     */
    maxRetries?: number;
    /**
     * - The delay before the first retry, in milliseconds; it doubles with every
     * retry, and a `Retry-After` header replaces it (default: 400).
     */
    retryDelayMs?: number;
};
/**
 * An amount in a response of the Zerion API.
 */
export type ZerionApiAmount = {
    /**
     * - The amount as a decimal string in units of the token, such as `'0.001'`.
     */
    quantity?: string;
    /**
     * - The fiat value of the amount in the requested currency, when the API knows a price.
     */
    value?: number;
    /**
     * - The fiat value of the amount in USD, when the API knows a price.
     */
    usd_value?: number;
    /**
     * - The currency code of `value`, in upper case.
     */
    currency?: string;
};
/**
 * A reference to another resource of the Zerion API.
 */
export type ZerionApiResourceReference = {
    /**
     * - The type of the resource, such as `'fungibles'` or `'chains'`.
     */
    type: string;
    /**
     * - The Zerion id of the resource.
     */
    id: string;
};
/**
 * A fee of a quote of the Zerion API.
 */
export type ZerionApiFee = {
    /**
     * - The amount of the fee.
     */
    amount: ZerionApiAmount;
    /**
     * - The token that the fee is taken in, when the API identifies it.
     */
    fungible?: ZerionApiResourceReference;
    /**
     * - Whether the fee is already deducted from the output amount.
     */
    included_in_rate?: boolean;
    /**
     * - The effective fee in percent of the input, for the Zerion protocol fee.
     */
    percentage?: number;
    /**
     * - The default fee in percent of the input, for the Zerion protocol fee.
     */
    base_percentage?: number;
    /**
     * - Whether the fee is sponsored, for the network fee.
     */
    free?: boolean;
};
/**
 * An EVM transaction of a quote of the Zerion API. Numbers are hex strings.
 */
export type ZerionApiEvmTransaction = {
    /**
     * - The EIP-2718 transaction type, such as `'0x2'`.
     */
    type: string;
    /**
     * - The address that must sign and send the transaction.
     */
    from: string;
    /**
     * - The address that the transaction calls.
     */
    to: string;
    /**
     * - The nonce of the sender when the quote was built.
     */
    nonce: string;
    /**
     * - The EIP-155 id of the chain that the transaction must be sent on.
     */
    chain_id: string;
    /**
     * - The gas limit that the API estimated.
     */
    gas: string;
    /**
     * - The native value that the transaction sends, in wei.
     */
    value: string;
    /**
     * - The calldata of the transaction.
     */
    data: string;
};
/**
 * A transaction of a quote of the Zerion API, for the virtual machine of its chain.
 */
export type ZerionApiTransaction = {
    /**
     * - The transaction, when it must be sent on an EVM chain.
     */
    evm?: ZerionApiEvmTransaction;
};
/**
 * The reason that a quote of the Zerion API cannot be executed.
 */
export type ZerionApiQuoteError = {
    /**
     * - The machine-readable error code, such as `'not_enough_input_asset_balance'`.
     */
    code: string;
    /**
     * - The error message, when the route provider sent one.
     */
    message?: string;
    /**
     * - The action that the API suggests to the user, such as `'topup'`.
     */
    hint: string;
};
/**
 * The attributes of a quote of the Zerion API.
 */
export type ZerionApiQuoteAttributes = {
    /**
     * - The amount of the input token that the quote sends.
     */
    input_amount: ZerionApiAmount;
    /**
     * - The estimated amount of the output token, before slippage.
     */
    output_amount: ZerionApiAmount;
    /**
     * - The minimum amount of the output token, after slippage.
     */
    minimum_output_amount: ZerionApiAmount;
    /**
     * - The slippage that the route applies, in percent.
     */
    slippage_percent?: number;
    /**
     * - The Zerion protocol fee, when the route has one.
     */
    protocol_fee?: ZerionApiFee;
    /**
     * - The fee of the bridge provider, when the route has one.
     */
    bridge_fee?: ZerionApiFee;
    /**
     * - The estimate of the network fee, when the route provider sent one.
     */
    network_fee?: ZerionApiFee;
    /**
     * - The ERC-20 approval that must be sent before the swap,
     * when the allowance of the sender is too low.
     */
    transaction_approve?: ZerionApiTransaction;
    /**
     * - The swap or bridge transaction, when the quote is executable.
     */
    transaction_swap?: ZerionApiTransaction;
    /**
     * - The reason that the quote cannot be executed, when it cannot.
     */
    error?: ZerionApiQuoteError;
    /**
     * - The estimated time until the output arrives, in seconds.
     */
    estimated_time_seconds?: number;
};
/**
 * A chain reference in the relationships of a quote of the Zerion API.
 */
export type ZerionApiChainRelationship = {
    /**
     * - The chain.
     */
    data: ZerionApiResourceReference;
};
/**
 * The chains of a quote of the Zerion API.
 */
export type ZerionApiQuoteRelationships = {
    /**
     * - The chain that the input token is sent on.
     */
    input_chain: ZerionApiChainRelationship;
    /**
     * - The chain that the output token is received on.
     */
    output_chain: ZerionApiChainRelationship;
};
/**
 * A swap or bridge quote of the Zerion API.
 */
export type ZerionApiQuote = {
    /**
     * - The type of the resource, `'swap_quotes'`.
     */
    type: string;
    /**
     * - The id of the quote.
     */
    id: string;
    /**
     * - The amounts, fees and transactions of the quote.
     */
    attributes: ZerionApiQuoteAttributes;
    /**
     * - The chains of the quote.
     */
    relationships: ZerionApiQuoteRelationships;
};
/**
 * The response of the Zerion API to a quote request.
 */
export type ZerionApiQuotesResponse = {
    /**
     * - The quotes, best first.
     */
    data: ZerionApiQuote[];
};
/**
 * The attributes of a chain of the Zerion API.
 */
export type ZerionApiChainAttributes = {
    /**
     * - The display name of the chain.
     */
    name: string;
    /**
     * - The EIP-155 chain id in hex (such as `'0x1'`), for EVM chains.
     */
    external_id?: string;
    /**
     * - The capabilities of the chain, such as `supports_trading`.
     */
    flags: Record<string, boolean>;
};
/**
 * A chain of the Zerion API.
 */
export type ZerionApiChain = {
    /**
     * - The type of the resource, `'chains'`.
     */
    type: string;
    /**
     * - The Zerion chain id, such as `'ethereum'`.
     */
    id: string;
    /**
     * - The name, id and capabilities of the chain.
     */
    attributes: ZerionApiChainAttributes;
};
/**
 * The response of the Zerion API to a request for its chains.
 */
export type ZerionApiChainsResponse = {
    /**
     * - The chains.
     */
    data: ZerionApiChain[];
};
/**
 * A deployment of a token on one chain, in the Zerion API.
 */
export type ZerionApiImplementation = {
    /**
     * - The Zerion id of the chain.
     */
    chain_id: string;
    /**
     * - The address of the token contract, or null for the native coin of the chain.
     */
    address: string | null;
    /**
     * - The number of decimals of the token on the chain.
     */
    decimals: number;
};
/**
 * The market data of a token in the Zerion API.
 */
export type ZerionApiMarketData = {
    /**
     * - The price of the token in the requested currency, or null when the API knows
     * none.
     */
    price?: number | null;
};
/**
 * The attributes of a token of the Zerion API.
 */
export type ZerionApiFungibleAttributes = {
    /**
     * - The name of the token.
     */
    name?: string;
    /**
     * - The symbol of the token.
     */
    symbol?: string;
    /**
     * - The deployments of the token, one per chain.
     */
    implementations: ZerionApiImplementation[];
    /**
     * - The market data of the token.
     */
    market_data?: ZerionApiMarketData;
};
/**
 * A token (fungible asset) of the Zerion API.
 */
export type ZerionApiFungible = {
    /**
     * - The type of the resource, `'fungibles'`.
     */
    type: string;
    /**
     * - The Zerion fungible id, which is the same on every chain.
     */
    id: string;
    /**
     * - The symbol, deployments and market data of the token.
     */
    attributes: ZerionApiFungibleAttributes;
};
/**
 * The response of the Zerion API to a request for one token.
 */
export type ZerionApiFungibleResponse = {
    /**
     * - The token.
     */
    data: ZerionApiFungible;
};
/**
 * The response of the Zerion API to a request for a list of tokens.
 */
export type ZerionApiFungiblesResponse = {
    /**
     * - The tokens.
     */
    data: ZerionApiFungible[];
};
