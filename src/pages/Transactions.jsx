import { useLanguage } from '../context/LanguageContext.jsx'
import { useState, useEffect, useRef } from 'react'
import { PhoneTabs } from '../components/PhoneKit.jsx'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { ArrowDownCircle, ArrowUpCircle, X, Hourglass, Wallet, Bitcoin, Landmark, Coins, Receipt, ArrowRight, Lock } from 'lucide-react'
import Layout from '../components/Layout.jsx'
import PageSkeleton from '../components/PageSkeleton.jsx'
import ScreenshotUploader from '../components/ScreenshotUploader.jsx'
import SelectMenu from '../components/SelectMenu.jsx'
import BonusOffers from '../components/BonusOffers.jsx'
import TransactionDetailModal from '../components/TransactionDetailModal.jsx'
import { useApp, getFeeOwedAmount } from '../context/AppContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useSettings } from '../context/SettingsContext.jsx'
import { LARGE_ACCOUNT_THRESHOLD } from '../config/tiers.js'
import { resolveDisplayCurrency, formatCurrency, CURRENCIES } from '../config/currencies.js'
import { CRYPTO_CHAINS, METHOD_LABELS, orderedChains } from '../config/paymentMethods.js'
import SupportTag from '../components/SupportTag.jsx'
import RequestTypeIcon from '../components/RequestTypeIcon.jsx'
import AdminTransactionsView from './admin/money/AdminTransactionsView.jsx'
import { statusLabel, statusTone, coinLine, lifecycleLine } from '../utils/txView.js'
import { TxLine } from '../components/TxProgress.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { useIdemKey } from '../utils/idemKey.js'

const METHOD_ICONS = { usdt: Coins, btc: Bitcoin, bank: Landmark }

function formatMoney(n) {
  return n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}



