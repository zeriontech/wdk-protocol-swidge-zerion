import { describe, expect, test } from '@jest/globals'

import WDK from '@tetherto/wdk'
import WalletManagerEvm from '@tetherto/wdk-wallet-evm'

import ZerionProtocol from '../index.js'

const DUMMY_SEED = 'cook voyage document eight skate token alien guide drink uncle term abuse'

describe('WDK Core integration', () => {
  test('should register the module and return it from getSwidgeProtocol', async () => {
    const wdk = new WDK(DUMMY_SEED)
      .registerWallet('ethereum', WalletManagerEvm, { provider: 'https://mock-rpc-url.com' })
      .registerProtocol('ethereum', 'zerion', ZerionProtocol, { apiKey: 'zk_test_key' })

    const account = await wdk.getAccount('ethereum', 0)

    expect(account.getSwidgeProtocol('zerion')).toBeInstanceOf(ZerionProtocol)
  })
})
