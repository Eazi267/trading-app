// The admin writes the deposit details as free text. Pull out the wallet address / account number
// (the first long unbroken token) so the client can copy exactly that.
// Shared by the deposit form and the "add proof" screen (Stage 58).
export function depositAddressOf(text) {
  const m = String(text || '').match(/[A-Za-z0-9][A-Za-z0-9._:-]{19,}/)
  return m ? m[0] : null
}
