import ZerionProtocol, {
  ISwidgeProtocol,
  ZerionApiClient,
  ZerionApiError,
  ZerionErrorReason,
  ZerionProtocol as NamedZerionProtocol,
  ZerionQuoteError,
  NO_ROUTE_FOUND,
  toProviderErrorReason,
  toSwidgeErrorReason,
  type ZerionApiChainsResponse,
  type ZerionApiClientConfig,
  type ZerionApiErrorDetails,
  type ZerionApiFungibleResponse,
  type ZerionApiFungiblesResponse,
  type ZerionApiQuote,
  type ZerionApiQuotesResponse,
  type ZerionCustomClientConfig,
  type ZerionProtocolConfig,
  type ZerionProtocolSettings,
  type ZerionQuoteErrorDetails,
  type ZerionSwidgeConfig,
  type ZerionSwidgeOptions,
  type ZerionSwidgeStatusOptions,
  type ZerionSwidgeStatusResult,
  type ZerionSwidgeSupportedChain,
  type ZerionSwidgeSupportedToken,
  type ZerionSwidgeSupportedTokensOptions
} from 'wdk-protocol-swidge-zerion'

import { ProviderError, SwidgeError } from '@tetherto/wdk-wallet/protocols'

// The parent errors and types are importable from this package.
import {
  AccountRequiredError,
  BridgeError,
  DisposalError,
  InvalidTokenError,
  MaximumFeeExceededError,
  NoSuchElementError,
  ProviderError as ReExportedProviderError,
  ProviderRequiredError,
  ReadOnlyAccountRequiredError,
  SwapError,
  SwidgeError as ReExportedSwidgeError,
  SwidgeErrorReason,
  SwidgeProtocol,
  ValueError,
  type EvmErc4337WalletNativeCoinsConfig,
  type EvmErc4337WalletPaymasterTokenConfig,
  type EvmErc4337WalletSponsorshipPolicyConfig,
  type IWalletAccount,
  type IWalletAccountReadOnly,
  type SwidgeCommonOptions,
  type SwidgeExactInOptions,
  type SwidgeExactOutOptions,
  type SwidgeFeeType,
  type SwidgeStatus,
  type SwapOptions,
  type SwapResult,
  type BridgeOptions,
  type BridgeResult,
  type ZerionProtocolSpecificConfig
} from 'wdk-protocol-swidge-zerion'

// Every other public type, so that each declaration is checked through use.
import type {
  SwidgeFee,
  SwidgeOptions,
  SwidgeProtocolConfig,
  SwidgeQuote,
  SwidgeResult,
  SwidgeStatusOptions,
  SwidgeStatusResult,
  SwidgeSupportedChain,
  SwidgeSupportedToken,
  SwidgeSupportedTokensOptions,
  SwidgeTransaction,
  ZerionApiAmount,
  ZerionApiChain,
  ZerionApiChainAttributes,
  ZerionApiChainRelationship,
  ZerionApiEvmTransaction,
  ZerionApiFee,
  ZerionApiFungible,
  ZerionApiFungibleAttributes,
  ZerionApiImplementation,
  ZerionApiMarketData,
  ZerionApiQuoteAttributes,
  ZerionApiQuoteError,
  ZerionApiQuoteRelationships,
  ZerionApiResourceReference,
  ZerionApiTransaction
} from 'wdk-protocol-swidge-zerion'

declare const protocol: ZerionProtocol

type IsAny<T> = 0 extends (1 & T) ? true : false
type IsEqual<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
type SwidgeExecutionConfig = NonNullable<Parameters<ZerionProtocol['swidge']>[1]>

const swidgeExecutionConfigIsNotAny: IsAny<SwidgeExecutionConfig> = false
const swidgeExecutionConfigIsZerionSwidgeConfig: IsEqual<SwidgeExecutionConfig, ZerionSwidgeConfig> = true

// The inherited swap() and bridge() take and return the re-exported types.
const swapOptionsAreSwapOptions: IsEqual<Parameters<ZerionProtocol['swap']>[0], SwapOptions> = true
const swapResultIsSwapResult: IsEqual<Awaited<ReturnType<ZerionProtocol['swap']>>, SwapResult> = true
const bridgeOptionsAreBridgeOptions: IsEqual<Parameters<ZerionProtocol['bridge']>[0], BridgeOptions> = true
const bridgeResultIsBridgeResult: IsEqual<Awaited<ReturnType<ZerionProtocol['bridge']>>, BridgeResult> = true

