import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, LifeBuoy } from 'lucide-react'
import PublicNav from '../components/PublicNav.jsx'
import PublicFooter from '../components/PublicFooter.jsx'
import Layout from '../components/Layout.jsx'
import FaqItem from '../components/FaqItem.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useLanguage } from '../context/LanguageContext.jsx'
import { effectiveHelpQA } from '../config/helpStandIn.js'

// The Help centre = the FAQ: quick, self-service answers that anyone can read, signed in or not. The admin
// writes every question, groups them by category and can hide any of them (Business Settings > Help centre).
// A personal problem that needs a person goes to the Support page instead, which this page points to.
export default function Help() {
  const { t: tr } = useLanguage()
  const { settings } = useSettings()
  const { currentUser, loading } = useAuth()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')

  const general = tr('General')
  const items = useMemo(
    () => effectiveHelpQA(settings, tr).filter((q) => !q.hidden).map((q) => ({ ...q, group: (q.category || '').trim() || general })),
    [settings.helpQA, settings.helpQAStandIn, general, tr]
  )
  const groups = useMemo(() => [...new Set(items.map((q) => q.group))], [items])

  const needle = query.trim().toLowerCase()
  const shown = items.filter((q) =>
    (!category || q.group === category) &&
    (!needle || q.question.toLowerCase().includes(needle) || q.answer.toLowerCase().includes(needle)))
  const shownGroups = groups.filter((g) => shown.some((q) => q.group === g))

  const title = settings.helpTitle || tr('Help centre')
  const intro = settings.helpIntro || tr('Quick answers to common questions. Cannot find yours? Open a support case and a real person will reply.')

  if (loading) return null

  const body = (
    <>
      <header className="dz-head">
        <h1 className="dz-title">{title}</h1>
        <div className="dz-muted" style={{ whiteSpace: 'pre-line' }}>{intro}</div>
      </header>

      {items.length === 0 ? (
        <div className="dz-card"><div className="dz-empty">{tr('No help articles added yet.')}</div></div>
      ) : (
        <>
          <div className="hc-tools">
            <label className="hc-search">
              <Search size={15} />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Search the help centre')} aria-label={tr('Search the help centre')} />
            </label>
            {groups.length > 1 && (
              <div className="hc-cats" role="group" aria-label={tr('Categories')}>
                <button type="button" className={'hc-cat' + (category === '' ? ' on' : '')} onClick={() => setCategory('')}>{tr('All')}</button>
                {groups.map((g) => (
                  <button key={g} type="button" className={'hc-cat' + (category === g ? ' on' : '')} onClick={() => setCategory(g)}>{g}</button>
                ))}
              </div>
            )}
          </div>

          {shown.length === 0 ? (
            <div className="dz-card"><div className="dz-empty">{tr('No answers match your search.')}</div></div>
          ) : (
            shownGroups.map((g) => (
              <section key={g} className="dz-card hc-group">
                {groups.length > 1 && <div className="dz-card-head"><h3>{g}</h3></div>}
                {shown.filter((q) => q.group === g).map((q) => <FaqItem key={q.id} qa={q} />)}
              </section>
            ))
          )}
        </>
      )}

      <section className="dz-card hc-cta">
        <span className="hc-cta-ico"><LifeBuoy size={20} /></span>
        <div className="hc-cta-txt">
          <strong>{tr('Still need help?')}</strong>
          <span className="dz-muted">{currentUser
            ? tr('Open a support case. A real person replies here and in your notifications.')
            : tr('Log in to open a support case. A real person will reply to you.')}</span>
        </div>
        <Link to={currentUser ? '/support' : '/login'} className="btn-primary hc-cta-btn">{currentUser ? tr('Open a support case') : tr('Log in')}</Link>
      </section>
    </>
  )

  if (currentUser) return <Layout pageTitle={title}>{body}</Layout>
  return (
    <div className="home">
      <PublicNav />
      <div className="u-x50zhpd">{body}</div>
      <PublicFooter />
    </div>
  )
}
