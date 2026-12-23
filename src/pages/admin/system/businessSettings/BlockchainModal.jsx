import Modal from '../../../../components/Modal.jsx'
import ToggleSwitch from '../../../../components/ToggleSwitch.jsx'
import { ModalSaveButton, inputStyle, labelStyle } from './shared.jsx'

// Extracted from AdminBusinessSettings.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function BlockchainModal({ blockchainProviderName, blockchainSaved, flashBlockchain, openModal, setBlockchainProviderName, setOpenModal, settings, updateSettings }) {
  return (
    <Modal
        open={openModal === 'blockchain'}
        onClose={() => setOpenModal(null)}
        title="Blockchain verification"
        description="No deposit is verified automatically yet — this is stored and ready for when a real provider is connected."
      >
        <div className="u-xhkpowp">
          <span>
            <strong className="u-fs-13_5">Automatic verification enabled</strong>
            <div className="u-fs-12_c-text-muted">
              Off by default. Turning this on does not make deposits verify automatically today — it just marks
              crypto deposits with a clear "no provider connected" status instead of leaving that blank, so
              nothing is silently skipped once a provider is wired in.
            </div>
          </span>
          <ToggleSwitch checked={settings.blockchainVerificationEnabled} onChange={(val) => updateSettings({ blockchainVerificationEnabled: val })} />
        </div>

        <p className="u-xiut06i">
          Real verification needs a backend to hold a payment processor's API key (Coinbase Commerce, NOWPayments,
          BitPay, or similar) and a real, uniquely-generated receiving address per deposit. This platform
          deliberately never displays a receiving address on its own — that pattern only becomes trustworthy with
          a real processor confirming it, not before.
        </p>

        <label style={labelStyle}>
          Provider name (for your reference)
          <input
            type="text"
            placeholder="e.g. Coinbase Commerce"
            value={blockchainProviderName}
            onChange={(e) => setBlockchainProviderName(e.target.value)}
            style={inputStyle}
          />
        </label>
        <ModalSaveButton onClick={() => { updateSettings({ blockchainProviderName }); flashBlockchain() }} saved={blockchainSaved} />
      </Modal>
  )
}
