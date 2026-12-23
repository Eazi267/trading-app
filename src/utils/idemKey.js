// Duplicate-submit protection, browser side (server side: server/src/middleware/idempotency.js).
//
// One random key per "attempt". The SAME form content gives the SAME key, so a double tap or a retry after
// a dropped connection is recognised by the server and cannot create the request twice. Change anything in the
// form and you get a new key; after a success the key is dropped, so a deliberate second request later is a new one.
//
//   const idem = useIdemKey()
//   const key = idem.keyFor({ type, amount, method })   // call when submitting
//   ... after success: idem.done()
import { useRef } from 'react'

export function newIdemKey() {
  try { if (crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, '') + Math.random().toString(36).slice(2, 8) } catch { /* old browser */ }
  return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join('')
}

export function useIdemKey() {
  const ref = useRef(null) // { sig, key }
  return {
    keyFor(parts) {
      const sig = JSON.stringify(parts)
      if (!ref.current || ref.current.sig !== sig) ref.current = { sig, key: newIdemKey() }
      return ref.current.key
    },
    done() { ref.current = null }
  }
}
