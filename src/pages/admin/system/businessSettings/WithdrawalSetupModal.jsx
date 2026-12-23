import { Coins } from 'lucide-react'
import Modal from '../../../../components/Modal.jsx'
import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { METHOD_ICONS, ModalSaveButton, inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function WithdrawalSetupModal({ flashWithdrawal, openModal, setOpenModal, setWithdrawalCfg, settings, updateSettings, withdrawalCfg, withdrawalSaved }) {
  return (
    <Modal open={openModal === 'withdrawal'} onClose={() => setOpenModal(null)} title="Withdrawal setup">
        <div className="u-mb-16_pb-16_border-bottom-1-solid-var-border">
          <div style={{ ...labelStyle, marginBottom: 8 }}>Payout methods clients can choose from</div>
          <div className="stagger-in u-d-flex_fd-column_gap-8">
            {[
              { id: 'usdt', label: 'USDT' },
              { id: 'btc', label: 'BTC' },
              { id: 'bank', label: 'Bank Account', note: 'Requires enhanced verification (proof of address) from the client, on top of basic ID.' }
            ].map((m) => {
              const Icon = METHOD_ICONS[m.id] || Coins
              return (
                <div key={m.id} className="entity-card entity-card--compact" style={{ alignItems: m.note ? 'flex-start' : 'center' }}>
                  <div className="icon-badge"><Icon size={16} /></div>
                  <div className="entity-card-body">
                    <div className="entity-card-title entity-card-title--sm">{m.label}</div>
                    {m.note && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{m.note}</div>}
                  </div>
                  <ToggleSwitch
                    checked={!!settings.withdrawalMethods[m.id]}
                    onChange={(val) => updateSettings({ withdrawalMethods: { ...settings.withdrawalMethods, [m.id]: val } })}
                  />
                </div>
              )
            })}
          </div>
          <p className="u-fs-11_5_c-text-muted_m-10-0-0">
            Crypto methods don't move real crypto — the client provides a destination address and you fulfill it
            manually, same as every other withdrawal on this platform.
          </p>
        </div>

        <div className="u-d-flex_gap-10">
          <label style={{ ...labelStyle, flex: 1 }}>
            Minimum withdrawal
            <input type="number" min="0" value={withdrawalCfg.withdrawalMin} onChange={(e) => setWithdrawalCfg({ ...withdrawalCfg, withdrawalMin: e.target.value })} style={inputStyle} />
          </label>
          <label style={{ ...labelStyle, flex: 1 }}>
            Maximum withdrawal
            <input type="number" min="0" value={withdrawalCfg.withdrawalMax} onChange={(e) => setWithdrawalCfg({ ...withdrawalCfg, withdrawalMax: e.target.value })} style={inputStyle} />
          </label>
        </div>
        <label style={{ ...labelStyle, display: 'block', marginTop: 12 }}>
          Instructions shown on the withdrawal form
          <textarea rows={3} value={withdrawalCfg.withdrawalInstructions} onChange={(e) => setWithdrawalCfg({ ...withdrawalCfg, withdrawalInstructions: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
        </label>
        <ModalSaveButton
          onClick={() => { updateSettings({ withdrawalMin: Number(withdrawalCfg.withdrawalMin) || 0, withdrawalMax: Number(withdrawalCfg.withdrawalMax) || 0, withdrawalInstructions: withdrawalCfg.withdrawalInstructions }); flashWithdrawal() }}
          saved={withdrawalSaved}
        />
      </Modal>
  )
}
