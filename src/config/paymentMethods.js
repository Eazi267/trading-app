// Real blockchain network names for each crypto method — used as a
// secondary "which chain" selector once a client picks a crypto
// method on deposit or withdrawal. Metadata only, same as the method
// itself: this never generates or displays a receiving address (see
// SettingsContext's depositMethods comment for why), it just records
// which network the client says they're using, for the admin's own
// reconciliation and for whichever real verification provider gets
// connected later (see src/services/blockchainVerification.js).
export const CRYPTO_CHAINS = {
  // Stage 58: BEP20 is listed first (and so pre-selected). The admin can change the order in Business Settings > Deposit setup.
  usdt: ['BEP20 (BSC)', 'TRC20 (Tron)', 'ERC20 (Ethereum)', 'Polygon', 'Solana', 'Arbitrum One', 'Avalanche C-Chain'],
  btc: ['Bitcoin Network', 'Lightning Network']
}

export const METHOD_LABELS = { usdt: 'USDT', btc: 'BTC', bank: 'Bank' }

// The networks of one crypto method in the order the admin chose (Stage 58), or null for a method that has no networks
// (bank). `order` is settings.depositNetworkOrder, shaped { usdt: ['BEP20 (BSC)', ...] }. Names the admin saved that no
// longer exist are ignored, and any built-in network missing from the saved list goes to the end, so a newly added network
// can never disappear from the pickers.
export function orderedChains(method, order) {
  const base = CRYPTO_CHAINS[method]
  if (!base) return null
  const saved = Array.isArray(order?.[method]) ? order[method] : []
  const head = saved.filter((name, i) => base.includes(name) && saved.indexOf(name) === i)
  return [...head, ...base.filter((name) => !head.includes(name))]
}
