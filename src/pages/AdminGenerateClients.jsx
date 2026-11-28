import { useCallback, useEffect, useState } from 'react'
import { Users, Sparkles, Trash2, FlaskConical } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useApp } from '../context/AppContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { apiRequest } from '../api/client.js'

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

export default function AdminGenerateClients() {
  const { generateDemoClients, removeDemoClients } = useAuth()
  const { purgeDataForUsers, refreshAll } = useApp()
  const { settings } = useSettings()

  const [count, setCount] = useState(10)
  const [minDeposit, setMinDeposit] = useState(50)
  const [maxDeposit, setMaxDeposit] = useState(30000)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [clearedCount, setClearedCount] = useState(null)
  // The shared client list hides generated demo accounts on purpose, so
  // this page asks the server for its own count.
  const [existingDemoCount, setExistingDemoCount] = useState(0)
  const loadDemoCount = useCallback(async () => {
    const res = await apiRequest('/api/admin/users?includeDemo=1')
    if (res.users) setExistingDemoCount(res.users.filter((u) => u.isDemoGenerated).length)
  }, [])
  useEffect(() => { loadDemoCount() }, [loadDemoCount])

  if (!settings.demoModeEnabled) {
    return (
      <Layout pageTitle="Generate Demo Clients">
        <div className="empty-state">
          <p>Demo mode is turned off for this deployment. Turn it on in Business Settings to use this tool.</p>
        </div>
      </Layout>
    )
  }

  async function handleGenerate() {
    if (busy) return
    setError('')
    setResult(null)
    setClearedCount(null)
    const wanted = parseInt(count, 10)
    if (!wanted || wanted < 1 || wanted > 200) return setError('Enter a number of clients between 1 and 200.')
    setBusy(true) // shows "Generating…" at once, so a slow computer never looks like nothing happened
    try {
      const { summary, error: genError } = await generateDemoClients(wanted, { minBalance: parseFloat(minDeposit) || 50, maxBalance: parseFloat(maxDeposit) || 20000 })
      if (genError) return setError(genError)
      setResult(summary)
      try { await refreshAll?.() } catch { /* the lists refresh on their own shortly anyway */ }
      loadDemoCount()
    } catch (err) {
      setError(`Something went wrong while generating: ${err?.message || 'unknown error'}. Check the server window for details.`)
    } finally {
      setBusy(false)
    }
  }

  async function handleClear() {
    const { removedIds } = await removeDemoClients()
    purgeDataForUsers(removedIds)
    setClearedCount(removedIds.length)
    setResult(null)
    loadDemoCount()
  }

  return (
    <Layout pageTitle="Generate Demo Clients">
      <header className="dz-head">
        <h1 className="dz-title">Generate Demo Clients</h1>
        <div className="dz-muted">Populate the platform with client accounts, deposits and trading sessions for a presentation. Every number still comes from the same calculation the rest of the app uses, not a typed-in balance.</div>
      </header>

      <div className="dz-card rf-campaign eo-note">
        <div className="icon-badge"><FlaskConical size={17} /></div>
        <div>
          <strong>Demo data only</strong>
          <p className="dz-muted" style={{ margin: '2px 0 0' }}>Generated clients are marked as demo accounts, are never included in broadcasts, and can be removed in one click. Real clients are never touched.</p>
        </div>
      </div>

      <div className="dz-grid">
        <div className="dz-main">
          <div className="dz-card">
            <div className="dz-card-head"><h3><Sparkles size={15} className="st-ico" />Generate clients</h3></div>
            {error && <div className="form-error" style={{ marginBottom: 12 }}>{error}</div>}
            <div className="st-form gc-form">
              <label className="st-f">
                <span className="pg-label">Number of clients</span>
                <input className="pg-field" type="number" min="1" max="200" value={count} onChange={(e) => setCount(e.target.value)} />
              </label>
              <label className="st-f">
                <span className="pg-label">Smallest account (USD)</span>
                <input className="pg-field" type="number" value={minDeposit} onChange={(e) => setMinDeposit(e.target.value)} />
              </label>
              <label className="st-f">
                <span className="pg-label">Largest account (USD)</span>
                <input className="pg-field" type="number" value={maxDeposit} onChange={(e) => setMaxDeposit(e.target.value)} />
              </label>
            </div>
            <button type="button" className="btn-primary pg-start-btn" onClick={handleGenerate} disabled={busy}><Sparkles size={14} /> {busy ? 'Generating…' : 'Generate'}</button>
            {result && (
              <div className="gc-result">
                Created {result.count} demo client{result.count === 1 ? '' : 's'} with {formatMoney(result.totalDeposited)} in deposits and {result.sessions} session{result.sessions === 1 ? '' : 's'}.
                <ul className="gc-mix">
                  {result.mix.map((m) => <li key={m.id}><b>{m.count}</b> {m.label}</li>)}
                </ul>
              </div>
            )}
            <p className="dz-muted st-hint">Each client gets a mix of country, phone, verification status, investment tier, balance, and history (deposits, a live or settled session, a withdrawal, or a request waiting for your review). Balances are computed from those records like any real account.</p>
          </div>
        </div>

        <aside className="dz-side">
          <div className="dz-card">
            <div className="dz-card-head"><h3><Users size={15} className="st-ico" />Generated clients ({existingDemoCount})</h3></div>
            {clearedCount !== null && <p className="dz-muted" style={{ marginTop: 0 }}>Removed {clearedCount} generated clients and their data.</p>}
            {existingDemoCount === 0 ? (
              <div className="dz-empty">No generated clients right now.</div>
            ) : (
              <button type="button" className="dz-btn-o" onClick={handleClear}><Trash2 size={14} /> Remove all generated clients</button>
            )}
            <p className="dz-muted st-hint">Only removes accounts created by this tool. Real clients are never affected.</p>
          </div>
        </aside>
      </div>
    </Layout>
  )
}
