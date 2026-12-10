import { CRYPTO_CHAINS, METHOD_LABELS } from '../../config/paymentMethods.js'
import { Coins } from 'lucide-react'
import Modal from '../../components/Modal.jsx'
import ToggleSwitch from '../../components/ToggleSwitch.jsx'
import { METHOD_ICONS, ModalSaveButton, inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function DepositSetupModal({ cryptoInfoDraft, cryptoInfoSaved, depositCfg, depositSaved, flashCryptoInfo, flashDeposit, openModal, setCryptoInfoDraft, setDepositCfg, setOpenModal, settings, updateSettings }) {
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
              {CRYPTO_CHAINS[method].map((chain) => (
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
