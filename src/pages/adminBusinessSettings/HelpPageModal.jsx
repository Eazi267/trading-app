import Modal from '../../components/Modal.jsx'
import { inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function HelpPageModal({ handleAddQA, openModal, qaAnswer, qaQuestion, setOpenModal, setQaAnswer, setQaQuestion, settings, updateSettings }) {
  return (
    <Modal open={openModal === 'help'} onClose={() => setOpenModal(null)} title="Edit help page" description="Add new Q&A for the help page.">
        <label style={labelStyle}>
          Question
          <input type="text" value={qaQuestion} onChange={(e) => setQaQuestion(e.target.value)} style={inputStyle} placeholder="Enter question" />
        </label>
        <label style={{ ...labelStyle, display: 'block', marginTop: 10 }}>
          Answer
          <input type="text" value={qaAnswer} onChange={(e) => setQaAnswer(e.target.value)} style={inputStyle} placeholder="Enter answer" />
        </label>
        <div className="u-mt-10">
          <button className="tx-btn deposit u-p-8-14_fs-13" onClick={handleAddQA}>Add new Q&amp;A</button>
        </div>

        {settings.helpQA.length > 0 && (
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {settings.helpQA.map((qa) => (
              <div key={qa.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)' }}>
                <div>
                  <div className="u-fs-13_fw-600">{qa.question}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{qa.answer}</div>
                </div>
                <button className="tx-btn withdraw" style={{ padding: '4px 9px', fontSize: 11, flex: 'none' }} onClick={() => updateSettings({ helpQA: settings.helpQA.filter((q) => q.id !== qa.id) })}>Remove</button>
              </div>
            ))}
          </div>
        )}
      </Modal>
  )
}