// The class is available under both the default and the named export.
const sameClass: typeof ZerionProtocol = NamedZerionProtocol

// The protocol satisfies the wdk swidge interface.
const asInterface: ISwidgeProtocol = protocol

const options = {
  fromToken: 'eth',
  toToken: 'usdc',
  fromTokenAmount: 1n,
  minAmountOut: 1n
} satisfies ZerionSwidgeOptions

// A configuration with an API key and the options of the client that the protocol creates.
const config = {
  apiKey: 'zk_test',
  timeoutMs: 1_000,
  maxRetries: 1,
  retryDelayMs: 100,
  slippagePercent: 1,
  currency: 'usd',
  approvalPollIntervalMs: 1_000,
  approvalTimeoutMs: 60_000,
  maxNetworkFeeBps: 100n,
  maxProtocolFeeBps: 100
} satisfies ZerionProtocolConfig

const clientConfig = { apiKey: 'zk_test', timeoutMs: 1_000 } satisfies ZerionApiClientConfig
const client = new ZerionApiClient(clientConfig)

// A configuration with a Zerion API client of its own.
const customClientConfig = { client, slippagePercent: 0.5, maxNetworkFeeBps: 50 } satisfies ZerionProtocolConfig
const customClient: ZerionCustomClientConfig = { client }
const settings: ZerionProtocolSettings = { currency: 'eur', approvalTimeoutMs: 1_000 }

// A configuration needs an API key or a client.
// @ts-expect-error - neither `apiKey` nor `client`
const missingCredentials: ZerionProtocolConfig = { slippagePercent: 1 }

// The client requires its configuration and an API key.
// @ts-expect-error - no configuration
const clientWithoutConfig = new ZerionApiClient()

const discoveryProtocol = new ZerionProtocol(undefined, customClientConfig)
declare const readOnlyAccount: IWalletAccountReadOnly
declare const account: IWalletAccount
const readOnlyProtocol = new ZerionProtocol(readOnlyAccount, config)
const writableProtocol = new ZerionProtocol(account, { ...settings, ...customClient })

declare const failure: unknown

if (failure instanceof ZerionApiError) {
  const provider: ProviderError = failure
  const code: string = failure.code
  const status: number = failure.status
  const details: ZerionApiErrorDetails = failure.details
  const body: unknown = failure.details.body

  void provider
  void code
  void status
  void details
  void body
}

if (failure instanceof ZerionQuoteError) {
  const swidge: SwidgeError = failure
  const hint: string | undefined = failure.hint
  const code: string | undefined = failure.code

  void swidge
  void hint
  void code
}

const quoteErrorDetails = { reason: NO_ROUTE_FOUND, code: 'not_enough_input_asset_balance', hint: 'topup' } satisfies ZerionQuoteErrorDetails
const quoteError = new ZerionQuoteError('No route.', quoteErrorDetails)
const apiError = new ZerionApiError('NETWORK_ERROR', 'Unreachable.', 0, { url: 'https://api.zerion.io/v1/chains/' })

const reason: string = toSwidgeErrorReason('no_routes')
const noRoute: 'NO_ROUTE_FOUND' = NO_ROUTE_FOUND
const providerReason: string = toProviderErrorReason(401)

// The reasons of the module are literal types, and the object is read-only.
const chainMismatch: 'CHAIN_MISMATCH' = ZerionErrorReason.CHAIN_MISMATCH
const sameNoRoute: typeof NO_ROUTE_FOUND = ZerionErrorReason.NO_ROUTE_FOUND
// @ts-expect-error - the reasons are read-only
ZerionErrorReason.REVERTED = 'OTHER'

const statusOptions = { fromChain: 'ethereum', toChain: 'base' } satisfies ZerionSwidgeStatusOptions
const tokensOptions = { fromChain: 'ethereum' } satisfies ZerionSwidgeSupportedTokensOptions

async function discovery (): Promise<void> {
  const status: ZerionSwidgeStatusResult = await protocol.getSwidgeStatus('0x' + '00'.repeat(32), statusOptions)
  const chains: ZerionSwidgeSupportedChain[] = await protocol.getSupportedChains()
  const tokens: ZerionSwidgeSupportedToken[] = await protocol.getSupportedTokens(tokensOptions)

  void status
  void chains
  void tokens
}

