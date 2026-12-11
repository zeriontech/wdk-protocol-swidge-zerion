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
    constructor(account?: undefined, config?: ZerionProtocolConfig);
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
    constructor(account: IWalletAccountReadOnly, config?: ZerionProtocolConfig);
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
    constructor(account: IWalletAccount, config?: ZerionProtocolConfig);
    /**
     * The Zerion protocol configuration.
     *
     * @protected
     * @type {ZerionProtocolConfig}
     */
    protected _config: ZerionProtocolConfig;
    /** @private */
    private _client;
    /** @private */
    private _provider;
    /** @private */
    private _chainsPromise;
    /** @private */
    private _providerChainIdPromise;
    /** @private */
    private _fungibles;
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
    quoteSwidge(options: ZerionSwidgeOptions): Promise<SwidgeQuote>;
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
    swidge(options: ZerionSwidgeOptions, config?: ZerionSwidgeConfig): Promise<SwidgeResult>;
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
    getSwidgeStatus(id: string, options?: ZerionSwidgeStatusOptions): Promise<ZerionSwidgeStatusResult>;
    /**
     * Retrieves the chains supported by the provider for swidge operations.
     *
     * These are the chains on which Zerion supports trading. The native coin symbols of common chains are built in; the
     * others are looked up through the Zerion API.
     *
     * @returns {Promise<ZerionSwidgeSupportedChain[]>} The supported chains.
     * @throws {ProviderError} If the Zerion API fails to return the chains or the native coin of a chain.
     */
    getSupportedChains(): Promise<ZerionSwidgeSupportedChain[]>;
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
    getSupportedTokens(options?: ZerionSwidgeSupportedTokensOptions): Promise<ZerionSwidgeSupportedToken[]>;
    /** @private */
    private _mapSupportedTokens;
    /** @private */
    private _assertWritableAccount;
    /** @private */
    private _getTransaction;
    /** @private */
    private _waitForApproval;
    /** @private */
    private _getChains;
    /** @private */
    private _getProviderChainId;
    /** @private */
    private _getAccountChainId;
    /** @private */
    private _getAccountChain;
    /** @private */
    private _assertProviderChain;
    /** @private */
    private _findChain;
    /** @private */
    private _normalizeChain;
    /** @private */
    private _getFungible;
    /** @private */
    private _getNativeToken;
    /** @private */
    private _lookupToken;
    /** @private */
    private _resolveToken;
    /** @private */
    private _resolveFungible;
    /** @private */
    private _buildQuoteRequest;
    /** @private */
    private _selectQuote;
    /** @private */
    private _prepareQuote;
    /** @private */
    private _resolvePaymasterToken;
    /** @private */
    private _getUsdPrice;
    /** @private */
    private _quoteWithWallet;
    /** @private */
    private _toTransaction;
    /** @private */
    private _toApproval;
    /** @private */
    private _assertSwapValue;
    /** @private */
    private _mapQuote;
    /** @private */
    private _mapFees;
    /** @private */
    private _resolveFeeToken;
    /** @private */
    private _inputUsd;
    /** @private */
    private _enforceProtocolFeeCap;
    /** @private */
    private _enforceNetworkFeeCap;
}
export type IWalletAccount = import("@tetherto/wdk-wallet").IWalletAccount;
export type IWalletAccountReadOnly = import("@tetherto/wdk-wallet").IWalletAccountReadOnly;
export type SwidgeProtocolConfig = import("@tetherto/wdk-wallet/protocols").SwidgeProtocolConfig;
export type SwidgeOptions = import("@tetherto/wdk-wallet/protocols").SwidgeOptions;
export type SwidgeQuote = import("@tetherto/wdk-wallet/protocols").SwidgeQuote;
export type SwidgeResult = import("@tetherto/wdk-wallet/protocols").SwidgeResult;
export type SwidgeFee = import("@tetherto/wdk-wallet/protocols").SwidgeFee;
export type SwidgeTransaction = import("@tetherto/wdk-wallet/protocols").SwidgeTransaction;
export type SwidgeStatusOptions = import("@tetherto/wdk-wallet/protocols").SwidgeStatusOptions;
export type SwidgeStatusResult = import("@tetherto/wdk-wallet/protocols").SwidgeStatusResult;
export type SwidgeSupportedChain = import("@tetherto/wdk-wallet/protocols").SwidgeSupportedChain;
export type SwidgeSupportedToken = import("@tetherto/wdk-wallet/protocols").SwidgeSupportedToken;
export type SwidgeSupportedTokensOptions = import("@tetherto/wdk-wallet/protocols").SwidgeSupportedTokensOptions;
export type EvmErc4337WalletPaymasterTokenConfig = import("@tetherto/wdk-wallet-evm-erc-4337").EvmErc4337WalletPaymasterTokenConfig;
export type EvmErc4337WalletSponsorshipPolicyConfig = import("@tetherto/wdk-wallet-evm-erc-4337").EvmErc4337WalletSponsorshipPolicyConfig;
export type EvmErc4337WalletNativeCoinsConfig = import("@tetherto/wdk-wallet-evm-erc-4337").EvmErc4337WalletNativeCoinsConfig;
export type ZerionApiClientConfig = import("./zerion-api-client.js").ZerionApiClientConfig;
/**
 * The settings of a Zerion protocol that do not depend on how it reaches the Zerion API.
 */
