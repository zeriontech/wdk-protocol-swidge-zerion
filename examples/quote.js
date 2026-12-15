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

// Quotes a same-chain swap and a cross-chain bridge as a read-only wallet.
// Nothing is signed or broadcast.
//
//   ZERION_API_KEY=... LIVE_QUOTE_ADDRESS=0x... node examples/quote.js

import { WalletAccountReadOnlyEvm } from '@tetherto/wdk-wallet-evm'

import ZerionProtocol from 'wdk-protocol-swidge-zerion'

const USDT = '0xdac17f958d2ee523a2206206994597c13d831ec7' // USD₮ on Ethereum
const XAUT = '0x68749665ff8d2d112fa859aa293f07a622782f38' // XAU₮ on Ethereum
const USDT0_ARBITRUM = '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9' // USD₮0 on Arbitrum

// Quote as the wallet that will execute the swidge, so balances and
// allowances are evaluated for the right account.
const address = process.env.LIVE_QUOTE_ADDRESS

if (!address) {
  console.error('Set LIVE_QUOTE_ADDRESS to the wallet address to quote as.')
  process.exit(1)
}

const account = new WalletAccountReadOnlyEvm(address, {
  provider: 'https://ethereum-rpc.publicnode.com'
})

const zerion = new ZerionProtocol(account, { apiKey: process.env.ZERION_API_KEY })

const swap = await zerion.quoteSwidge({
  fromToken: USDT,
  toToken: XAUT,
  fromTokenAmount: 10_000_000n // 10 USD₮
})

console.log(`10 USD₮ -> XAU₮ on Ethereum: ${swap.toTokenAmount} (min ${swap.toTokenAmountMin})`)

for (const fee of swap.fees) {
  console.log(`  ${fee.type} fee: ${fee.amount} ${fee.token}${fee.included ? ' (included in rate)' : ''}`)
}

const bridge = await zerion.quoteSwidge({
  fromToken: USDT,
  toToken: USDT0_ARBITRUM,
  toChain: 'arbitrum',
  fromTokenAmount: 10_000_000n // 10 USD₮
})

console.log(`10 USD₮ Ethereum -> USD₮0 Arbitrum: ${bridge.toTokenAmount} (min ${bridge.toTokenAmountMin}), ~${bridge.estimatedDuration}s`)
