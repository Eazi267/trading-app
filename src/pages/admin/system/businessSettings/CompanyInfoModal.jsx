import Modal from '../../../../components/Modal.jsx'
import { ModalSaveButton, inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function CompanyInfoModal({ companyInfo, companySaved, flashCompany, openModal, setCompanyInfo, setOpenModal, updateSettings }) {
  return (
    <Modal open={openModal === 'company'} onClose={() => setOpenModal(null)} title="Edit company info">
        <label style={labelStyle}>
          Company address
          <textarea rows={2} value={companyInfo.companyAddress} onChange={(e) => setCompanyInfo({ ...companyInfo, companyAddress: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
        </label>
        <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
          <label style={{ ...labelStyle, flex: 1 }}>
            Phone
            <input type="text" value={companyInfo.companyPhone} onChange={(e) => setCompanyInfo({ ...companyInfo, companyPhone: e.target.value })} style={inputStyle} />
          </label>
          <label style={{ ...labelStyle, flex: 1 }}>
            Email
            <input type="email" value={companyInfo.companyEmail} onChange={(e) => setCompanyInfo({ ...companyInfo, companyEmail: e.target.value })} style={inputStyle} />
          </label>
        </div>
        <label style={{ ...labelStyle, display: 'block', marginTop: 12 }}>
          Page title (meta head)
          <input type="text" value={companyInfo.metaTitle} onChange={(e) => setCompanyInfo({ ...companyInfo, metaTitle: e.target.value })} style={inputStyle} />
        </label>
        <label style={{ ...labelStyle, display: 'block', marginTop: 12 }}>
          Page description (meta head)
          <textarea rows={2} value={companyInfo.metaDescription} onChange={(e) => setCompanyInfo({ ...companyInfo, metaDescription: e.target.value })} style={{ ...inputStyle, resize: 'vertical' }} />
        </label>
        <ModalSaveButton onClick={() => { updateSettings(companyInfo); flashCompany() }} saved={companySaved} />
      </Modal>
  )
}