// The client returns the typed payloads of the Zerion API.
async function rawApi (): Promise<void> {
  const quotes: ZerionApiQuotesResponse = await client.getSwapQuotes({
    from: '0x0000000000000000000000000000000000000001',
    to: '0x0000000000000000000000000000000000000001',
    inputChainId: 'ethereum',
    inputFungibleId: 'eth',
    amount: '0.001',
    outputFungibleId: 'usdc',
    slippagePercent: '0.5'
  })
  const best: ZerionApiQuote | undefined = quotes.data[0]
  const minimum: string | undefined = best?.attributes.minimum_output_amount.quantity
  const swapTo: string | undefined = best?.attributes.transaction_swap?.evm?.to
  const outputChain: string | undefined = best?.relationships.output_chain.data.id
  const chains: ZerionApiChainsResponse = await client.getChains()
  const trading: boolean | undefined = chains.data[0]?.attributes.flags.supports_trading
  const bridgeable: ZerionApiFungiblesResponse = await client.getSwapFungibles({ direction: 'input' })
  const listed: ZerionApiFungiblesResponse = await client.listFungibles({ implementationChainId: 'base', pageSize: 10 })
  const fungible: ZerionApiFungibleResponse = await client.getFungible('eth')
  const native: ZerionApiFungibleResponse = await client.getFungibleByImplementation('base')
  const address: string | null | undefined = fungible.data.attributes.implementations[0]?.address
  const price: number | null | undefined = native.data.attributes.market_data?.price

  void [minimum, swapTo, outputChain, trading, bridgeable, listed, address, price]
}

void discovery
void rawApi
void noRoute
void providerReason

// The execution configuration of a call takes the fee caps and the fee payment mode of an ERC-4337 account.
const sponsored = { maxNetworkFeeBps: 100, isSponsored: true } satisfies ZerionSwidgeConfig
const paymasterToken: Partial<EvmErc4337WalletPaymasterTokenConfig> = { paymasterToken: { address: '0x0000000000000000000000000000000000000002' } }
const sponsorship: Partial<EvmErc4337WalletSponsorshipPolicyConfig> = { isSponsored: true, sponsorshipPolicyId: 'policy' }
const nativeCoins: Partial<EvmErc4337WalletNativeCoinsConfig> = { useNativeCoins: true, transactionMaxFee: 1n }

void protocol.quoteSwidge(options)
void protocol.swidge(options, { maxNetworkFeeBps: 100, isSponsored: true })
void protocol.swidge(options, { maxNetworkFeeBps: config.maxNetworkFeeBps, ...paymasterToken })
void protocol.swidge(options, { maxProtocolFeeBps: undefined, ...nativeCoins })
void protocol.swidge(options, sponsored)
// @ts-expect-error - the fee payment mode of an ERC-4337 account is one of its modes, not an arbitrary option
void protocol.swidge(options, { unknownOption: true })
void protocol.getSwidgeStatus('0x' + '00'.repeat(32))
void protocol.getSupportedChains()
void protocol.getSupportedTokens({ fromChain: 'ethereum' })
void swidgeExecutionConfigIsNotAny
void swidgeExecutionConfigIsZerionSwidgeConfig
void sameClass
void asInterface
void reason
void client

const reExportedErrors: Array<new (...args: never[]) => Error> = [
  AccountRequiredError,
  BridgeError,
  DisposalError,
  InvalidTokenError,
  MaximumFeeExceededError,
  NoSuchElementError,
  ProviderRequiredError,
  ReadOnlyAccountRequiredError,
  SwapError,
  ValueError
]

const sameProviderError: typeof ProviderError = ReExportedProviderError
const sameSwidgeError: typeof SwidgeError = ReExportedSwidgeError
const parentClass: typeof SwidgeProtocol = SwidgeProtocol
const insufficientBalance: string = SwidgeErrorReason.INSUFFICIENT_BALANCE

const networkFeeType: SwidgeFeeType = 'network'
const pendingStatus: SwidgeStatus = 'pending'
const specificConfig: ZerionProtocolSpecificConfig = { apiKey: 'dummy-api-key' }
const specificClientConfig: ZerionProtocolSpecificConfig = { client }

