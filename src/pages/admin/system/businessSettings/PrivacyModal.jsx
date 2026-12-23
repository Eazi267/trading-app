import Modal from '../../../../components/Modal.jsx'
import { ModalSaveButton, SAMPLE_PRIVACY_HTML, inputStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function PrivacyModal({ flashPrivacy, openModal, privacyHtml, privacySaved, setOpenModal, setPrivacyHtml, updateSettings }) {
  return (
    <Modal open={openModal === 'privacy'} onClose={() => setOpenModal(null)} title="Privacy policy page" description="Accepts HTML — rendered as-is on the public /privacy page. Plain text with no tags works too.">
        <div className="u-d-flex_jc-flex-end_mb-6">
          <button
            className="tx-btn u-p-5-10_fs-11_5"
            onClick={() => setPrivacyHtml(SAMPLE_PRIVACY_HTML)}
          >
            Use sample as a starting point
          </button>
        </div>
        <textarea rows={9} value={privacyHtml} onChange={(e) => setPrivacyHtml(e.target.value)} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'monospace', fontSize: 12 }} />
        <p className="u-fs-11_c-text-muted_m-6-0-0">
          Common tags: <code>&lt;h2&gt;</code> heading, <code>&lt;p&gt;</code> paragraph, <code>&lt;ul&gt;&lt;li&gt;</code> bullet list, <code>&lt;strong&gt;</code> bold.
        </p>
        <ModalSaveButton onClick={() => { updateSettings({ privacyPolicyHtml: privacyHtml }); flashPrivacy() }} saved={privacySaved} />
      </Modal>
  )
}
