import FileDropInput from '../../../../components/FileDropInput.jsx'
import { LOGO_ICONS } from '../../../../context/SettingsContext.jsx'
import Modal from '../../../../components/Modal.jsx'
import { ModalSaveButton, inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function LogoModal({ brandName, brandSaved, brandTagline, flashBrand, handleFileUpload, openModal, setBrandName, setBrandTagline, setOpenModal, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'logo'} onClose={() => setOpenModal(null)} title="Setup site logo and icon" description="Brand name, tagline, and the logo shown across the platform.">
        <label style={labelStyle}>
          Business name
          <input type="text" value={brandName} onChange={(e) => setBrandName(e.target.value)} style={inputStyle} />
        </label>
        <label style={{ ...labelStyle, display: 'block', marginTop: 12 }}>
          Tagline
          <input type="text" value={brandTagline} onChange={(e) => setBrandTagline(e.target.value)} style={inputStyle} />
        </label>

        <div className="u-mt-14">
          <div style={{ ...labelStyle, marginBottom: 6 }}>Logo mark (used unless a logo image is uploaded below)</div>
          <div className="u-d-flex_gap-8_wrap-wrap">
            {Object.entries(LOGO_ICONS).map(([key, Icon]) => (
              <button
                key={key}
                onClick={() => updateSettings({ logoIconKey: key })}
                className="tx-btn"
                style={{
                  width: 40, height: 40, flex: 'none', padding: 0,
                  background: settings.logoIconKey === key ? 'var(--accent-bright)' : 'var(--bg)',
                  border: '1px solid ' + (settings.logoIconKey === key ? 'var(--accent-bright)' : 'var(--border)'),
                  color: settings.logoIconKey === key ? '#fff' : 'var(--text)'
                }}
                aria-label={key}
              >
                <Icon size={17} />
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 20, marginTop: 16, flexWrap: 'wrap' }}>
          <div className="u-w-200">
            <FileDropInput
              label="Logo image"
              value={settings.logoImageDataUrl}
              onFile={(file) => handleFileUpload('logoImageDataUrl', file)}
              onClear={() => updateSettings({ logoImageDataUrl: null })}
            />
          </div>
          <div className="u-w-200">
            <FileDropInput
              label="Favicon"
              value={settings.faviconDataUrl}
              onFile={(file) => handleFileUpload('faviconDataUrl', file)}
              onClear={() => updateSettings({ faviconDataUrl: null })}
            />
          </div>
        </div>

        <ModalSaveButton
          onClick={() => {
            updateSettings({ brandName: brandName.trim() || settings.brandName, brandTagline: brandTagline.trim() })
            flashBrand()
          }}
          saved={brandSaved}
        />
      </Modal>
  )
}