declare const exactInOptions: SwidgeCommonOptions & SwidgeExactInOptions
declare const exactOutOptions: SwidgeCommonOptions & SwidgeExactOutOptions

void [reExportedErrors, sameProviderError, sameSwidgeError, parentClass, insufficientBalance, networkFeeType, pendingStatus, specificConfig, specificClientConfig, exactInOptions, exactOutOptions]
void [missingCredentials, clientWithoutConfig, discoveryProtocol, readOnlyProtocol, writableProtocol, quoteError, apiError, chainMismatch, sameNoRoute, sponsorship]

// With skipLibCheck, a name that a declaration of this package fails to resolve silently becomes `any`. None of the
// public types, and none of the parameter and return types of the public members, may be `any`.
type NotAny<T> = IsAny<T> extends true ? never : true
type ApiReturn<K extends keyof ZerionApiClient> = ZerionApiClient[K] extends (...args: never[]) => Promise<infer R> ? R : never

function notAny<T> (value: NotAny<T>): true {
  return value
}

const publicTypesAreNotAny: true[] = [
  notAny<IWalletAccount>(true),
  notAny<IWalletAccountReadOnly>(true),
  notAny<SwidgeProtocolConfig>(true),
  notAny<SwidgeOptions>(true),
  notAny<SwidgeQuote>(true),
  notAny<SwidgeResult>(true),
  notAny<SwidgeFee>(true),
  notAny<SwidgeTransaction>(true),
  notAny<SwidgeStatusOptions>(true),
  notAny<SwidgeStatusResult>(true),
  notAny<SwidgeSupportedChain>(true),
  notAny<SwidgeSupportedToken>(true),
  notAny<SwidgeSupportedTokensOptions>(true),
  notAny<SwidgeStatus>(true),
  notAny<SwidgeFeeType>(true),
  notAny<SwidgeCommonOptions>(true),
  notAny<SwidgeExactInOptions>(true),
  notAny<SwidgeExactOutOptions>(true),
  notAny<EvmErc4337WalletPaymasterTokenConfig>(true),
  notAny<EvmErc4337WalletSponsorshipPolicyConfig>(true),
  notAny<EvmErc4337WalletNativeCoinsConfig>(true),
  notAny<ZerionProtocolConfig>(true),
  notAny<ZerionProtocolSpecificConfig>(true),
  notAny<ZerionProtocolSettings>(true),
  notAny<ZerionCustomClientConfig>(true),
  notAny<ZerionSwidgeConfig>(true),
  notAny<ZerionSwidgeOptions>(true),
  notAny<ZerionSwidgeStatusOptions>(true),
  notAny<ZerionSwidgeStatusResult>(true),
  notAny<ZerionSwidgeSupportedChain>(true),
  notAny<ZerionSwidgeSupportedToken>(true),
  notAny<ZerionSwidgeSupportedTokensOptions>(true),
  notAny<ZerionApiClientConfig>(true),
  notAny<ZerionApiAmount>(true),
  notAny<ZerionApiResourceReference>(true),
  notAny<ZerionApiFee>(true),
  notAny<ZerionApiEvmTransaction>(true),
  notAny<ZerionApiTransaction>(true),
  notAny<ZerionApiQuoteError>(true),
  notAny<ZerionApiQuoteAttributes>(true),
  notAny<ZerionApiChainRelationship>(true),
  notAny<ZerionApiQuoteRelationships>(true),
  notAny<ZerionApiQuote>(true),
  notAny<ZerionApiQuotesResponse>(true),
  notAny<ZerionApiChainAttributes>(true),
  notAny<ZerionApiChain>(true),
  notAny<ZerionApiChainsResponse>(true),
  notAny<ZerionApiImplementation>(true),
  notAny<ZerionApiMarketData>(true),
  notAny<ZerionApiFungibleAttributes>(true),
  notAny<ZerionApiFungible>(true),
  notAny<ZerionApiFungibleResponse>(true),
  notAny<ZerionApiFungiblesResponse>(true),
  notAny<ZerionApiErrorDetails>(true),
  notAny<ZerionQuoteErrorDetails>(true),
  notAny<typeof ZerionErrorReason>(true),
  notAny<ConstructorParameters<typeof ZerionProtocol>>(true),
  notAny<ConstructorParameters<typeof ZerionApiClient>[0]>(true),
  notAny<ConstructorParameters<typeof ZerionApiError>[3]>(true),
  notAny<ConstructorParameters<typeof ZerionQuoteError>[1]>(true),
  notAny<Parameters<ZerionProtocol['quoteSwidge']>[0]>(true),
  notAny<Awaited<ReturnType<ZerionProtocol['quoteSwidge']>>>(true),
  notAny<Awaited<ReturnType<ZerionProtocol['swidge']>>>(true),
  notAny<Awaited<ReturnType<ZerionProtocol['getSwidgeStatus']>>>(true),
  notAny<Awaited<ReturnType<ZerionProtocol['getSupportedChains']>>>(true),
  notAny<Awaited<ReturnType<ZerionProtocol['getSupportedTokens']>>>(true),
  notAny<Parameters<ZerionApiClient['getSwapQuotes']>[0]>(true),
  notAny<Parameters<ZerionApiClient['getSwapFungibles']>[0]>(true),
  notAny<Parameters<ZerionApiClient['listFungibles']>[0]>(true),
  notAny<ApiReturn<'getSwapQuotes'>>(true),
  notAny<ApiReturn<'getChains'>>(true),
  notAny<ApiReturn<'getSwapFungibles'>>(true),
  notAny<ApiReturn<'listFungibles'>>(true),
  notAny<ApiReturn<'getFungible'>>(true),
  notAny<ApiReturn<'getFungibleByImplementation'>>(true)
]

