import { useEffect, useState } from 'react'
import { apiRequest } from '../api/client.js'

// Screenshots are not sent with transaction lists (they're large). This
// loads them for ONE transaction when it is actually on screen, and keeps
// them in memory so reopening is instant.
const cache = new Map()

export async function fetchEvidence(txId) {
  if (cache.has(txId)) return cache.get(txId)
  const r = await apiRequest(`/api/transactions/${txId}/evidence`)
  if (r.error) return { proof: [], correction: [], error: r.error }
  cache.set(txId, r)
  return r
}
export function forgetEvidence(txId) { cache.delete(txId) }

export default function EvidenceImages({ txId, kind = 'proof', size = { maxWidth: 110, maxHeight: 90 }, alt = 'Screenshot' }) {
  const [imgs, setImgs] = useState(null)
  useEffect(() => {
    let alive = true
    fetchEvidence(txId).then((r) => { if (alive) setImgs(r[kind] || []) })
    return () => { alive = false }
  }, [txId, kind])
  if (imgs === null) return <span className="dz-muted" style={{ fontSize: 12 }}>Loading screenshots…</span>
  return (
    <>
      {imgs.map((img, i) => (
        <a key={i} href={img} target="_blank" rel="noreferrer" className="file-drop-preview" style={{ margin: 0 }}>
          <img src={img} alt={`${alt} ${i + 1}`} loading="lazy" style={size} />
        </a>
      ))}
    </>
  )
}
