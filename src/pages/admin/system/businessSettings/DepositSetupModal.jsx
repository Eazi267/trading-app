import { CRYPTO_CHAINS, METHOD_LABELS, orderedChains } from '../../../../config/paymentMethods.js'
import { Coins, ChevronUp, ChevronDown, ArrowUpToLine } from 'lucide-react'
import Modal from '../../../../components/Modal.jsx'
import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { METHOD_ICONS, ModalSaveButton, inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function DepositSetupModal({ cryptoInfoDraft, cryptoInfoSaved, depositCfg, depositSaved, flashCryptoInfo, flashDeposit, openModal, setCryptoInfoDraft, setDepositCfg, setOpenModal, settings, updateSettings }) {
  // Stage 58: the order networks are listed in for clients. The first one is pre-selected. Saved as soon as it changes.
  const order = settings.depositNetworkOrder || {}
  function moveNetwork(method, from, to) {
    const list = orderedChains(method, order)
    if (to < 0 || to >= list.length || from === to) return
    const next = [...list]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    updateSettings({ depositNetworkOrder: { ...order, [method]: next } })
  }
  function resetNetworkOrder(method) {
    const rest = { ...order }
    delete rest[method]
    updateSettings({ depositNetworkOrder: rest })
  }
  return (
    <Modal open={openModal === 'deposit'} onClose={() => setOpenModal(null)} title="Deposit setup">
        <div className="u-mb-16_pb-16_border-bottom-1-solid-var-border">
          <div style={{ ...labelStyle, marginBottom: 8 }}>Payment methods clients can indicate</div>
          <div className="stagger-in u-d-flex_fd-column_gap-8">
            {[
              { id: 'usdt', label: 'USDT' },
              { id: 'btc', label: 'BTC' },
              { id: 'bank', label: 'Bank Transfer' }
            ].map((m) => {
              const Icon = METHOD_ICONS[m.id] || Coins
              return (
                <div key={m.id} className="entity-card entity-card--compact">
                  <div className="icon-badge"><Icon size={16} /></div>
                  <div className="entity-card-body">
                    <div className="entity-card-title entity-card-title--sm">{m.label}</div>
                  </div>
                  <ToggleSwitch
                    checked={!!settings.depositMethods[m.id]}
                    onChange={(val) => updateSettings({ depositMethods: { ...settings.depositMethods, [m.id]: val } })}
                  />
                </div>
              )
            })}
          </div>
          <p className="u-fs-11_5_c-text-muted_m-10-0-0">
            This is metadata only, for your own reconciliation — no wallet address or bank account is shown to
            clients on the platform. Coordinate actual payment details through your own channels, then approve
            the deposit here once received.
          </p>
        </div>

        <div className="u-mb-16_pb-16_border-bottom-1-solid-var-border" data-testid="network-order">
          <div style={{ ...labelStyle, marginBottom: 4 }}>Network order</div>
          <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 10px' }}>
            The order networks are listed for clients on the deposit form, the withdrawal form and when binding a wallet.
            <b> The first one is pre-selected.</b> Use the arrows to move a network, or "Make first". Changes save by themselves.
          </p>
          {Object.keys(CRYPTO_CHAINS).map((method) => {
            const list = orderedChains(method, order)
            const isDefault = !order[method]
            return (
              <div key={method} className="u-mb-14">
                <div className="no-head">
                  <span>{METHOD_LABELS[method]}</span>
                  {!isDefault && <button type="button" className="no-reset" onClick={() => resetNetworkOrder(method)}>Back to the built-in order</button>}
                </div>
                <ol className="no-list">
                  {list.map((chain, i) => (
                    <li key={chain} className={'no-row' + (i === 0 ? ' first' : '')} data-chain={chain}>
                      <span className="no-n">{i + 1}</span>
                      <span className="no-name">{chain}</span>
                      {i === 0 && <span className="no-badge">Pre-selected</span>}
                      {i > 0 && (
                        <button type="button" className="no-first" onClick={() => moveNetwork(method, i, 0)} aria-label={`Make ${chain} first`} title="Make first">
                          <ArrowUpToLine size={14} />
                        </button>
                      )}
                      <button type="button" className="no-arrow" disabled={i === 0} onClick={() => moveNetwork(method, i, i - 1)} aria-label={`Move ${chain} up`}>
                        <ChevronUp size={16} />
                      </button>
                      <button type="button" className="no-arrow" disabled={i === list.length - 1} onClick={() => moveNetwork(method, i, i + 1)} aria-label={`Move ${chain} down`}>
                        <ChevronDown size={16} />
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            )
          })}
        </div>

        <div className="u-mb-16_pb-16_border-bottom-1-solid-var-border">
          <div style={{ ...labelStyle, marginBottom: 4 }}>Network reference info (shown to clients)</div>
          <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 10px' }}>
            Optional card shown under the payment method picker once a client selects a crypto method and network —
            e.g. what a genuine contract address looks like, lookalike-token warnings, or network-specific notes.
            Reference info only: this never becomes a receiving address clients send funds to.
          </p>
          {Object.keys(CRYPTO_CHAINS).map((method) => (
            <div key={method} className="u-mb-14">
              <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>{METHOD_LABELS[method]}</div>
              {orderedChains(method, order).map((chain) => (
                <label key={chain} style={{ ...labelStyle, display: 'block', marginBottom: 8 }}>
                  {chain}
                  <textarea
                    rows={2}
                    placeholder="e.g. Genuine USDT-TRC20 contract: TXLAQ... — never send to an address that doesn't match this."
                    value={cryptoInfoDraft[method]?.[chain] || ''}
                    onChange={(e) =>
                      setCryptoInfoDraft((prev) => ({
                        ...prev,
                        [method]: { ...prev[method], [chain]: e.target.value }
                      }))
                    }
                    style={{ ...inputStyle, resize: 'vertical' }}
                  />
                </label>
              ))}
            </div>
          ))}
          <ModalSaveButton onClick={() => { updateSettings({ cryptoDepositInfo: cryptoInfoDraft }); flashCryptoInfo() }} saved={cryptoInfoSaved} />
        </div>

        <div className="u-d-flex_gap-10">
          <label style={{ ...labelStyle, flex: 1 }}>
            Minimum deposit
            <input type="number" min="0" value={depositCfg.depositMin} onChange={(e) => setDepositCfg({ ...depositCfg, depositMin: e.target.value })} style={inputStyle} />
          </label>
          <label style={{ ...labelStyle, flex: 1 }}>
            Maximum deposit
            <input type="number" min="0" value={depositCfg.depositMax} onChange={(e) => setDepositCfg({ ...depositCfg, depositMax: e.target.value })} style={inputStyle} />
          </label>
        </div>
        <label style={{ ...labelStyle, display: 'block', marginTop: 12 }}>
          Instructions shown on the deposit form
          <textarea rows={3} value={depositCfg.depositInstructions} onChange={(e) => setDepositCfg({ ...depositCfg, depositInstructions: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
        </label>
        <ModalSaveButton
          onClick={() => { updateSettings({ depositMin: Number(depositCfg.depositMin) || 0, depositMax: Number(depositCfg.depositMax) || 0, depositInstructions: depositCfg.depositInstructions }); flashDeposit() }}
          saved={depositSaved}
        />
      </Modal>
  )
}
