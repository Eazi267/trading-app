import { AlertCircle, CheckCircle2 } from 'lucide-react'

// Stage 47: at the top of a client's Overview, what is waiting on THIS client, each item jumping to the tab that
// deals with it. Items with a zero count are left out; if nothing is waiting it says so.
export default function AttentionStrip({ items, onGo }) {
  const shown = items.filter((i) => i.count > 0)
  if (shown.length === 0) {
    return <div className="cd-attn cd-attn-clear"><CheckCircle2 size={15} /> Nothing is waiting on this client.</div>
  }
  return (
    <div className="cd-attn" role="group" aria-label="Waiting on this client">
      <span className="cd-attn-lead"><AlertCircle size={15} /> Waiting</span>
      {shown.map((i) => (
        <button key={i.key} type="button" className="cd-attn-chip" onClick={() => onGo(i.tab)}>
          <b>{i.count}</b> {i.count === 1 ? i.one : i.many}
        </button>
      ))}
    </div>
  )
}
