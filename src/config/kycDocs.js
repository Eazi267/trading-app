// Verification documents. Every country can use the two standard types
// (National ID, Passport); some countries also accept local ones, e.g. a
// US Tax ID. Countries not on the list (or "Other") get just the standard two.
// `twoSided` decides whether the back of the document is requested.
export const DOC_TYPES = {
  passport: { label: 'Passport', twoSided: false },
  national_id: { label: 'National ID', twoSided: true },
  id: { label: 'National ID', twoSided: true },
  drivers_license: { label: "Driver's licence", twoSided: true },
  tax_id: { label: 'Tax ID (SSN / ITIN card or letter)', twoSided: false },
  nin_slip: { label: 'NIN slip', twoSided: false },
  voters_card: { label: "Voter's card", twoSided: true },
  ghana_card: { label: 'Ghana Card', twoSided: true },
  aadhaar: { label: 'Aadhaar card', twoSided: true },
  pan_card: { label: 'PAN card (tax ID)', twoSided: false },
  kra_pin: { label: 'KRA PIN certificate (tax ID)', twoSided: false },
  residence_permit: { label: 'Residence permit', twoSided: true },
  sin_letter: { label: 'SIN confirmation (tax ID)', twoSided: false },
  nino_letter: { label: 'National Insurance number letter', twoSided: false },
  proof_of_address: { label: 'Proof of address', twoSided: false }
}

export const STANDARD_DOCS = ['id', 'passport']

export const COUNTRY_DOCS = {
  'United States': ['tax_id', 'drivers_license'],
  Canada: ['drivers_license', 'sin_letter'],
  'United Kingdom': ['drivers_license', 'nino_letter', 'residence_permit'],
  Nigeria: ['nin_slip', 'voters_card', 'drivers_license'],
  Ghana: ['ghana_card', 'voters_card', 'drivers_license'],
  Kenya: ['kra_pin', 'drivers_license'],
  'South Africa': ['drivers_license'],
  India: ['aadhaar', 'pan_card', 'voters_card', 'drivers_license'],
  Germany: ['residence_permit'],
  France: ['residence_permit'],
  Australia: ['drivers_license'],
  'United Arab Emirates': ['residence_permit']
}

export function docLabel(type) {
  return DOC_TYPES[type]?.label || type
}

// Standard types the admin has left switched on (Business Settings),
// plus whatever this country adds on top. Never empty.
export function docsForCountry(country, adminAccepted) {
  const std = STANDARD_DOCS.filter((d) => !adminAccepted?.length || adminAccepted.includes(d))
  const extra = COUNTRY_DOCS[country] || []
  const all = [...std, ...extra]
  return all.length ? all : STANDARD_DOCS
}
