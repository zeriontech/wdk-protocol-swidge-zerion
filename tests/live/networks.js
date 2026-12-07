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

'use strict'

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
