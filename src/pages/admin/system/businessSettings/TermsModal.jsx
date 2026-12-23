import Modal from '../../../../components/Modal.jsx'
import { defaultLegalHtml } from '../../../../config/legalDefaults.js'
import { ModalSaveButton, inputStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function TermsModal({ brand, flashTerms, openModal, setOpenModal, setTermsHtml, settings, termsHtml, termsSaved, updateSettings }) {
  return (
    <Modal open={openModal === 'terms'} onClose={() => setOpenModal(null)} title="Terms of service page" description="Accepts HTML, shown on the public /terms page. Leave empty to show the standard template. It is a general template, not legal advice: have a lawyer review it.">
        <div className="u-d-flex_jc-flex-end_mb-6">
          <button className="tx-btn u-p-5-10_fs-11_5" onClick={() => setTermsHtml(defaultLegalHtml('terms', brand.name, settings.companyAddress))}>
            Load the standard template to edit
          </button>
        </div>
        <textarea rows={9} value={termsHtml} onChange={(e) => setTermsHtml(e.target.value)} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'monospace', fontSize: 12 }} />
        <ModalSaveButton onClick={() => { updateSettings({ termsHtml: termsHtml }); flashTerms() }} saved={termsSaved} />
      </Modal>
  )
}
