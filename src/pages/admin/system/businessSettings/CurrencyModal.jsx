import { CURRENCIES } from '../../../../config/currencies.js'
import Modal from '../../../../components/Modal.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function CurrencyModal({ openModal, setOpenModal, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'currency'} onClose={() => setOpenModal(null)} title="Currency setup" description="Site-wide default equivalent currency. Clients can override their own in their profile settings. USD always stays the real, stored balance.">
        <div className="u-d-flex_fd-column_gap-8">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              onClick={() => updateSettings({ currencyCode: c.code, currencySymbol: c.symbol })}
              className="tx-btn"
              style={{
                padding: '10px 14px', fontSize: 13.5, justifyContent: 'space-between',
                background: settings.currencyCode === c.code ? 'var(--accent-bright)' : 'var(--bg)',
                border: '1px solid ' + (settings.currencyCode === c.code ? 'var(--accent-bright)' : 'var(--border)'),
                color: settings.currencyCode === c.code ? '#fff' : 'var(--text)'
              }}
            >
              <span>{c.name} ({c.code})</span><span>{c.symbol}</span>
            </button>
          ))}
        </div>
      </Modal>
  )
}
