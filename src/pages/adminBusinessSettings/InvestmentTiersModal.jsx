import Modal from '../../components/Modal.jsx'
import { Plus, Trash2 } from 'lucide-react'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function InvestmentTiersModal({ addTier, addVipTier, openModal, removeTier, removeVipTier, setOpenModal, settings, updateTierField, updateTierRange }) {
  return (
    <Modal
        open={openModal === 'tiers'}
        onClose={() => setOpenModal(null)}
        title="Investment tiers"
        description="How many tiers exist, their names, deposit bands, max leverage, and max payout — all editable here. Changes apply to every page immediately, including sessions clients open after this."
      >
        <div className="stagger-in u-d-flex_fd-column_gap-14">
          {settings.tiers.map((tier, i) => (
            <div key={tier.id} className="panel u-m-0">
              <div className="u-xgkehmh">
                <div className="u-d-flex_gap-8_ai-center">
                  <input
                    type="text" value={tier.name}
                    onChange={(e) => updateTierField('tiers', i, 'name', e.target.value)} className="u-x1j58pr"
                  />
                  <button
                    onClick={() => removeTier(i)}
                    disabled={settings.tiers.length <= 1}
                    style={{ padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: settings.tiers.length <= 1 ? 'var(--text-muted)' : 'var(--danger)', cursor: settings.tiers.length <= 1 ? 'not-allowed' : 'pointer', flex: 'none' }}
                    title={settings.tiers.length <= 1 ? 'At least one tier must exist' : 'Remove tier'}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="responsive-grid-2 u-d-grid_grid-template-column-1fr-1fr_gap-8">
                  <label className="u-fs-11_5_c-text-muted">
                    Min deposit (USD)
                    <input
                      type="number" value={tier.minDeposit}
                      onChange={(e) => updateTierField('tiers', i, 'minDeposit', Number(e.target.value))} className="u-x12n61w"
                    />
                  </label>
                  <label className="u-fs-11_5_c-text-muted">
                    Max deposit (USD)
                    <input
                      type="number" value={tier.maxDeposit}
                      onChange={(e) => updateTierField('tiers', i, 'maxDeposit', Number(e.target.value))} className="u-x12n61w"
                    />
                  </label>
                  <label className="u-fs-11_5_c-text-muted">
                    Max leverage
                    <input
                      type="number" value={tier.leverageRange.max}
                      onChange={(e) => updateTierRange('tiers', i, 'leverageRange', 'max', Number(e.target.value))} className="u-x12n61w"
                    />
                  </label>
                  <label className="u-fs-11_5_c-text-muted">
                    Max payout (× starting amount)
                    <input
                      type="number" value={tier.maxPayoutMultiplier}
                      onChange={(e) => updateTierField('tiers', i, 'maxPayoutMultiplier', Number(e.target.value))} className="u-x12n61w"
                    />
                  </label>
                  <label className="u-fs-11_5_c-text-muted">
                    Default duration (days)
                    <input
                      type="number" value={tier.durationDays}
                      onChange={(e) => updateTierField('tiers', i, 'durationDays', Number(e.target.value))} className="u-x12n61w"
                    />
                  </label>
                  <label className="u-fs-11_5_c-text-muted">
                    Max duration (days)
                    <input
                      type="number" value={tier.durationRange.max}
                      onChange={(e) => updateTierRange('tiers', i, 'durationRange', 'max', Number(e.target.value))} className="u-x12n61w"
                    />
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
        <button className="tx-btn u-mt-12_p-9-16_fs-13" onClick={addTier}>
          <Plus size={14} /> Add tier
        </button>

        <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>VIP tiers</div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 12px' }}>
            Hidden — never shown in a client's own picker. Assign one to a specific client from their account page.
          </p>
          <div className="stagger-in u-d-flex_fd-column_gap-14">
            {settings.vipTiers.map((tier, i) => (
              <div key={tier.id} className="panel u-m-0">
                <div className="u-xgkehmh">
                  <div className="u-d-flex_gap-8_ai-center">
                    <input
                      type="text" value={tier.name}
                      onChange={(e) => updateTierField('vipTiers', i, 'name', e.target.value)} className="u-x1j58pr"
                    />
                    <button
                      onClick={() => removeVipTier(i)}
                      style={{ padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--danger)', cursor: 'pointer', flex: 'none' }}
                      title="Remove VIP tier"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="responsive-grid-2 u-d-grid_grid-template-column-1fr-1fr_gap-8">
                    <label className="u-fs-11_5_c-text-muted">
                      Min deposit (USD)
                      <input
                        type="number" value={tier.minDeposit}
                        onChange={(e) => updateTierField('vipTiers', i, 'minDeposit', Number(e.target.value))} className="u-x12n61w"
                      />
                    </label>
                    <label className="u-fs-11_5_c-text-muted">
                      Max deposit (blank = no limit)
                      <input
                        type="number"
                        value={Number.isFinite(tier.maxDeposit) ? tier.maxDeposit : ''}
                        placeholder="No limit"
                        onChange={(e) => updateTierField('vipTiers', i, 'maxDeposit', e.target.value === '' ? Infinity : Number(e.target.value))} className="u-x12n61w"
                      />
                    </label>
                    <label className="u-fs-11_5_c-text-muted">
                      Max leverage
                      <input
                        type="number" value={tier.leverageRange.max}
                        onChange={(e) => updateTierRange('vipTiers', i, 'leverageRange', 'max', Number(e.target.value))} className="u-x12n61w"
                      />
                    </label>
                    <label className="u-fs-11_5_c-text-muted">
                      Max payout (× starting amount)
                      <input
                        type="number" value={tier.maxPayoutMultiplier}
                        onChange={(e) => updateTierField('vipTiers', i, 'maxPayoutMultiplier', Number(e.target.value))} className="u-x12n61w"
                      />
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button className="tx-btn u-mt-12_p-9-16_fs-13" onClick={addVipTier}>
            <Plus size={14} /> Add VIP tier
          </button>
        </div>
      </Modal>
  )
}
