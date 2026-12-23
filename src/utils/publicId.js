// Stage 48: row ids reach the website as scrambled tokens such as iK3M7Q0D2, never as plain numbers
// (see server/src/utils/publicIds.js). The website never decodes them — it only passes them back
// unchanged. This helper just recognises one, so a page address like ?client=… can be checked
// before it is used, instead of being turned into a number with Number(...).
export const PUBLIC_ID_RE = /^i[0-9A-HJKMNP-TV-Z]{8}$/
export const isPublicId = (v) => typeof v === 'string' && PUBLIC_ID_RE.test(v)
