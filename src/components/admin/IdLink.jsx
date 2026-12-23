import { Link } from 'react-router-dom'
import CopyButton from '../CopyButton.jsx'

// An ID shown as a link (Stage 47): click it to open the thing it names, with an optional copy button.
// Used wherever a reference such as XM-T-K7R4-M2QX-9 appears on an admin page, so IDs are never dead text.
export default function IdLink({ to, value, copy = false, label }) {
  if (!value) return null
  return (
    <span className="idlink">
      <Link to={to} className="idlink-a mono" title={label || 'Open'}>{value}</Link>
      {copy && <CopyButton value={value} label={`Copy ${value}`} size={12} />}
    </span>
  )
}