// The methods return the types of the swidge contract and of the Zerion API.
const quoteReturn: IsEqual<Awaited<ReturnType<ZerionProtocol['quoteSwidge']>>, SwidgeQuote> = true
const swidgeReturn: IsEqual<Awaited<ReturnType<ZerionProtocol['swidge']>>, SwidgeResult> = true
const quotesReturn: IsEqual<ApiReturn<'getSwapQuotes'>, ZerionApiQuotesResponse> = true
const chainsReturn: IsEqual<ApiReturn<'getChains'>, ZerionApiChainsResponse> = true
const swapFungiblesReturn: IsEqual<ApiReturn<'getSwapFungibles'>, ZerionApiFungiblesResponse> = true
const listFungiblesReturn: IsEqual<ApiReturn<'listFungibles'>, ZerionApiFungiblesResponse> = true
const fungibleReturn: IsEqual<ApiReturn<'getFungible'>, ZerionApiFungibleResponse> = true
const implementationReturn: IsEqual<ApiReturn<'getFungibleByImplementation'>, ZerionApiFungibleResponse> = true
const slippageInput: IsEqual<Parameters<ZerionApiClient['getSwapQuotes']>[0]['slippagePercent'], number | string | undefined> = true

// The protected configuration is visible to sub-classes with the Zerion configuration type.
class ConfigReader extends ZerionProtocol {
  read (): ZerionProtocolConfig {
    const settings: ZerionProtocolSettings = this._config

    void settings

    return this._config
  }
}

// @ts-expect-error - the configuration is protected
void protocol._config
// @ts-expect-error - the API client is private
void protocol._client

// A complete quote response: every payload type with each of its properties, required or optional.
const amount: ZerionApiAmount = { quantity: '0.001', value: 3.5, usd_value: 3.5, currency: 'USD' }
const ethReference: ZerionApiResourceReference = { type: 'fungibles', id: 'eth' }
const fee: ZerionApiFee = { amount, fungible: ethReference, included_in_rate: true, percentage: 0.8, base_percentage: 0.8, free: false }
const evmTransaction: ZerionApiEvmTransaction = {
  type: '0x2',
  from: '0x0000000000000000000000000000000000000001',
  to: '0x0000000000000000000000000000000000000002',
  nonce: '0x0',
  chain_id: '0x1',
  gas: '0x5208',
  value: '0x0',
  data: '0x'
}
const transaction: ZerionApiTransaction = { evm: evmTransaction }
const quoteFailure: ZerionApiQuoteError = { code: 'not_enough_input_asset_balance', message: 'Insufficient balance.', hint: 'topup' }
const attributes: ZerionApiQuoteAttributes = {
  input_amount: amount,
  output_amount: amount,
  minimum_output_amount: {},
  slippage_percent: 0.5,
  protocol_fee: fee,
  bridge_fee: fee,
  network_fee: fee,
  transaction_approve: transaction,
  transaction_swap: {},
  error: quoteFailure,
  estimated_time_seconds: 30
}
const chainRelationship: ZerionApiChainRelationship = { data: { type: 'chains', id: 'ethereum' } }
const relationships: ZerionApiQuoteRelationships = { input_chain: chainRelationship, output_chain: chainRelationship }
const quotesResponse: ZerionApiQuotesResponse = { data: [{ type: 'swap_quotes', id: 'quote', attributes, relationships }] }

