// Stage 58: the order the crypto networks are listed in (Business Settings > Deposit setup).
// Shape: { usdt: ['BEP20 (BSC)', 'TRC20 (Tron)', ...], btc: [...] }. It only decides what is listed first and pre-selected,
// so it never touches money: all that is checked is that the value is a small, plain list of names.
const METHODS = ['usdt', 'btc']
const MAX_NETWORKS = 20
const MAX_NAME = 40

export function checkNetworkOrder(value) {
  if (value === null || value === undefined) return { value: {} }
  if (typeof value !== 'object' || Array.isArray(value)) return { error: 'The network order must be a list per coin (USDT, BTC).' }
  const out = {}
  for (const [method, list] of Object.entries(value)) {
    if (!METHODS.includes(method)) return { error: `"${method}" is not a coin with networks.` }
    if (!Array.isArray(list) || list.length > MAX_NETWORKS) return { error: `The ${method.toUpperCase()} network order must be a list of at most ${MAX_NETWORKS} names.` }
    const names = []
    for (const raw of list) {
      if (typeof raw !== 'string') return { error: 'Network names must be text.' }
      const name = raw.trim()
      if (!name || name.length > MAX_NAME) return { error: `A network name must be 1 to ${MAX_NAME} characters.` }
      if (!names.includes(name)) names.push(name)
    }
    out[method] = names
  }
  return { value: out }
}
