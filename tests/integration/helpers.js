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
// Shared helpers of the integration tests in module.test.js.

import WDK from '@tetherto/wdk'
import WalletManagerEvm from '@tetherto/wdk-wallet-evm'

import ZerionProtocol from '../../index.js'

// Networks covered by the live tests: a public RPC (override with RPC_<CHAIN>)
// and the USD₮ deployment each quote buys with the native asset. Polygon is a
// known gap: ethers reads Polygon fees from the Polygon gas station, which
// blocks automated requests, so the wallet cannot quote the transaction.
export const LIVE_NETWORKS = {
  ethereum: { rpc: 'https://ethereum-rpc.publicnode.com', usdt: '0xdac17f958d2ee523a2206206994597c13d831ec7' },
  base: { rpc: 'https://mainnet.base.org', usdt: '0xfde4c96c8593536e31f229ea8f37b2ada2699bb2' },
  arbitrum: { rpc: 'https://arb1.arbitrum.io/rpc', usdt: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9' },
  optimism: { rpc: 'https://mainnet.optimism.io', usdt: '0x94b008aa00579c1307b0ef2c499ad98a8ce58e58' },
  'binance-smart-chain': { rpc: 'https://bsc-dataseed.binance.org', usdt: '0x55d398326f99059ff775485246999027b3197955' },
  avalanche: { rpc: 'https://api.avax.network/ext/bc/C/rpc', usdt: '0x9702230a8ea53601f5cd2dc00fdbc13d4df4a8c7' }
}

export function rpcFor (chain) {
  const key = `RPC_${chain.toUpperCase().replaceAll('-', '_')}`

  return process.env[key] ?? LIVE_NETWORKS[chain]?.rpc
}

// Sends a JSON-RPC request to the public (or RPC_<CHAIN>) endpoint of the chain.
export async function rpc (chain, method, params) {
  const response = await fetch(rpcFor(chain), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  })

  const { result, error } = await response.json()

  if (error) throw new Error(`${method}: ${error.message}`)

  return result
}

// Finds a recent successful and a recent reverted transaction on the chain,
// so status lookups run against real receipts without hard-coded hashes.
export async function findRecentTransactions (chain) {
  const latest = BigInt(await rpc(chain, 'eth_blockNumber', []))

  let succeeded, reverted

  for (let block = latest - 5n; block > latest - 60n && !(succeeded && reverted); block--) {
    const receipts = await rpc(chain, 'eth_getBlockReceipts', [`0x${block.toString(16)}`])

    succeeded ??= receipts.find(receipt => receipt.status === '0x1')
    reverted ??= receipts.find(receipt => receipt.status === '0x0')
  }

  return { succeeded, reverted }
}

// Returns the address of a fresh random wallet, which holds no funds.
export function emptyAddress (chain) {
  return new WDK(WDK.getRandomSeedPhrase())
    .registerWallet(chain, WalletManagerEvm, { provider: rpcFor(chain) })
    .getAccount(chain, 0)
    .then(account => account.getAddress())
}

// Registers the module in WDK Core with a real EVM wallet and returns account 0
// together with its swidge protocol.
export async function createSwidge ({ seed, chain, apiKey }) {
  const wdk = new WDK(seed)
    .registerWallet(chain, WalletManagerEvm, { provider: rpcFor(chain) })
    .registerProtocol(chain, 'zerion', ZerionProtocol, { apiKey })

  const account = await wdk.getAccount(chain, 0)

  return { account, zerion: account.getSwidgeProtocol('zerion') }
}

// Polls getSwidgeStatus until the operation leaves 'pending' (or, when
// 'pending' is expected, until the first status is known).
export async function waitForStatus (zerion, id, expected) {
  for (let attempt = 0; attempt < 40; attempt++) {
    let status

    try {
      ({ status } = await zerion.getSwidgeStatus(id))
    } catch (err) {
      // A node can miss a transaction for a few seconds after the broadcast.
      if (err?.name !== 'NoSuchElementError' || attempt >= 10) throw err

      await new Promise(resolve => setTimeout(resolve, 3_000))
      continue
    }

    if (status !== 'pending' || expected === 'pending') return status

    await new Promise(resolve => setTimeout(resolve, 3_000))
  }

  return 'pending'
}