// @ts-expect-error - the numbers of a Zerion EVM transaction are hex strings
const numericGas: ZerionApiEvmTransaction = { ...evmTransaction, gas: 21000 }
// @ts-expect-error - a quote error always has a hint
const quoteFailureWithoutHint: ZerionApiQuoteError = { code: 'no_routes' }

const chainAttributes: ZerionApiChainAttributes = { name: 'Ethereum', external_id: '0x1', flags: { supports_trading: true } }
const chain: ZerionApiChain = { type: 'chains', id: 'ethereum', attributes: chainAttributes }
const chainsResponse: ZerionApiChainsResponse = { data: [chain, { type: 'chains', id: 'solana', attributes: { name: 'Solana', flags: {} } }] }

const implementation: ZerionApiImplementation = { chain_id: 'ethereum', address: null, decimals: 18 }
const marketData: ZerionApiMarketData = { price: null }
const fungibleAttributes: ZerionApiFungibleAttributes = { name: 'Ethereum', symbol: 'ETH', implementations: [implementation], market_data: marketData }
const fungible: ZerionApiFungible = { type: 'fungibles', id: 'eth', attributes: fungibleAttributes }
const fungibleResponse: ZerionApiFungibleResponse = { data: fungible }
const fungiblesResponse: ZerionApiFungiblesResponse = { data: [fungible, { type: 'fungibles', id: 'usdc', attributes: { implementations: [] } }] }

// @ts-expect-error - a deployment always states its decimals
const implementationWithoutDecimals: ZerionApiImplementation = { chain_id: 'ethereum', address: null }

// The results of the protocol are the types of the swidge contract.
async function results (): Promise<void> {
  const quote: SwidgeQuote = await protocol.quoteSwidge(options)
  const fees: SwidgeFee[] = quote.fees
  const result: SwidgeResult = await protocol.swidge(options)
  const sent: SwidgeTransaction[] = result.transactions
  const chainsList: SwidgeSupportedChain[] = await protocol.getSupportedChains()
  const tokensList: SwidgeSupportedToken[] = await protocol.getSupportedTokens()
  const status: SwidgeStatusResult = await protocol.getSwidgeStatus('0x' + '00'.repeat(32), {} satisfies SwidgeStatusOptions)
  const tokenFilters: SwidgeSupportedTokensOptions = { toChain: 'base' }
  const baseOptions: SwidgeOptions = options
  const caps: SwidgeProtocolConfig = { maxNetworkFeeBps: 1n }

  // @ts-expect-error - the read-only configuration of a protocol has no fee payment mode
  const capsWithPaymaster: SwidgeProtocolConfig = { isSponsored: true }

  void [fees, sent, chainsList, tokensList, status, tokenFilters, baseOptions, caps, capsWithPaymaster]
}

// The constructor takes no account, a read-only account or an account, and rejects anything else.
// @ts-expect-error - an account must be a wallet account
const invalidAccount = new ZerionProtocol('0x0000000000000000000000000000000000000001', config)
// @ts-expect-error - the fee caps are numbers or bigints
const invalidCap = new ZerionProtocol(undefined, { apiKey: 'zk_test', maxNetworkFeeBps: '100' })

void results
void [publicTypesAreNotAny, quoteReturn, swidgeReturn, quotesReturn, chainsReturn, swapFungiblesReturn, listFungiblesReturn, fungibleReturn, implementationReturn, slippageInput, ConfigReader]
void [quotesResponse, numericGas, quoteFailureWithoutHint, chainsResponse, fungibleResponse, fungiblesResponse, implementationWithoutDecimals, invalidAccount, invalidCap]
