import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'

// One question that opens to show its answer. Used on the Help centre page and inside the Support page's
// "these answers may already solve it" box, so both look and behave the same.
// Answers keep the admin's line breaks (white-space: pre-line) but are plain text, never HTML.
export default function FaqItem({ qa, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const panelId = useId()
  return (
    <div className="hc-item">
      <button type="button" className="hc-q" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={panelId}>
        <span>{qa.question}</span>
        <ChevronDown size={16} className={'hc-chev' + (open ? ' on' : '')} />
      </button>
      {open && <p id={panelId} className="hc-a">{qa.answer}</p>}
    </div>
  )
}
