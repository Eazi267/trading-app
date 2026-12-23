import Modal from '../../../../components/Modal.jsx'
import { RotateCcw } from 'lucide-react'
import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function OtherSettingsModal({ openModal, resetSettings, setBrandName, setBrandTagline, setOpenModal, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'other'} onClose={() => setOpenModal(null)} title="Others" description="Other settings for the platform.">
        <div className="u-mb-16_pb-16_border-bottom-1-solid-var-border" data-testid="support-default-setting">
          <div className="entity-card entity-card--tight">
            <div className="entity-card-body">
              <div className="entity-card-title" style={{ fontSize: 13 }}>New accounts start with Support access on</div>
            </div>
            <ToggleSwitch
              checked={settings.supportAccessDefaultOn !== false}
              onChange={(val) => updateSettings({ supportAccessDefaultOn: val })}
            />
          </div>
          <p className="u-fs-11_5_c-text-muted_m-4-0-16">
            When on, every NEW client account starts with the standing Support access permission already switched on (Settings, Support access).
            The client is told on the sign-up page and in a notice in their account, it is in the audit log as a default, and they can reset it or switch it off at any time.
            Accounts that already exist are never changed. Switch this off if you want every client to opt in themselves.
          </p>
        </div>

        <label style={labelStyle}>
          Investment mode
          <select
            value={settings.investmentMode}
            onChange={(e) => updateSettings({ investmentMode: e.target.value })}
            style={inputStyle}
          >
            <option value="direct">Direct Mode</option>
            <option value="managed">Managed Mode</option>
          </select>
        </label>
        <p className="u-fs-11_5_c-text-muted_m-4-0-16">
          {settings.investmentMode === 'managed'
            ? "With Managed mode, a client's commitment moves out of their main balance immediately, but the session doesn't officially start until an admin begins it from the Requests queue or the client's page."
            : "With Direct mode, users can commit an amount and their session starts immediately — no admin action needed."}
        </p>

        <label style={labelStyle}>
          KYC status
          <select
            value={settings.kycEnabled ? 'on' : 'off'}
            onChange={(e) => updateSettings({ kycEnabled: e.target.value === 'on' })}
            style={inputStyle}
          >
            <option value="off">Off</option>
            <option value="on">On</option>
          </select>
        </label>
        <p className="u-fs-11_5_c-text-muted_m-4-0-16">
          When on, clients see a Verification page to upload an ID document, and it appears in the client's admin
          page for you to approve or reject.
        </p>

        {settings.kycEnabled && (
          <div className="u-mb-16_pb-16_border-bottom-1-solid-var-border">
            <div style={{ ...labelStyle, marginBottom: 8 }}>Accepted document types</div>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', margin: '0 0 8px' }}>Country-specific documents (for example a US Tax ID or Ghana Card) are added automatically for clients in those countries.</p>
            <div className="stagger-in u-d-flex_fd-column_gap-8">
              {[{ id: 'passport', label: 'Passport' }, { id: 'id', label: 'National ID' }].map((doc) => (
                <div key={doc.id} className="entity-card entity-card--tight">
                  <div className="entity-card-body">
                    <div className="entity-card-title" style={{ fontSize: 13 }}>{doc.label}</div>
                  </div>
                  <ToggleSwitch
                    checked={settings.kycAcceptedDocumentTypes.includes(doc.id)}
                    onChange={(val) => {
                      const next = val
                        ? [...settings.kycAcceptedDocumentTypes, doc.id]
                        : settings.kycAcceptedDocumentTypes.filter((d) => d !== doc.id)
                      if (next.length === 0) return // at least one type must stay accepted
                      updateSettings({ kycAcceptedDocumentTypes: next })
                    }}
                  />
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 10, justifyContent: 'space-between' }}>
              <span>
                <strong className="u-fs-13_5">Require back-side image</strong>
                <div className="u-fs-12_c-text-muted">Only applies to National ID — a passport's photo page is the whole document.</div>
              </span>
              <ToggleSwitch checked={settings.kycRequireBackSide} onChange={(val) => updateSettings({ kycRequireBackSide: val })} />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 6 }}>
          <div className="u-xhkpowp">
            <span>
              <strong className="u-fs-13_5">Referral program</strong>
              <div className="u-fs-12_c-text-muted">Client referral links, bonus campaigns, and the Referrals nav link.</div>
            </span>
            <ToggleSwitch checked={settings.showReferrals} onChange={(val) => updateSettings({ showReferrals: val })} />
          </div>
          <div className="u-xhkpowp">
            <span>
              <strong className="u-fs-13_5">VIP tiers</strong>
              <div className="u-fs-12_c-text-muted">Hidden higher tiers an admin can unlock for specific clients.</div>
            </span>
            <ToggleSwitch checked={settings.showVipTiers} onChange={(val) => updateSettings({ showVipTiers: val })} />
          </div>
          <div className="u-xhkpowp">
            <span>
              <strong className="u-fs-13_5">Demo mode</strong>
              <div className="u-fs-12_c-text-muted">Turn off once onboarding real clients.</div>
            </span>
            <ToggleSwitch checked={settings.demoModeEnabled} onChange={(val) => updateSettings({ demoModeEnabled: val })} />
          </div>
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
          <button
            className="tx-btn withdraw u-xu90e4u"
            onClick={() => { resetSettings(); setBrandName(settings.brandName); setBrandTagline(settings.brandTagline) }}
          >
            <RotateCcw size={14} /> Reset all settings to defaults
          </button>
        </div>
      </Modal>
  )
}
