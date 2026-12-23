import { useLanguage } from '../context/LanguageContext.jsx'
import { useEffect, useRef, useState } from 'react'
import CopyButton from '../components/CopyButton.jsx'
import { Link, useSearchParams } from 'react-router-dom'
import { LifeBuoy, Send, Plus, CheckCircle2, RotateCcw, Receipt, ChevronLeft, ChevronRight, ArrowDownCircle, ArrowUpCircle, TrendingUp, Wallet, ShieldCheck, Gift, HelpCircle, Clock, BookOpen } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import FaqItem from '../components/FaqItem.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { useSupport, CASE_CATEGORIES } from '../context/SupportContext.jsx'
import { activeSupportTopics, faqForTopic } from '../config/supportTopics.js'
import { effectiveHelpQA } from '../config/helpStandIn.js'

const TOPIC_ICONS = { deposits: ArrowDownCircle, withdrawals: ArrowUpCircle, investments: TrendingUp, balance: Wallet, account: ShieldCheck, referrals: Gift, other: HelpCircle }

function formatTime(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export default function Support() {
  const { t: tr } = useLanguage()
  const { currentUser } = useAuth()
  const { settings } = useSettings()
  const { myCases, createCase, sendCaseMessage, setCaseStatus, markCaseReadByClient } = useSupport()
  const [searchParams] = useSearchParams()
  const [selectedCaseId, setSelectedCaseId] = useState(null)
  const [showNewCase, setShowNewCase] = useState(myCases.length === 0)
  const [newSubject, setNewSubject] = useState('')
  const [newCategory, setNewCategory] = useState('general')
  const [newBody, setNewBody] = useState('')
  const [topicId, setTopicId] = useState(null) // new-case menu: chosen service
  const [sub, setSub] = useState(null) // new-case menu: chosen problem
  const topics = activeSupportTopics(settings) // set by the admin (Business Settings > Support page)
  const topic = topics.find((t) => t.id === topicId) || null
  const quickAnswers = topic && settings.supportSuggestFaq !== false ? faqForTopic(effectiveHelpQA(settings, tr), topic) : []
  const [newError, setNewError] = useState('')
  const [draft, setDraft] = useState('')
  const [replyError, setReplyError] = useState('')
  const threadRef = useRef(null)
  const [phoneOpen, setPhoneOpen] = useState(Boolean(searchParams.get('case'))) // phone: false = case list, true = conversation

  const selected = myCases.find((c) => c.id === selectedCaseId) || null

  useEffect(() => {
    const caseParam = searchParams.get('case')
    if (caseParam && myCases.some((c) => c.id === caseParam)) {
      setSelectedCaseId(caseParam)
    } else if (!selectedCaseId && myCases.length > 0) {
      setSelectedCaseId(myCases[0].id)
    }
  }, [myCases.length])

  useEffect(() => {
    if (selectedCaseId) {
      markCaseReadByClient(selectedCaseId)
      setShowNewCase(false)
    }
  }, [selectedCaseId, selected?.messages?.length])

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' })
  }, [selected?.messages?.length])

  async function handleCreateCase() {
    const result = await createCase({ subject: newSubject.trim() || (topic && sub ? `${topic.label} — ${sub.label}` : ''), category: newCategory, body: newBody })
    if (result.error) return setNewError(result.error)
    setNewError('')
    setNewSubject('')
    setNewBody('')
    setTopicId(null)
    setSub(null)
    setSelectedCaseId(result.case.id)
  }

  async function handleReply() {
    const result = await sendCaseMessage(selectedCaseId, draft)
    if (result.error) return setReplyError(result.error)
    setReplyError('')
    setDraft('')
  }

  return (
    <Layout pageTitle={tr('Support')}>
      <header className="dz-head">
        <h1 className="dz-title">{tr('Support')}</h1>
        <div className="dz-muted" style={{ whiteSpace: 'pre-line' }}>{settings.supportIntro || tr('Open a case for anything you need help with. Each one is tracked separately, with replies landing here and in your notifications.')}</div>
      </header>

      <div className="sp-info">
        {settings.supportResponseTime && <span><Clock size={14} /> {tr('Typical reply time')}: {settings.supportResponseTime}</span>}
        {settings.supportHours && <span><LifeBuoy size={14} /> {tr('Support hours')}: {settings.supportHours}</span>}
        <Link to="/help"><BookOpen size={14} /> {tr('Browse the Help centre first')}</Link>
      </div>

      <div className={'sp-grid' + (phoneOpen ? ' sp-open' : '')}>
        <div className="dz-card sp-list">
          <div className="dz-card-head">
            <h3>Your cases ({myCases.length})</h3>
            <button className="btn-primary sp-new" onClick={() => { setShowNewCase(true); setSelectedCaseId(null); setPhoneOpen(true); setTopicId(null); setSub(null) }}>
              <Plus size={13} /> New
            </button>
          </div>
          {myCases.length === 0 ? (
            <div className="dz-empty"><LifeBuoy size={20} /><br />{tr('No cases yet.')}</div>
          ) : (
            <div className="sp-cases">
              {myCases.map((c) => {
                const lastMsg = c.messages[c.messages.length - 1]
                return (
                  <button key={c.id} type="button" className={'sp-case' + (c.id === selectedCaseId ? ' on' : '')} onClick={() => { setSelectedCaseId(c.id); setPhoneOpen(true) }}>
                    <div className="sp-case-top">
                      <strong>{c.subject}</strong>
                      {c.unreadForClient && <span className="sp-dot" aria-label={tr('Unread reply')} />}
                    </div>
                    <div className="sp-case-meta">
                      <span className={'status-pill status-' + (c.status === 'resolved' ? 'approved' : 'pending')}>{c.status}</span>
                      <span className="dz-muted">{CASE_CATEGORIES[c.category]}</span>
                    </div>
                    <div className="sp-case-last">{lastMsg?.senderRole === 'client' ? 'You: ' : ''}{lastMsg?.body}</div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="dz-card sp-pane">
          <button type="button" className="pk-back" onClick={() => setPhoneOpen(false)}><ChevronLeft size={18} /> {tr('All cases')}</button>
          {showNewCase ? (
            <>
              <div className="dz-card-head"><h3><Plus size={15} className="st-ico" />{tr('New case')}</h3></div>
              {!topic ? (
                <div className="sp-menu">
                  <p className="dz-muted sp-menu-lead">{tr('What do you need help with?')}</p>
                  {topics.map((t) => {
                    const Icon = TOPIC_ICONS[t.id] || HelpCircle
                    return (
                      <button key={t.id} type="button" className="sp-opt" onClick={() => setTopicId(t.id)}>
                        <span className="sp-opt-ico"><Icon size={18} /></span>
                        <span className="sp-opt-txt"><strong>{t.label}</strong><small>{t.hint}</small></span>
                        <ChevronRight size={16} className="sp-opt-go" />
                      </button>
                    )
                  })}
                </div>
              ) : !sub ? (
                <div className="sp-menu">
                  <button type="button" className="sp-crumb" onClick={() => setTopicId(null)}><ChevronLeft size={15} /> {tr('All topics')}</button>
                  {quickAnswers.length > 0 && (
                    <div className="sp-faq">
                      <p className="sp-faq-lead"><BookOpen size={14} /> {tr('These answers may already solve it')}</p>
                      {quickAnswers.map((q) => <FaqItem key={q.id} qa={q} />)}
                      <p className="dz-muted" style={{ margin: '8px 0 0' }}>{tr('Not solved? Pick what is happening below.')}</p>
                    </div>
                  )}
                  <p className="dz-muted sp-menu-lead">{topic.label}: what is happening?</p>
                  {topic.subs.map((o) => (
                    <button key={o.id} type="button" className="sp-opt sp-opt-sub" onClick={() => { setSub(o); setNewCategory(o.category || topic.category) }}>
                      <span className="sp-opt-txt"><strong>{o.label}</strong></span>
                      <ChevronRight size={16} className="sp-opt-go" />
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <button type="button" className="sp-crumb" onClick={() => setSub(null)}><ChevronLeft size={15} /> {topic.label}</button>
                  <div className="sp-picked"><span className="dz-muted">{topic.label}</span><strong>{sub.label}</strong></div>
                  <div className="st-form">
                    <label className="st-f st-wide">
                      <span className="pg-label">{tr('Tell us more')}</span>
                      <textarea className="pg-field" value={newBody} onChange={(e) => setNewBody(e.target.value)} placeholder={sub.tip} style={{ minHeight: 140 }} />
                    </label>
                  </div>
                  {newError && <div className="form-error u-mt-10">{newError}</div>}
                  <button className="btn-primary pg-start-btn" onClick={handleCreateCase}>{tr('Open case')}</button>
                </>
              )}
            </>
          ) : !selected ? (
            <div className="dz-empty"><LifeBuoy size={20} /><br />{tr('Select a case, or open a new one.')}</div>
          ) : (
            <>
              <div className="dz-card-head sp-thread-head">
                <div>
                  <h3>{selected.subject}</h3>
                  <div className="dz-muted">{selected.ref || `Case #${selected.id}`} · {CASE_CATEGORIES[selected.category]}</div>
                </div>
                <button className="dz-btn-o" onClick={() => setCaseStatus(selected.id, selected.status === 'resolved' ? 'open' : 'resolved')}>
                  {selected.status === 'resolved' ? <><RotateCcw size={13} /> {tr('Reopen')}</> : <><CheckCircle2 size={13} /> {tr('Mark resolved')}</>}
                </button>
              </div>

              {selected.relatedTransactionId && (
                <span className="dz-chip sp-linked"><Receipt size={11} /> Linked to Transaction {selected.relatedTransactionRef || `#${selected.relatedTransactionId}`}{selected.relatedTransactionRef && <CopyButton value={selected.relatedTransactionRef} label={tr('Copy transaction ID')} size={11} />}</span>
              )}

              <div className="chat-thread" ref={threadRef}>
                {selected.messages.map((m) => (
                  <div key={m.id} className={'chat-bubble ' + (m.senderRole === 'client' ? 'chat-bubble-mine' : 'chat-bubble-theirs')}>
                    {m.body}
                    <div className="chat-bubble-meta">{m.senderRole === 'admin' ? m.senderName : 'You'} · {formatTime(m.createdAt)}</div>
                  </div>
                ))}
              </div>

              {replyError && <div className="form-error u-m-0-0-12">{replyError}</div>}

              <div className="chat-composer">
                <textarea
                  value={draft}
                  onChange={(e) => { setDraft(e.target.value); setReplyError('') }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleReply() } }}
                  placeholder={tr('Type a message...')}
                />
                <button className="btn-primary u-p-0-18_flex-none" onClick={handleReply} aria-label={tr('Send')}>
                  <Send size={15} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </Layout>
  )
}
