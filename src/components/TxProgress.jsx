import { Check, X as XIcon } from 'lucide-react'
import { lifecycleLine, txSteps, progressText } from '../utils/txView.js'

// Stage 62: how a deposit, withdrawal or fee payment is drawn while it moves through the formal flow
//   awaiting proof (a withdrawal: awaiting payout)  ->  processing  ->  successful
// TxLine  = the small three-dot line for rows and lists.
// TxTrack = the full vertical track for a detail screen, with times, the admin's status message and the update log.
// Both read the same helpers (utils/txView.js), so they can never disagree. `tr` translates the words on client pages.

const stamp = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '')

// The admin's status message: "Awaiting blockchain confirmation", a small "2/16" chip and a thin bar when there is a counter.
export function TxMessage({ progress, tr = (x) => x, compact = false }) {
  if (!progress || !progress.label) return null
  const has = progress.total != null && progress.total > 0
  const cur = Number(progress.current ?? 0)
  const pct = has ? Math.max(0, Math.min(100, Math.round((cur / progress.total) * 100))) : 0
  return (
    <div className={'lc-note' + (compact ? ' lc-note-sm' : '')} data-testid="tx-message">
      <div className="lc-note-row">
        <span className="lc-note-text">{tr(progress.label)}</span>
        {has && <b className="lc-count mono" data-testid="tx-counter">{cur}/{progress.total}</b>}
      </div>
      {has && (
        <span className="lc-bar" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={cur} aria-label={progressText({ progress })}>
          <i style={{ width: pct + '%' }} />
        </span>
      )}
      {!compact && progress.updatedAt && <span className="lc-note-time">{tr('Updated')} {stamp(progress.updatedAt)}</span>}
    </div>
  )
}

export function TxLine({ t, tr = (x) => x, showMessage = true, className = '' }) {
  const line = lifecycleLine(t)
  if (!line) return null
  const now = line.find((x) => x.state === 'current') || line[line.length - 1]
  return (
    <div className={'lc ' + className} data-testid="tx-line" data-stage={now.key}>
      <ol className="lc-line" aria-label={tr('Progress') + ': ' + tr(now.label)}>
        {line.map((s) => (
          <li key={s.key} className={'lc-node ' + s.state} aria-current={s.state === 'current' ? 'step' : undefined}>
            <i className="lc-dot" aria-hidden="true" />
            <span className="lc-name">{tr(s.label)}</span>
          </li>
        ))}
      </ol>
      {showMessage && t.status === 'pending' && t.progress && <TxMessage progress={t.progress} tr={tr} compact />}
    </div>
  )
}

export function TxTrack({ t, tr = (x) => x, className = '', showLog = true }) {
  const steps = txSteps(t)
  const log = Array.isArray(t.details?.progressLog) ? [...t.details.progressLog].reverse() : []
  return (
    <>
      <ol className={'bb-steps ' + className} aria-label={tr('Progress')} data-testid="tx-track">
        {steps.map((st, i) => (
          <li key={i} className={'bb-step ' + st.state}>
            <span className="bb-dot" aria-hidden="true">{st.state === 'done' ? <Check size={11} /> : st.state === 'bad' ? <XIcon size={11} /> : null}</span>
            <span className="bb-step-label">{tr(st.label)}</span>
            {st.at && <span className="bb-step-time">{stamp(st.at)}</span>}
            {st.progress && <div className="bb-step-extra"><TxMessage progress={st.progress} tr={tr} /></div>}
          </li>
        ))}
      </ol>
      {showLog && t.status === 'pending' && log.length > 1 && (
        <details className="lc-log" data-testid="tx-log">
          <summary>{tr('Earlier updates')} ({log.length - 1})</summary>
          <ul>
            {log.slice(1).map((x, i) => (
              <li key={i}><span>{x.label}{x.total ? ` ${x.current ?? 0}/${x.total}` : ''}</span><time dateTime={x.at}>{stamp(x.at)}</time></li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}
