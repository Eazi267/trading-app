import { useState } from 'react'
import { Info } from 'lucide-react'
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip } from 'recharts'
import { Segmented } from './PhoneKit.jsx'

const money = (n) => Number(n).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}`
const tone = (n) => (n > 0 ? 'pnl-up' : n < 0 ? 'pnl-down' : '')
const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 })
const COLORS = ['var(--accent-bright)', 'var(--success)', 'var(--danger)', 'var(--chart-4)', 'var(--chart-5)']

// Phone-only Performance screen. One headline number, a strip of periods, then three tabs
// (Growth / Trades / Activity) so each screen holds one thing. Same data as the desktop page.
export default function PhoneAnalytics({ profit, roi, trade, growth, allocation, activity, activityDays, setActivityDays }) {
  const [tab, setTab] = useState('growth')
  const hasTrades = trade.totalTrades > 0
  const gValues = growth.points.map((p) => p.balance)
  const gLo = Math.min(...gValues), gHi = Math.max(...gValues)
  const gPad = gHi === gLo ? Math.max(1, gHi * 0.05) : (gHi - gLo) * 0.15
  const dayLabel = (ts) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const allocTotal = allocation.reduce((s, a) => s + a.value, 0)

  return (
    <div className="pa">
      <section className="pa-hero">
        <div className="pa-k">Total profit, all time <span className="dz-chip">Settled</span></div>
        <div className={'pa-big mono ' + tone(profit.allTime)}>{signed(profit.allTime)}</div>
        <div className="pa-roi">ROI on deposits <b className={tone(roi)}>{(roi >= 0 ? '+' : '') + roi.toFixed(1)}%</b></div>
        <dl className="pa-periods">
          <div><dt>Today</dt><dd className={'mono ' + tone(profit.today)}>{signed(profit.today)}</dd></div>
          <div><dt>This week</dt><dd className={'mono ' + tone(profit.thisWeek)}>{signed(profit.thisWeek)}</dd></div>
          <div><dt>This month</dt><dd className={'mono ' + tone(profit.thisMonth)}>{signed(profit.thisMonth)}</dd></div>
        </dl>
      </section>

      <Segmented label="Performance sections" value={tab} onChange={setTab} options={[
        { id: 'growth', label: 'Growth' }, { id: 'trades', label: 'Trades' }, { id: 'activity', label: 'Activity' }
      ]} />

      {tab === 'growth' && (
        <section className="pa-sec">
          <h3>Account growth</h3>
          {growth.thin && (
            <div className="pa-note" role="status"><Info size={14} /><span><b>Not enough history yet.</b> The flat line is your current balance and moves as activity is recorded.</span></div>
          )}
          <div className="pa-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={growth.points} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="paFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-bright)" stopOpacity={growth.thin ? 0.12 : 0.34} />
                    <stop offset="100%" stopColor="var(--accent-bright)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 5" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="ts" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={dayLabel} minTickGap={50} tick={{ fontSize: 10.5, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <YAxis domain={[Math.max(0, gLo - gPad), gHi + gPad]} orientation="right" width={44} tick={{ fontSize: 10.5, fill: 'var(--text-muted)' }} tickFormatter={(v) => compact.format(v)} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12.5 }} labelFormatter={dayLabel} formatter={(v) => [money(v), 'Settled balance']} />
                <Area type="stepAfter" dataKey="balance" stroke="var(--accent-bright)" strokeWidth={2} strokeDasharray={growth.thin ? '6 5' : undefined} fill="url(#paFill)" dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {tab === 'trades' && (
        <section className="pa-sec">
          <div className="pa-win">
            <div className="an-ring" style={{ '--p': hasTrades ? trade.winRate : 0 }}><span className="mono">{hasTrades ? trade.winRate.toFixed(0) + '%' : '—'}</span></div>
            <div>
              <b>Win rate</b>
              <small>{hasTrades ? `${trade.winningTrades} win${trade.winningTrades === 1 ? '' : 's'} · ${trade.losingTrades} loss${trade.losingTrades === 1 ? '' : 'es'}` : 'No closed trades yet'}</small>
            </div>
          </div>
          <dl className="pa-rows">
            <div><dt>Total trades</dt><dd className="mono">{trade.totalTrades}</dd></div>
            <div><dt>Average trade</dt><dd className={'mono ' + tone(trade.averageTrade)}>{signed(trade.averageTrade)}</dd></div>
            <div><dt>Largest win</dt><dd className={'mono ' + (trade.largestWin > 0 ? 'pnl-up' : '')}>{money(trade.largestWin)}</dd></div>
            <div><dt>Largest loss</dt><dd className={'mono ' + (trade.largestLoss < 0 ? 'pnl-down' : '')}>{money(trade.largestLoss)}</dd></div>
          </dl>

          <h3>Open exposure</h3>
          {allocation.length === 0 ? <p className="pa-empty">No open positions right now.</p> : (
            <div className="pa-alloc">
              {allocation.map((a, i) => (
                <div key={a.symbol}>
                  <div className="pa-alloc-top"><span><i style={{ background: COLORS[i % COLORS.length] }} />{a.symbol}</span><b className="mono">{money(a.value)}</b></div>
                  <div className="pa-bar"><span style={{ width: `${allocTotal ? Math.max(3, (a.value / allocTotal) * 100) : 0}%`, background: COLORS[i % COLORS.length] }} /></div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'activity' && (
        <section className="pa-sec">
          <div className="pa-ranges">
            {[7, 14, 30, 60].map((d) => (
              <button key={d} type="button" className={activityDays === d ? 'on' : ''} onClick={() => setActivityDays(d)}>{d}d</button>
            ))}
          </div>
          <h3>Trades opened and closed</h3>
          <div className="pa-chart pa-chart-sm">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activity} margin={{ top: 8, right: 0, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="2 5" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={28} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10.5, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={34} />
                <Tooltip contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12.5 }} />
                <Bar dataKey="count" fill="var(--accent-bright)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </div>
  )
}
