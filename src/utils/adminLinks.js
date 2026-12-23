// Every link between admin pages is built HERE (Stage 47), so related pages are joined the same way everywhere
// and a future change to page addresses (for example swapping internal numbers for public IDs) is a one-file edit.
//
//   clientPath(5, { tab: 'support' })        -> /admin/users/5?tab=support
//   clientPath(5, { tab: 'money', tx: 52 })  -> opens that transaction on the client's Money tab
//   casePath(12)                             -> that case open in Support > Conversations
//   fixesPath({ clientId: 5, caseId: 12 })   -> Support > Fixes & approvals, with the request form open for that client and case
//   auditPath({ clientId: 5 })               -> the Audit Log, showing only that client

// The tabs of the client page. 'money' also shows fees and transactions.
export const CLIENT_TABS = ['overview', 'trading', 'money', 'support', 'account', 'contact', 'activity']

function withQuery(base, query) {
  const params = new URLSearchParams()
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  })
  const text = params.toString()
  return text ? `${base}?${text}` : base
}

export function clientPath(userId, { tab, tx, fix } = {}) {
  return withQuery(`/admin/users/${userId}`, { tab: tab && tab !== 'overview' ? tab : undefined, tx, fix })
}

export function casePath(caseId) {
  return withQuery('/admin/support', { case: caseId })
}

export function fixesPath({ clientId, caseId } = {}) {
  return withQuery('/admin/support', { tab: 'fixes', client: clientId, case: caseId })
}

export function auditPath({ clientId } = {}) {
  return withQuery('/admin/audit-log', { client: clientId })
}
