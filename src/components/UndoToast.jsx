import { useEffect, useState } from 'react'
import { useLanguage } from '../context/LanguageContext.jsx'

// Stage 57 — "Undo" toasts, for HARMLESS actions only.
//
//   showUndo(message, onUndo)          // call after doing the thing; onUndo puts it back
//
// Used for: removing a starred market, marking notifications as read. NEVER for anything that moves money or changes a
// request (deposit, withdrawal, session, wallet): those have their own confirmation and are recorded in the audit log, and a
// quick "Undo" there would only hide what really happened.
//
// One tiny store shared by the whole app; <UndoToastHost /> is mounted once in App.jsx.
let listeners = []
let seq = 0
export function showUndo(message, onUndo, ms = 6000) {
  const toast = { id: ++seq, message, onUndo, ms }
  listeners.forEach((fn) => fn(toast))
  return toast.id
}

export default function UndoToastHost() {
  const { t: tr } = useLanguage()
  const [items, setItems] = useState([])

  useEffect(() => {
    const fn = (toast) => {
      setItems((prev) => [...prev.slice(-1), toast]) // at most two at once
      setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== toast.id)), toast.ms)
    }
    listeners.push(fn)
    return () => { listeners = listeners.filter((x) => x !== fn) }
  }, [])

  if (!items.length) return null
  return (
    <div className="ut-wrap" role="status" aria-live="polite">
      {items.map((it) => (
        <div className="ut" key={it.id}>
          <span>{it.message}</span>
          <button type="button" onClick={() => { it.onUndo?.(); setItems((prev) => prev.filter((x) => x.id !== it.id)) }}>{tr('Undo')}</button>
        </div>
      ))}
    </div>
  )
}
