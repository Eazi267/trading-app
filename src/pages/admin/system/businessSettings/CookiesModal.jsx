import Modal from '../../../../components/Modal.jsx'
import { defaultLegalHtml } from '../../../../config/legalDefaults.js'
import { ModalSaveButton, inputStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function CookiesModal({ brand, cookieHtml, cookieSaved, flashCookie, openModal, setCookieHtml, setOpenModal, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'cookies'} onClose={() => setOpenModal(null)} title="Cookie policy page" description="Accepts HTML, shown on the public /cookies page. Leave empty to show the standard template. It is a general template, not legal advice: have a lawyer review it.">
        <div className="u-d-flex_jc-flex-end_mb-6">
          <button className="tx-btn u-p-5-10_fs-11_5" onClick={() => setCookieHtml(defaultLegalHtml('cookies', brand.name, settings.companyAddress))}>
            Load the standard template to edit
          </button>
        </div>
        <textarea rows={9} value={cookieHtml} onChange={(e) => setCookieHtml(e.target.value)} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'monospace', fontSize: 12 }} />
        <ModalSaveButton onClick={() => { updateSettings({ cookiePolicyHtml: cookieHtml }); flashCookie() }} saved={cookieSaved} />
      </Modal>
  )
}