export type ZerionProtocolSettings = {
    /**
     * - The maximum slippage in percent, from 0 up to (not including) 100, for the
     * requests that set no `slippage` (default: a slippage that Zerion picks for the pair). The unit differs from the
     * `slippage` option of a request, which is a decimal fraction.
     */
    slippagePercent?: number;
    /**
     * - The currency of the fiat values in the Zerion API responses (default: 'usd').
     */
    currency?: string;
    /**
     * - How often a standard account checks whether its approval is
     * confirmed, in milliseconds (default: 3,000).
     */
    approvalPollIntervalMs?: number;
    /**
     * - How long a standard account waits for its approval to be confirmed, in
     * milliseconds (default: 180,000).
     */
    approvalTimeoutMs?: number;
};
/**
 * The configuration of a Zerion protocol that brings its own Zerion API client.
 */
export type ZerionCustomClientConfig = {
    /**
     * - The Zerion API client to send every request with.
     */
    client: ZerionApiClient;
};
/**
 * The Zerion-specific configuration of a protocol: its settings, plus either an API key (with the options of the
 * client that the protocol creates) or a Zerion API client.
 */
export type ZerionProtocolSpecificConfig = ZerionProtocolSettings & (ZerionApiClientConfig | ZerionCustomClientConfig);
/**
 * The configuration of a Zerion protocol: the fee caps of the swidge protocol plus the Zerion-specific configuration.
 */
export type ZerionProtocolConfig = SwidgeProtocolConfig & ZerionProtocolSpecificConfig;
/**
 * The execution configuration of one `swidge` call: fee caps that replace the configured ones, and, for an ERC-4337
 * account, fee payment settings that the account merges with its own configuration for this call.
 */
export type ZerionSwidgeConfig = SwidgeProtocolConfig & Partial<EvmErc4337WalletPaymasterTokenConfig | EvmErc4337WalletSponsorshipPolicyConfig | EvmErc4337WalletNativeCoinsConfig>;
/**
 * The options of a Zerion swap or bridge: the options of a swidge.
 */
export type ZerionSwidgeOptions = SwidgeOptions;
/**
 * The options of a Zerion swidge status lookup: the chains of the swidge.
 */
export type ZerionSwidgeStatusOptions = SwidgeStatusOptions;
/**
 * The status of a Zerion swidge, with its source transaction.
 */
export type ZerionSwidgeStatusResult = SwidgeStatusResult;
/**
 * A chain on which Zerion supports trading.
 */
export type ZerionSwidgeSupportedChain = SwidgeSupportedChain;
/**
 * A token that a Zerion swap or bridge can use.
 */
export type ZerionSwidgeSupportedToken = SwidgeSupportedToken;
/**
 * The filters of a Zerion token lookup: the chains of a route.
 */
export type ZerionSwidgeSupportedTokensOptions = SwidgeSupportedTokensOptions;
import { SwidgeProtocol } from '@tetherto/wdk-wallet/protocols';
import { ZerionApiClient } from './zerion-api-client.js';
