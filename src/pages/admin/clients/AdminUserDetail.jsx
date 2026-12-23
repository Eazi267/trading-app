
import TradingSessionsSection from './detail/TradingSessionsSection.jsx'
import TransactionHistorySection from './detail/TransactionHistorySection.jsx'
import TradeHistorySection from './detail/TradeHistorySection.jsx'
import TradeInsideSessionSection from './detail/TradeInsideSessionSection.jsx'
import TierSection from './detail/TierSection.jsx'
import MarketPricesSection from './detail/MarketPricesSection.jsx'
import MessageClientSection from './detail/MessageClientSection.jsx'
import OutstandingFeesSection from './detail/OutstandingFeesSection.jsx'
import EnhancedVerificationSection from './detail/EnhancedVerificationSection.jsx'
import IdentityVerificationSection from './detail/IdentityVerificationSection.jsx'
import ApplyFeeSection from './detail/ApplyFeeSection.jsx'
import WithdrawalWalletSection from './detail/WithdrawalWalletSection.jsx'
import ClientBalanceSection from './detail/ClientBalanceSection.jsx'
import SupportSection from './detail/SupportSection.jsx'
import ActivitySection from './detail/ActivitySection.jsx'
import AttentionStrip from './detail/AttentionStrip.jsx'
import { useState , useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'

import ClientEmailPanel from '../../../components/ClientEmailPanel.jsx'
import { ArrowLeft, Wrench, Eye } from 'lucide-react'
import ViewAsDialog from '../../../components/admin/ViewAsDialog.jsx'
import Layout from '../../../components/Layout.jsx'
import { useShowMore } from '../../../components/CollapsiblePanel.jsx'
import CopyButton from '../../../components/CopyButton.jsx'

import TransactionDetailModal from '../../../components/TransactionDetailModal.jsx'
import { useApp } from '../../../context/AppContext.jsx'
import { useSettings } from '../../../context/SettingsContext.jsx'
import { useAuth } from '../../../context/AuthContext.jsx'
import { useNotifications } from '../../../context/NotificationContext.jsx'
import { useSupport } from '../../../context/SupportContext.jsx'
import { apiRequest } from '../../../api/client.js'
import { fixesPath } from '../../../utils/adminLinks.js'
import { TIERS, getTier } from '../../../config/tiers.js'


import { hasPermission } from '../../../config/adminTiers.js'

export default function AdminUserDetail() {
  const { id } = useParams()
  const userId = id // a scrambled token like iK3M7Q0D2 — passed back to the server unchanged
  const navigate = useNavigate()
  const {
    prices, orders, transactions, sessions, getRecentRange, getBalanceBreakdown,
    startSession, beginAwaitingSession, cancelAwaitingSession, closeSession, sessionCurrentValue, isSessionUnlocked,
    openSessionPosition, closeSessionPosition, setSessionLeverage, setSessionDuration, applyFee,
    applyDiscountToFee, getOutstandingFees, deleteTransaction,
    getEffectivePricesForSession, sessionScenarios, applySessionScenario, resetSessionScenario
  } = useApp()
  const { users, setUserTier, setClientVip, currentUser, reviewKycSubmission, setKycRequired, reviewEnhancedKyc, unbindWallet } = useAuth()
  const canFinance = hasPermission(currentUser, 'finance')
  const canTrade = hasPermission(currentUser, 'trade')
  const canSupport = hasPermission(currentUser, 'support')
  const canResolve = hasPermission(currentUser, 'resolve') // Stage 42
  const canViewAs = hasPermission(currentUser, 'manageAdmins') // Stage 54: super admins only
  const [viewAsOpen, setViewAsOpen] = useState(false)
  const { notify, getNotificationsForUser, refreshSentMessages } = useNotifications()
  const { getCasesForUser } = useSupport()

// Loads the messages this admin already sent to this client (the "Recently sent" list).
useEffect(() => { refreshSentMessages(userId) }, [userId])
  const { settings } = useSettings()

  const [newSessionTier, setNewSessionTier] = useState(TIERS[0].id)
  const [newSessionDuration, setNewSessionDuration] = useState(TIERS[0].durationDays)
  const [newSessionAmount, setNewSessionAmount] = useState('')
  const [sessionError, setSessionError] = useState('')

  // Which active session the admin is currently trading against.
  const [selectedSessionId, setSelectedSessionId] = useState(null)
  const [tradeSymbol, setTradeSymbol] = useState(Object.keys(prices)[0])
  const [tradeDirection, setTradeDirection] = useState('long')
  const [tradeMargin, setTradeMargin] = useState('')
  const [tradeError, setTradeError] = useState('')
  const [leverageInput, setLeverageInput] = useState('')
  const [leverageError, setLeverageError] = useState('')
  const [durationInput, setDurationInput] = useState('')
  const [durationError, setDurationError] = useState('')
  const [feeAmount, setFeeAmount] = useState('')
  const [feeNote, setFeeNote] = useState('')
  const [feeLinkedSessionId, setFeeLinkedSessionId] = useState('')
  const [feeError, setFeeError] = useState('')
  const [feeDiscountEnabled, setFeeDiscountEnabled] = useState(false)
  const [feeDiscountAmount, setFeeDiscountAmount] = useState('')
  const [feeDiscountHours, setFeeDiscountHours] = useState('')
  const [discountingFeeId, setDiscountingFeeId] = useState(null)
  const [existingDiscountAmount, setExistingDiscountAmount] = useState('')
  const [existingDiscountHours, setExistingDiscountHours] = useState('')
  const [existingDiscountError, setExistingDiscountError] = useState('')
  const [deletingTxId, setDeletingTxId] = useState(null)
  const [viewingTx, setViewingTx] = useState(null)
  const [kycRejectReason, setKycRejectReason] = useState('')
  const [enhancedRejectReason, setEnhancedRejectReason] = useState('')
  const [deleteReason, setDeleteReason] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [messageTitle, setMessageTitle] = useState('')
  const [messageBody, setMessageBody] = useState('')
  const [messageError, setMessageError] = useState('')
  const [messageSent, setMessageSent] = useState(false)
  // The open tab and an opened transaction live in the address (?tab=support, ?tx=52), so other pages can link straight to them.
  const [searchParams, setSearchParams] = useSearchParams()
  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'trading', label: 'Trading' },
    { id: 'money', label: 'Money & fees' },
    ...(canSupport || canResolve ? [{ id: 'support', label: 'Support' }] : []),
    { id: 'account', label: 'Account & KYC' },
    { id: 'contact', label: 'Contact' },
    { id: 'activity', label: 'Activity' }
  ]
  const wantedTab = searchParams.get('tab')
  const tab = tabs.some((t) => t.id === wantedTab) ? wantedTab : 'overview'
  function goTab(id) {
    const next = new URLSearchParams(searchParams)
    if (id === 'overview') next.delete('tab'); else next.set('tab', id)
    next.delete('tx'); next.delete('fix')
    setSearchParams(next, { replace: true })
  }
  function closeTx() {
    setViewingTx(null)
    if (searchParams.get('tx')) { const next = new URLSearchParams(searchParams); next.delete('tx'); setSearchParams(next, { replace: true }) }
  }
  const txParam = searchParams.get('tx')
  const fixParam = searchParams.get('fix')
  const sec = (id) => 'cd-sec' + (tab === id ? '' : ' cd-off')

  // ?tx=52 opens that transaction's detail (a link from the Audit Log, the Support Inbox or the requests list).
  useEffect(() => {
    if (!txParam) return
    const found = transactions.find((x) => String(x.id) === txParam && x.userId === userId)
    if (found) setViewingTx(found)
  }, [txParam, transactions, userId])

  // The fixes asked for on this client (Case Resolutions), for the Support tab and the "waiting" strip.
  const [fixes, setFixes] = useState([])
  const [fixesLoaded, setFixesLoaded] = useState(false)
  useEffect(() => { setFixes([]); setFixesLoaded(false) }, [userId])
  useEffect(() => {
    if (!canResolve || !userId) return
    let alive = true
    apiRequest(`/api/support-actions?userId=${userId}`).then((r) => {
      if (!alive) return
      if (r.actions) setFixes(r.actions)
      setFixesLoaded(true)
    })
    return () => { alive = false }
  }, [userId, canResolve, tab === 'support'])

  const targetUser = users.find((u) => u.id === userId)
  const userOrders = orders.filter((o) => o.userId === userId)
  const userTransactions = transactions.filter((t) => t.userId === userId)
  const userSessions = sessions.filter((s) => s.userId === userId)
  const clientCases = getCasesForUser(userId)
  const ordersShowMore = useShowMore(userOrders.length)
  const transactionsShowMore = useShowMore(userTransactions.length)
  const sessionsShowMore = useShowMore(userSessions.length)
  const activeSessions = userSessions.filter((s) => s.status === 'active')

  const selectedSession = activeSessions.find((s) => s.id === selectedSessionId) || activeSessions[0] || null

  if (!targetUser) {
    return (
      <Layout pageTitle="User not found">
        <div className="empty-state"><p>No such user.</p></div>
      </Layout>
    )
  }

  async function handleStartSession() {
    setSessionError('')
    const amount = parseFloat(newSessionAmount)
    if (!amount || amount <= 0) return
    const result = await startSession(userId, newSessionTier, amount, newSessionDuration)
    if (result.error) {
      setSessionError(result.error)
      return
    }
    setNewSessionAmount('')
  }

  async function handleOpenPosition() {
    setTradeError('')
    if (!selectedSession) return
    const margin = parseFloat(tradeMargin)
    if (!margin || margin <= 0) {
      setTradeError('Enter a margin amount above zero.')
      return
    }
    const result = await openSessionPosition(selectedSession.id, tradeSymbol, margin, tradeDirection)
    if (result.error) {
      setTradeError(result.error)
      return
    }
    setTradeMargin('')
  }

  function handleClosePosition(positionId) {
    if (!selectedSession) return
    closeSessionPosition(selectedSession.id, positionId)
  }

  async function handleSetLeverage() {
    setLeverageError('')
    if (!selectedSession) return
    const leverage = parseFloat(leverageInput)
    if (!leverage || leverage <= 0) {
      setLeverageError('Enter a leverage above zero.')
      return
    }
    const result = await setSessionLeverage(selectedSession.id, leverage)
    if (result.error) {
      setLeverageError(result.error)
      return
    }
    setLeverageInput('')
  }

  async function handleSetDuration() {
    setDurationError('')
    if (!selectedSession) return
    const days = parseFloat(durationInput)
    if (!days || days <= 0) {
      setDurationError('Enter a duration above zero.')
      return
    }
    const result = await setSessionDuration(selectedSession.id, days)
    if (result.error) {
      setDurationError(result.error)
      return
    }
    setDurationInput('')
  }

  async function handleApplyFee() {
    setFeeError('')
    const amount = parseFloat(feeAmount)
    if (!amount || amount <= 0) {
      setFeeError('Enter a fee amount above zero.')
      return
    }
    const discount = feeDiscountEnabled
      ? { discountAmount: parseFloat(feeDiscountAmount), durationHours: parseFloat(feeDiscountHours) }
      : null
    const result = await applyFee(userId, amount, feeNote.trim(), discount, feeLinkedSessionId || null)
    if (result.error) {
      setFeeError(result.error)
      return
    }
    setFeeAmount('')
    setFeeNote('')
    setFeeLinkedSessionId('')
    setFeeDiscountEnabled(false)
    setFeeDiscountAmount('')
    setFeeDiscountHours('')
  }

  async function handleApplyDiscountToExisting(feeId) {
    setExistingDiscountError('')
    const result = await applyDiscountToFee(feeId, parseFloat(existingDiscountAmount), parseFloat(existingDiscountHours))
    if (result.error) {
      setExistingDiscountError(result.error)
      return
    }
    setDiscountingFeeId(null)
    setExistingDiscountAmount('')
    setExistingDiscountHours('')
  }

  async function handleDeleteTransaction(txId) {
    setDeleteError('')
    const result = await deleteTransaction(txId, deleteReason)
    if (result.error) {
      setDeleteError(result.error)
      return
    }
    setDeletingTxId(null)
    setDeleteReason('')
  }

  async function handleSendMessage() {
    setMessageError('')
    setMessageSent(false)
    if (!messageTitle.trim()) {
      setMessageError('Give the message a short title.')
      return
    }
    if (!messageBody.trim()) {
      setMessageError('Enter a message to send.')
      return
    }
    const sent = await notify(userId, 'admin_message', messageTitle.trim(), messageBody.trim())
if (sent.error) {
  setMessageError(sent.error)
  return
}
    setMessageTitle('')
    setMessageBody('')
    setMessageSent(true)
  }

  return (
    <Layout pageTitle={targetUser.name}>
      <button type="button" className="cd-back" onClick={() => navigate('/admin/users')}>
        <ArrowLeft size={14} /> All clients
      </button>

      <header className="cd-head">
        <span className="cd-av">{(targetUser.name || '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}</span>
        <div className="cd-who">
          <h1 className="dz-title">{targetUser.name}{targetUser.flaggedForReview && <span className="cd-flag">Flagged</span>}</h1>
          <div className="dz-muted">
            {targetUser.email} · UID <span className="mono">{targetUser.uid}</span>
            <CopyButton value={targetUser.uid} label="Copy UID" size={12} style={{ marginLeft: 4 }} />
            {targetUser.previousUids?.length > 0 && <span className="cs-tag" title="Replaced when the IDs were updated; searching for it still finds this account">was {targetUser.previousUids[targetUser.previousUids.length - 1]}</span>}
          </div>
        </div>
        <span className="dz-chip">{getTier(targetUser.tier)?.name || 'No tier'}</span>
        {targetUser.isDemoGenerated && <span className="dz-chip cl-pending">Demo account</span>}
        {targetUser.deactivatedAt && <span className="dz-chip cl-chip-flag" title="This client cannot sign in. Reactivate it from Case Resolutions.">Closed account</span>}
        {canResolve && <button type="button" className="dz-btn-o" onClick={() => navigate(fixesPath({ clientId: targetUser.id }))}><Wrench size={13} /> Resolve a case</button>}
        {canViewAs && !targetUser.deactivatedAt && <button type="button" className="dz-btn-o" onClick={() => setViewAsOpen(true)} title="Look at their account exactly as they see it (view only, 30 minutes, logged)"><Eye size={13} /> Sign in as client</button>}
      </header>
      {canViewAs && <ViewAsDialog open={viewAsOpen} onClose={() => setViewAsOpen(false)} client={targetUser} />}

      <div className="cd-tabs" role="tablist" aria-label="Client sections">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={'cd-tab' + (tab === t.id ? ' on' : '')} onClick={() => goTab(t.id)}>{t.label}</button>
        ))}
      </div>

      {tab === 'overview' && (
        <AttentionStrip onGo={goTab} items={[
          { key: 'unread', count: canSupport ? clientCases.filter((c) => c.unreadForAdmin).length : 0, one: 'unread support reply', many: 'unread support replies', tab: 'support' },
          { key: 'cases', count: canSupport ? clientCases.filter((c) => c.status === 'open').length : 0, one: 'open support case', many: 'open support cases', tab: 'support' },
          { key: 'fixes', count: fixes.filter((a) => a.status === 'pending').length, one: 'fix waiting for approval', many: 'fixes waiting for approval', tab: 'support' },
          { key: 'tx', count: userTransactions.filter((t) => t.status === 'pending').length, one: 'pending request', many: 'pending requests', tab: 'money' },
          { key: 'kyc', count: (targetUser.kyc?.status === 'pending' ? 1 : 0) + (targetUser.kycEnhanced?.status === 'pending' ? 1 : 0), one: 'verification to review', many: 'verifications to review', tab: 'account' }
        ]} />
      )}

      <ClientBalanceSection getBalanceBreakdown={getBalanceBreakdown} sec={sec} settings={settings} targetUser={targetUser} userId={userId} />

      <WithdrawalWalletSection canSupport={canSupport} sec={sec} targetUser={targetUser} unbindWallet={unbindWallet} userId={userId} />

      <ApplyFeeSection canFinance={canFinance} feeAmount={feeAmount} feeDiscountAmount={feeDiscountAmount} feeDiscountEnabled={feeDiscountEnabled} feeDiscountHours={feeDiscountHours} feeError={feeError} feeLinkedSessionId={feeLinkedSessionId} feeNote={feeNote} handleApplyFee={handleApplyFee} isSessionUnlocked={isSessionUnlocked} sec={sec} setFeeAmount={setFeeAmount} setFeeDiscountAmount={setFeeDiscountAmount} setFeeDiscountEnabled={setFeeDiscountEnabled} setFeeDiscountHours={setFeeDiscountHours} setFeeLinkedSessionId={setFeeLinkedSessionId} setFeeNote={setFeeNote} transactions={transactions} userSessions={userSessions} />

      <IdentityVerificationSection canFinance={canFinance} kycRejectReason={kycRejectReason} reviewKycSubmission={reviewKycSubmission} sec={sec} setKycRejectReason={setKycRejectReason} setKycRequired={setKycRequired} settings={settings} targetUser={targetUser} userId={userId} />

      <EnhancedVerificationSection canFinance={canFinance} enhancedRejectReason={enhancedRejectReason} reviewEnhancedKyc={reviewEnhancedKyc} sec={sec} setEnhancedRejectReason={setEnhancedRejectReason} targetUser={targetUser} userId={userId} />

      <OutstandingFeesSection canFinance={canFinance} discountingFeeId={discountingFeeId} existingDiscountAmount={existingDiscountAmount} existingDiscountError={existingDiscountError} existingDiscountHours={existingDiscountHours} getOutstandingFees={getOutstandingFees} handleApplyDiscountToExisting={handleApplyDiscountToExisting} sec={sec} setDiscountingFeeId={setDiscountingFeeId} setExistingDiscountAmount={setExistingDiscountAmount} setExistingDiscountError={setExistingDiscountError} setExistingDiscountHours={setExistingDiscountHours} userId={userId} />

      <MessageClientSection canSupport={canSupport} getNotificationsForUser={getNotificationsForUser} handleSendMessage={handleSendMessage} messageBody={messageBody} messageError={messageError} messageSent={messageSent} messageTitle={messageTitle} sec={sec} setMessageBody={setMessageBody} setMessageTitle={setMessageTitle} userId={userId} />

      <MarketPricesSection getRecentRange={getRecentRange} prices={prices} sec={sec} />
      <TierSection notify={notify} sec={sec} setClientVip={setClientVip} setUserTier={setUserTier} settings={settings} targetUser={targetUser} userId={userId} />
      <TradeInsideSessionSection activeSessions={activeSessions} canTrade={canTrade} durationError={durationError} durationInput={durationInput} getEffectivePricesForSession={getEffectivePricesForSession} handleClosePosition={handleClosePosition} handleOpenPosition={handleOpenPosition} handleSetDuration={handleSetDuration} handleSetLeverage={handleSetLeverage} leverageError={leverageError} leverageInput={leverageInput} prices={prices} sec={sec} selectedSession={selectedSession} sessionCurrentValue={sessionCurrentValue} sessionScenarios={sessionScenarios} setDurationInput={setDurationInput} setLeverageInput={setLeverageInput} setSelectedSessionId={setSelectedSessionId} setTradeDirection={setTradeDirection} setTradeMargin={setTradeMargin} setTradeSymbol={setTradeSymbol} tradeDirection={tradeDirection} tradeError={tradeError} tradeMargin={tradeMargin} tradeSymbol={tradeSymbol} />

      <TradeHistorySection ordersShowMore={ordersShowMore} sec={sec} userOrders={userOrders} />

      <div className={sec('contact')}>
      <ClientEmailPanel userId={targetUser.id} email={targetUser.email} transactions={userTransactions.filter((t) => t.type === 'deposit' || t.type === 'withdrawal')} />
      </div>

      <TransactionHistorySection deleteError={deleteError} deleteReason={deleteReason} deletingTxId={deletingTxId} handleDeleteTransaction={handleDeleteTransaction} sec={sec} setDeleteError={setDeleteError} setDeleteReason={setDeleteReason} setDeletingTxId={setDeletingTxId} setViewingTx={setViewingTx} transactionsShowMore={transactionsShowMore} userTransactions={userTransactions} />

      <TradingSessionsSection beginAwaitingSession={beginAwaitingSession} cancelAwaitingSession={cancelAwaitingSession} closeSession={closeSession} handleStartSession={handleStartSession} isSessionUnlocked={isSessionUnlocked} newSessionAmount={newSessionAmount} newSessionDuration={newSessionDuration} newSessionTier={newSessionTier} sec={sec} sessionCurrentValue={sessionCurrentValue} sessionError={sessionError} sessionsShowMore={sessionsShowMore} setNewSessionAmount={setNewSessionAmount} setNewSessionDuration={setNewSessionDuration} setNewSessionTier={setNewSessionTier} userSessions={userSessions} />

      <SupportSection sec={sec} userId={userId} cases={clientCases} canSupport={canSupport} canResolve={canResolve} fixes={fixes} fixesLoaded={fixesLoaded} highlightFix={fixParam} />

      <ActivitySection sec={sec} userId={userId} active={tab === 'activity'} />

      <TransactionDetailModal transaction={viewingTx} isAdmin={true} onClose={closeTx} />
    </Layout>
  )
}
