import ZerionProtocol, {
  ISwidgeProtocol,
  ZerionApiClient,
  ZerionApiError,
  ZerionProtocol as NamedZerionProtocol,
  ZerionQuoteError,
  NO_ROUTE_FOUND,
  toProviderErrorReason,
  toSwidgeErrorReason,
  type ZerionApiClientConfig,
  type ZerionProtocolConfig,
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
  type SwidgeCommonOptions,
  type SwidgeExactInOptions,
  type SwidgeExactOutOptions,
  type SwidgeFeeType,
  type SwidgeStatus,
  type ZerionProtocolSpecificConfig
} from 'wdk-protocol-swidge-zerion'

declare const protocol: ZerionProtocol

type IsAny<T> = 0 extends (1 & T) ? true : false
type SwidgeExecutionConfig = NonNullable<Parameters<ZerionProtocol['swidge']>[1]>

const swidgeExecutionConfigIsNotAny: IsAny<SwidgeExecutionConfig> = false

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

const config = {
  apiKey: 'zk_test',
  timeoutMs: 1_000,
  maxRetries: 1,
  retryDelayMs: 100,
  approvalPollIntervalMs: 1_000,
  approvalTimeoutMs: 60_000,
  maxNetworkFeeBps: 100n,
  maxProtocolFeeBps: 100
} satisfies ZerionProtocolConfig

declare const failure: unknown

if (failure instanceof ZerionApiError) {
  const provider: ProviderError = failure
  const code: string = failure.code
  const status: number = failure.status

  void provider
  void code
  void status
}

if (failure instanceof ZerionQuoteError) {
  const swidge: SwidgeError = failure
  const hint: string | undefined = failure.hint

  void swidge
  void hint
}

const reason: string = toSwidgeErrorReason('no_routes')
const noRoute: 'NO_ROUTE_FOUND' = NO_ROUTE_FOUND
const providerReason: string | undefined = toProviderErrorReason(401)
const clientConfig = { apiKey: 'zk_test', timeoutMs: 1_000 } satisfies ZerionApiClientConfig
const client = new ZerionApiClient(clientConfig)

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

void discovery
void noRoute
void providerReason

void protocol.quoteSwidge(options)
void protocol.swidge(options, { maxNetworkFeeBps: config.maxNetworkFeeBps, paymasterToken: 'USDT' })
void protocol.getSwidgeStatus('0x' + '00'.repeat(32))
void protocol.getSupportedChains()
void protocol.getSupportedTokens({ fromChain: 'ethereum' })
void swidgeExecutionConfigIsNotAny
void sameClass
void asInterface
void reason
void client

const reExportedErrors: Array<new (...args: any[]) => Error> = [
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

declare const exactInOptions: SwidgeCommonOptions & SwidgeExactInOptions
declare const exactOutOptions: SwidgeCommonOptions & SwidgeExactOutOptions

void [reExportedErrors, sameProviderError, sameSwidgeError, parentClass, insufficientBalance, networkFeeType, pendingStatus, specificConfig, exactInOptions, exactOutOptions]