function formatDate(iso) {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function formatType(type) {
  if (type === 'adjustment') return 'Account adjustment'
  return type
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export default function Transactions() {
  const { t: tr } = useLanguage()
  const { transactions, addTransaction, payFeeBalance, accountBalance, getOutstandingFees, getBalanceBreakdown } = useApp()
  const { currentUser, flagForReview } = useAuth()
  // A locked bonus can be traded with but not withdrawn (Stage 41): the Withdraw tab says how much can leave.
  const { lockedBonus, withdrawable: withdrawableNow } = getBalanceBreakdown(currentUser.id)
  const { settings } = useSettings()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  // Arriving here via "Pay this fee" on the Balance page (?fee=1)
  // means: skip the tab choice (a fee payment IS a deposit) and route the
  // submit through payFeeBalance instead of a plain deposit — see handleSubmit
  // below. Stage 62: nothing is created or filled in for the client. They choose
  // the amount (one tap for the full amount owed), pick coin and network, and
  // confirm in a dialog before any request exists.
  const feeMode = searchParams.get('fee') === '1'
  const tabParam = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(tabParam === 'withdraw' ? 'withdraw' : 'deposit')
  const [ptab, setPtab] = useState('request') // phone section
  // The phone's quick-actions sheet links here with ?tab=..., even when this page is already open.
  useEffect(() => { if (tabParam === 'withdraw' || tabParam === 'deposit') setActiveTab(tabParam) }, [tabParam])
  const [viewingTx, setViewingTx] = useState(null)
  const [amount, setAmount] = useState('')
  const [formError, setFormError] = useState('')
  const [confirm, setConfirm] = useState(null) // Stage 62: { type, value } while the confirmation dialog is open
  const [confirmError, setConfirmError] = useState('')
  // Stage 57: one tap = one request. `busy` blocks a second tap while the first is running; the key makes the server
  // recognise a repeat (dropped connection, double tap) and answer with the first result instead of creating a second request.
  const idem = useIdemKey()
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const defaultCurrency = resolveDisplayCurrency(currentUser, settings.currencyCode)
  const [equivCurrency, setEquivCurrency] = useState(defaultCurrency.code)
  const enabledWithdrawalMethods = Object.entries(settings.withdrawalMethods).filter(([, on]) => on).map(([key]) => key)
  const boundWallet = currentUser.boundWallet
  const [withdrawalMethod, setWithdrawalMethod] = useState(boundWallet?.method || enabledWithdrawalMethods[0] || '')
  const [destinationAddress, setDestinationAddress] = useState('')
  // Stage 58: the network lists follow the order set in Business Settings (BEP20 first unless the admin changed it).
  // The state only remembers what the client picked; with no pick (or a pick that is not on the list) the first one is used.
  const [withdrawalChainPick, setWithdrawalChain] = useState(boundWallet?.chain || '')
  const withdrawalChains = orderedChains(withdrawalMethod, settings.depositNetworkOrder)
  const withdrawalChain = withdrawalChains ? (withdrawalChains.includes(withdrawalChainPick) ? withdrawalChainPick : withdrawalChains[0]) : ''
  const enabledDepositMethods = Object.entries(settings.depositMethods).filter(([, on]) => on).map(([key]) => key)
  const [depositMethod, setDepositMethod] = useState(enabledDepositMethods[0] || '')
  const [depositChainPick, setDepositChain] = useState('')
  const depositChains = orderedChains(depositMethod, settings.depositNetworkOrder)
  const depositChain = depositChains ? (depositChains.includes(depositChainPick) ? depositChainPick : depositChains[0]) : ''

  if (currentUser.role === 'admin') {
    return (
      <Layout pageTitle={tr('Deposits & Withdrawals')}>
        <AdminTransactionsView />
      </Layout>
    )
  }

  const myRequests = transactions.filter((t) => t.userId === currentUser.id && (t.type === 'deposit' || t.type === 'withdrawal' || t.type === 'fee_payment'))
  const myPendingCount = myRequests.filter((t) => t.status === 'pending').length
  const needsKyc = (settings.kycEnabled || currentUser.kycRequired) && currentUser.kyc?.status !== 'verified'
  const hasOutstandingFee = getOutstandingFees(currentUser.id).length > 0

  function switchTab(tab) {
    setActiveTab(tab)
    setFormError('')
  }

  const feeOwedNow = getOutstandingFees(currentUser.id).reduce((sum, fee) => sum + getFeeOwedAmount(fee), 0)
  function enterFeeMode() {
    setAmount('')
    setFormError('')
    setSearchParams({ fee: '1' }, { replace: true })
  }

  function exitFeeMode() {
    setSearchParams({}, { replace: true })
  }

  // Stage 62: pressing the main button never creates anything by itself. It checks the form, then opens a confirmation dialog that
  // spells out what is about to be requested; only "Confirm" in that dialog creates the request.
  function handleSubmit(type) {
    if (busyRef.current) return
    const value = parseFloat(amount)
    if (!value || value <= 0) return setFormError('Enter an amount greater than zero.')
    if (!feeMode) {
      const min = type === 'deposit' ? settings.depositMin : settings.withdrawalMin
      const max = type === 'deposit' ? settings.depositMax : settings.withdrawalMax
      if (min && value < min) return setFormError(`Minimum ${type} is ${formatMoney(min)}.`)
      if (max && value > max) return setFormError(`Maximum ${type} is ${formatMoney(max)}.`)
      if (type === 'withdrawal' && withdrawalMethod !== 'bank' && !boundWallet) {
        return setFormError('Bind a withdrawal wallet in Settings before your first crypto withdrawal.')
      }
      if (type === 'withdrawal' && withdrawalMethod === 'bank' && !destinationAddress.trim()) return setFormError('Enter the bank details to send it to.')
    }
    setFormError('')
    setConfirmError('')
    setConfirm({ type, value })
  }

  async function runConfirmed() {
    if (busyRef.current || !confirm) return
    busyRef.current = true
    setBusy(true)
    try {
      const err = await submitNow(confirm.type, confirm.value)
      if (err) setConfirmError(err)
      else setConfirm(null)
    } finally { busyRef.current = false; setBusy(false) }
  }

  // Creates the request. Returns an error message, or nothing when it worked.
  async function submitNow(type, value) {
    if (feeMode) {
      const result = await payFeeBalance(value, { depositMethod, depositChain: CRYPTO_CHAINS[depositMethod] ? depositChain : null, idempotencyKey: idem.keyFor({ fee: 1, value, depositMethod, depositChain }) })
      if (result?.error) return result.error
      idem.done()
      // Stage 60: same next step as a deposit: the screen that shows where to send it and takes the proof.
      navigate(result?.transaction?.id ? `/deposit-proof/${result.transaction.id}` : '/balance')
      return undefined
    }

    const result = await addTransaction(
      type,
      value,
      type === 'withdrawal'
        ? {
            idempotencyKey: idem.keyFor({ type, value, withdrawalMethod, withdrawalChain, destinationAddress }),
            withdrawalMethod,
            // Once bound, the destination is never taken from free-typed
            // input again — it's always exactly the bound address, so a
            // compromised session (or a typo) can't redirect funds
            // anywhere else. Only bank, which has no "wallet" concept,
            // still uses the typed field.
            destinationAddress: withdrawalMethod !== 'bank' && boundWallet ? boundWallet.address : destinationAddress,
            withdrawalChain: withdrawalMethod !== 'bank' && boundWallet ? boundWallet.chain : (CRYPTO_CHAINS[withdrawalMethod] ? withdrawalChain : null)
          }
        : { idempotencyKey: idem.keyFor({ type, value, depositMethod, depositChain }), depositMethod, depositChain: CRYPTO_CHAINS[depositMethod] ? depositChain : null }
    )
    if (result?.error) return result.error
    idem.done()
    if (type === 'deposit' && value >= LARGE_ACCOUNT_THRESHOLD) {
      await flagForReview(currentUser.id)
    }
    setAmount('')
    setDestinationAddress('')
    // Stage 58: a deposit request goes straight to the "add proof of payment" screen for that request.
    if (type === 'deposit' && result?.transaction?.id) navigate(`/deposit-proof/${result.transaction.id}`)
    return undefined
  }

  function MethodPicker({ methods, selected, onSelect, chain, onChainSelect }) {
    return (
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }} className="stagger-in">
        {methods.map((m) => {
          const Icon = METHOD_ICONS[m] || Coins
          const isActive = selected === m
          return (
            <button
              key={m}
              type="button"
              onClick={() => { onSelect(m); onChainSelect('') }}
              className={'pg-method' + (isActive ? ' on' : '')}
              aria-pressed={isActive}
            >
              <Icon size={15} /> {METHOD_LABELS[m]}
            </button>
          )
        })}
      </div>
    )
  }

  const { dataReady: _dataReady } = useApp()
  if (!_dataReady) return <Layout pageTitle={tr('Deposit / Withdraw')}><PageSkeleton /></Layout>

  return (
    <Layout pageTitle={tr('Deposit / Withdraw')}>
      <header className="dz-head">
        <h1 className="dz-title">{tr('Deposit / Withdraw')}</h1>
        <div className="dz-muted u-maxw-720">
          {feeMode
            ? 'Pay your outstanding fee: choose the amount and how you are sending it, confirm, then send it and add your proof.'
            : 'Fund your account or request a payout — every request is reviewed by your account manager before it touches your balance.'}
        </div>
      </header>

      <PhoneTabs label="Request sections" value={ptab} onChange={setPtab} options={[{ id: 'request', label: 'New request' }, { id: 'recent', label: 'Recent' }]} />
      <div className="dz-grid pg-tx">
        <div className={'dz-card pk-sec' + (ptab === 'request' ? ' on' : '')}>
          <div className="dz-card-head u-mb-14">
            {feeMode ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, width: '100%' }}>
                <ArrowDownCircle size={15} style={{ color: 'var(--success)' }} /> Paying toward your Fee Balance
                <button type="button" onClick={exitFeeMode} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12, fontWeight: 400, cursor: 'pointer', textDecoration: 'underline' }}>
                  Switch to a regular deposit
                </button>
              </div>
            ) : (
              <div className="pg-seg" role="tablist">
                <button type="button" role="tab" aria-selected={activeTab === 'deposit'} className={activeTab === 'deposit' ? 'on' : ''} onClick={() => switchTab('deposit')}>
                  <ArrowDownCircle size={15} /> Deposit
                </button>
                <button type="button" role="tab" aria-selected={activeTab === 'withdraw'} className={activeTab === 'withdraw' ? 'on' : ''} onClick={() => switchTab('withdraw')}>
                  <ArrowUpCircle size={15} /> Withdraw
                </button>
              </div>
            )}
          </div>
          {!feeMode && activeTab === 'deposit' && feeOwedNow > 0 && (
            <button type="button" className="fee-switch" onClick={enterFeeMode}>
              <Receipt size={14} /> You owe {formatCurrency(feeOwedNow, 'USD')} in fees <span>{tr('Pay fee instead')} <ArrowRight size={13} /></span>
            </button>
          )}

          <div>
            {feeMode && feeOwedNow > 0 && (
              <div className="fee-owed" data-testid="fee-owed">
                <span>{tr('You owe')} <b className="mono">{formatCurrency(feeOwedNow, 'USD')}</b> {tr('in fees')}</span>
                <button type="button" className="fee-owed-btn" onClick={() => { setAmount(feeOwedNow.toFixed(2)); setFormError('') }} data-testid="fee-use-full">{tr('Use the full amount')}</button>
              </div>
            )}
            <label className="pg-label" htmlFor="tx-amount">{tr('Amount (USD)')}</label>
            <input
              id="tx-amount"
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => { setAmount(e.target.value); setFormError('') }}
              placeholder="0.00"
              className="pg-input pg-input-xl"
            />
            {!feeMode && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                <span className="u-fs-12_c-text-muted">
                  {amount && parseFloat(amount) > 0 && equivCurrency !== 'USD'
                    ? `≈ ${formatCurrency(parseFloat(amount), equivCurrency)}`
                    : 'Show equivalent in'}
                </span>
                <SelectMenu size="sm" ariaLabel={tr('Show equivalent in')} value={equivCurrency} onChange={setEquivCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
              </div>
            )}
            {activeTab === 'deposit' && !feeMode && (settings.depositMin || settings.depositMax) && (
              <p className="u-fs-11_5_c-text-muted_m-0-0-14">
                {settings.depositMin ? `Min ${formatMoney(settings.depositMin)}` : ''}{settings.depositMin && settings.depositMax ? ' · ' : ''}{settings.depositMax ? `Max ${formatMoney(settings.depositMax)}` : ''}
              </p>
            )}
            {activeTab === 'withdraw' && (settings.withdrawalMin || settings.withdrawalMax) && (
              <p className="u-fs-11_5_c-text-muted_m-0-0-14">
                {settings.withdrawalMin ? `Min ${formatMoney(settings.withdrawalMin)}` : ''}{settings.withdrawalMin && settings.withdrawalMax ? ' · ' : ''}{settings.withdrawalMax ? `Max ${formatMoney(settings.withdrawalMax)}` : ''}
              </p>
            )}

            {formError && <div className="form-error" style={{ margin: '-8px 0 14px' }}>{formError}</div>}

            {activeTab === 'deposit' && !feeMode && <BonusOffers amount={amount} />}
            {activeTab === 'withdraw' && lockedBonus > 0 && (
              <p className="bo-note" style={{ margin: '-6px 0 14px' }}>
                <Lock size={12} /> {tr('Withdrawable now')}: <b className="mono">{formatMoney(withdrawableNow)}</b> · {tr('Locked bonus')}: <b className="mono">{formatMoney(lockedBonus)}</b>
              </p>
            )}

            {activeTab === 'deposit' ? (
              <>
                {settings.depositInstructions && (
                  <p className="u-fs-12_c-text-muted_m-4-0-14">{settings.depositInstructions}</p>
                )}
                {parseFloat(amount) >= LARGE_ACCOUNT_THRESHOLD && (
                  <p className="u-fs-12_c-text-muted_m-4-0-14">
                    Deposits this size are set up personally — your account manager will reach out directly.
                  </p>
                )}
                {enabledDepositMethods.length > 0 && (
                  <div className="u-mb-6">
                    <label className="u-x5klzse">
                      How you're sending funds
                    </label>
                    <MethodPicker methods={enabledDepositMethods} selected={depositMethod} onSelect={setDepositMethod} chain={depositChain} onChainSelect={setDepositChain} />
                    {CRYPTO_CHAINS[depositMethod] && (
                      <div className="u-mb-10">
                        <label className="u-x5klzse" id="dep-network-label">{tr('Network')}</label>
                        <SelectMenu testId="deposit-network" ariaLabel={tr('Network')} value={depositChain} onChange={setDepositChain} options={depositChains.map((chain) => ({ value: chain, label: chain }))} />
                      </div>
                    )}
                    <p className="dep-next" data-testid="dep-next">
                      <ArrowRight size={13} aria-hidden="true" /> {feeMode ? tr('Next: you will see where to send the payment, and add your proof.') : tr('Next: you will see where to send the funds, and add your proof.')}
                    </p>
                  </div>
                )}
                <button className="btn-primary pg-start-btn" disabled={busy} onClick={() => handleSubmit('deposit')}>
                  <ArrowDownCircle size={16} /> {feeMode ? tr('Pay fee') : 'Request deposit'}
                </button>
              </>
            ) : (
              <>
                {settings.withdrawalInstructions && (
                  <p className="u-fs-12_c-text-muted_m-4-0-14">{settings.withdrawalInstructions}</p>
                )}
                {needsKyc && (
                  <p className="u-fs-12_c-accent-bright_m-4-0-14">
                    Withdrawals require identity verification. <Link to="/kyc" style={{ color: 'inherit', textDecoration: 'underline' }}>{tr('Verify your identity')}</Link> first.
                  </p>
                )}
                {hasOutstandingFee && (
                  <p className="u-fs-12_c-accent-bright_m-4-0-14">
                    You have an outstanding fee. <Link to="/balance?fees=1" style={{ color: 'inherit', textDecoration: 'underline' }}>Clear it from your Fee Balance</Link> before withdrawing.
                  </p>
                )}
                {enabledWithdrawalMethods.length > 0 && (
                  <div className="u-mb-6">
                    <label className="u-x5klzse">
                      Payout method
                    </label>
                    <MethodPicker
                      methods={boundWallet ? enabledWithdrawalMethods.filter((m) => m === boundWallet.method || m === 'bank') : enabledWithdrawalMethods}
                      selected={withdrawalMethod} onSelect={setWithdrawalMethod} chain={withdrawalChain} onChainSelect={setWithdrawalChain}
                    />
                    {withdrawalMethod === 'bank' && currentUser.kycEnhanced?.status !== 'verified' ? (
                      <p className="u-fs-12_c-accent-bright_m-0">
                        Bank withdrawal needs enhanced verification.{' '}
                        <Link to="/kyc" style={{ color: 'inherit', textDecoration: 'underline' }}>Submit it</Link> first.
                      </p>
                    ) : withdrawalMethod !== 'bank' && !boundWallet ? (
                      <p className="u-fs-12_c-accent-bright_m-0">
                        Bind a withdrawal wallet before your first crypto withdrawal — it's a one-time setup.{' '}
                        <Link to="/settings" style={{ color: 'inherit', textDecoration: 'underline' }}>Bind one now</Link>.
                      </p>
                    ) : withdrawalMethod !== 'bank' && boundWallet ? (
                      <div style={{ padding: '9px 11px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', fontSize: 12.5 }}>
                        <div style={{ color: 'var(--text-muted)', marginBottom: 3 }}>
                          Sending to your bound {boundWallet.chain} wallet — every withdrawal goes only here.
                        </div>
                        <div style={{ wordBreak: 'break-all' }}>{boundWallet.address}</div>
                      </div>
                    ) : (
                      <>
                        {CRYPTO_CHAINS[withdrawalMethod] && (
                          <div className="u-mb-10">
                            <SelectMenu testId="withdrawal-network" ariaLabel={tr('Network')} value={withdrawalChain} onChange={setWithdrawalChain} options={withdrawalChains.map((chain) => ({ value: chain, label: chain }))} />
                          </div>
                        )}
                        <input
                          type="text"
                          value={destinationAddress}
                          onChange={(e) => setDestinationAddress(e.target.value)}
                          placeholder={withdrawalMethod === 'bank' ? 'Account number, bank name' : tr('Wallet address')}
                          className="pg-field"
                        />
                        {CRYPTO_CHAINS[withdrawalMethod] && (
                          <p className="u-fs-11_c-text-muted_m-6-0-0">
                            Double-check the address matches the {withdrawalChain} network — funds sent to the wrong network can't be recovered.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
                <button className="btn-primary pg-start-btn" disabled={busy} onClick={() => handleSubmit('withdrawal')}>
                  <ArrowUpCircle size={16} /> Request withdrawal
                </button>
              </>
            )}
          </div>
        </div>

        <aside className="dz-side">
          <div className={'dz-card pk-sec' + (ptab === 'request' ? ' on' : '')}>
            <div className="dz-label"><Wallet size={13} style={{ marginRight: 6, verticalAlign: -2 }} />{tr('Your balance (approved only)')}</div>
            <div className="dz-num mono">{formatMoney(accountBalance)}</div>
            {defaultCurrency.code !== 'USD' && <div className="dz-muted">≈ {formatCurrency(accountBalance, defaultCurrency.code)}</div>}
            <div className="dz-label u-mt-14"><Hourglass size={13} style={{ marginRight: 6, verticalAlign: -2 }} />Pending requests</div>
            <div className="dz-num mono">{myPendingCount}</div>
          </div>
          <div className={'dz-card pk-sec' + (ptab === 'request' ? ' on' : '')}>
            <div className="dz-card-head"><h3>{tr('How it works')}</h3></div>
            <ol className="pg-steps">
              {activeTab === 'withdraw' && !feeMode ? (
                <>
                  <li><b>1</b><span>{tr('Submit your request here.')}</span></li>
                  <li><b>2</b><span>We check your details and wallet.</span></li>
                  <li><b>3</b><span>{tr('Your account manager reviews it.')}</span></li>
                  <li><b>4</b><span>{tr('Once approved, your balance updates.')}</span></li>
                </>
              ) : (
                <>
                  <li><b>1</b><span>{tr('Choose the amount and network here.')}</span></li>
                  <li><b>2</b><span>{tr('Send the funds to the address on the next screen.')}</span></li>
                  <li><b>3</b><span>{tr('Add proof: a screenshot or the transaction ID.')}</span></li>
                  <li><b>4</b><span>{tr('Your account manager reviews it. Your balance updates once it is approved.')}</span></li>
                </>
              )}
            </ol>
          </div>
        </aside>
      </div>

      <div className={'dz-card pk-sec' + (ptab === 'recent' ? ' on' : '')}>
        <div className="dz-card-head"><h3>{tr('Your recent requests')}</h3><Link to="/transaction-history">{tr('Full history')} <ArrowRight size={12} /></Link></div>
          {myRequests.length === 0 ? (
            <div className="dz-empty">{tr('No requests yet.')}</div>
          ) : (
            <div className="stagger-in">
              {myRequests.slice(0, 12).map((t) => {
                const wasCorrected = t.requestedAmount != null && t.requestedAmount !== t.amount
                return (
                  <div
                    key={t.id}
                    className={'entity-card ' + (t.status !== 'approved' ? 'entity-card-accent-pending' : t.type === 'deposit' ? 'entity-card-accent-profit' : '') + ' u-cur-pointer' + (t.status === 'pending' && lifecycleLine(t) ? ' has-lc' : '')}
                    onClick={() => setViewingTx(t)}
                  >
                    <div className="icon-badge"><RequestTypeIcon type={t.type} /></div>
                    <div className="entity-card-body">
                      <div className="entity-card-title">{formatType(t.type)}</div>
                      <div className="entity-card-meta">
                        <span>{formatDate(t.date)}</span>
                        {coinLine(t, METHOD_LABELS) && <span className="bb-coin">{coinLine(t, METHOD_LABELS)}</span>}
                        {t.recordedBySupport && <SupportTag by={t.recordedByAdminName} />}
                        {t.status === 'pending' && !t.clientConfirmed && (t.type === 'deposit' || t.type === 'fee_payment') && (
                          <Link className="dpf-rowlink" to={`/deposit-proof/${t.id}`} onClick={(e) => e.stopPropagation()}>{tr('Add proof')}</Link>
                        )}
                        {wasCorrected && (
                          <span className="u-c-accent-bright">
                            You requested {formatMoney(t.requestedAmount)} — your account manager confirmed {formatMoney(t.amount)} was received
                          </span>
                        )}
                      </div>
                    </div>
                    {t.status === 'pending' && <TxLine t={t} tr={tr} className="lc-full" />}
                    <div className="u-xuh9xj3">
                      <div className="mono-inline" style={{ fontSize: 15 }}>{formatMoney(t.amount)}</div>
                      <span className={'status-pill bb-status bb-' + statusTone(t) + ' status-' + t.status}><i aria-hidden="true" />{statusLabel(t)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        <p className="dz-muted u-mt-10">
          Looking for your complete account activity, including session results and fees? See{' '}
          <Link to="/transaction-history" style={{ color: 'var(--accent-bright)' }}>Transaction History</Link>.
        </p>
      </div>
      <TransactionDetailModal transaction={viewingTx} isAdmin={false} onClose={() => setViewingTx(null)} />
      {confirm && (() => {
        const isWithdrawal = confirm.type === 'withdrawal'
        const coinName = METHOD_LABELS[isWithdrawal ? withdrawalMethod : depositMethod] || ''
        const chainName = isWithdrawal
          ? (withdrawalMethod !== 'bank' && boundWallet ? boundWallet.chain : (CRYPTO_CHAINS[withdrawalMethod] ? withdrawalChain : ''))
          : (CRYPTO_CHAINS[depositMethod] ? depositChain : '')
        const coinText = coinName + (chainName ? ' · ' + chainName : '')
        const address = isWithdrawal ? (withdrawalMethod !== 'bank' && boundWallet ? boundWallet.address : destinationAddress.trim()) : ''
        const facts = [
          { label: tr('Amount'), value: formatMoney(confirm.value) },
          ...(coinText ? [{ label: isWithdrawal ? tr('Payout method') : tr('Sending with'), value: coinText }] : []),
          ...(address ? [{ label: tr('Sent to'), value: address, mono: true }] : [])
        ]
        const typedAddress = isWithdrawal && !(withdrawalMethod !== 'bank' && boundWallet)
        return (
          <ConfirmDialog
            open
            title={isWithdrawal ? tr('Request this withdrawal?') : feeMode ? tr('Pay this fee?') : tr('Request this deposit?')}
            description={isWithdrawal
              ? tr('Your account manager reviews it, sends the payout and confirms it. Your balance changes only once it is confirmed.')
              : feeMode
                ? tr('Next you will see where to send the payment and add your proof. Nothing is cleared until your account manager confirms it.')
                : tr('Next you will see where to send the funds and add your proof. Nothing is credited until your account manager confirms it.')}
            facts={facts}
            warning={isWithdrawal && chainName ? tr("Funds sent to the wrong network can't be recovered.") : undefined}
            checkLabel={typedAddress ? tr('I have checked the address and the network.') : undefined}
            confirmLabel={isWithdrawal ? tr('Request withdrawal') : feeMode ? tr('Yes, pay this fee') : tr('Yes, request deposit')}
            error={confirmError}
            onConfirm={runConfirmed}
            onCancel={() => { setConfirm(null); setConfirmError('') }}
          />
        )
      })()}
    </Layout>
  )
}
