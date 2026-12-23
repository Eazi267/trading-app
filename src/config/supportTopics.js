// The help menu for opening a support case: pick a service, then the specific
// problem. Picking one pre-fills the subject and tells the client what detail
// helps most. The case is still stored under one of the server's three
// categories (account / general / other), so no backend change is needed.
export const SUPPORT_TOPICS = [
  {
    id: 'deposits', label: 'Deposits', hint: 'Adding money to your account', category: 'account',
    subs: [
      { id: 'not-credited', label: 'My deposit has not been credited', tip: 'Include the amount, date and the transaction ID (PM-D-…).' },
      { id: 'wrong-amount', label: 'Wrong amount was credited', tip: 'Tell us the amount you sent and the amount shown.' },
      { id: 'pending-long', label: 'Deposit pending for too long', tip: 'Include the transaction ID and when you made the request.' },
      { id: 'declined', label: 'Deposit was declined', tip: 'Include the transaction ID and any reason shown.' },
      { id: 'how', label: 'How do I make a deposit?', tip: 'Tell us which step you are stuck on.', category: 'general' }
    ]
  },
  {
    id: 'withdrawals', label: 'Withdrawals', hint: 'Taking money out', category: 'account',
    subs: [
      { id: 'pending', label: 'Withdrawal is still pending', tip: 'Include the transaction ID and the date requested.' },
      { id: 'declined', label: 'Withdrawal was declined', tip: 'Include the transaction ID and any reason shown.' },
      { id: 'wallet', label: 'Change or fix my withdrawal wallet', tip: 'Tell us what needs to change. Never send your wallet password or seed phrase.' },
      { id: 'limits', label: 'Questions about limits or fees', tip: 'Tell us the amount you want to withdraw.', category: 'general' }
    ]
  },
  {
    id: 'investments', label: 'Investments', hint: 'Sessions, tiers and payouts', category: 'account',
    subs: [
      { id: 'session-issue', label: 'Problem with an active session', tip: 'Include the session ID or the instrument and start time.' },
      { id: 'result', label: 'Question about a session result', tip: 'Include the session ID and what you expected.' },
      { id: 'tier', label: 'Tier or minimum amount question', tip: 'Tell us the amount and tier you are looking at.', category: 'general' },
      { id: 'custom', label: 'Request a tailored session', tip: 'Tell us the amount and duration you have in mind.', category: 'general' }
    ]
  },
  {
    id: 'balance', label: 'Balance & statements', hint: 'Figures that look wrong', category: 'account',
    subs: [
      { id: 'mismatch', label: 'My balance looks wrong', tip: 'Tell us the figure you see and the one you expected.' },
      { id: 'fees', label: 'Question about a fee', tip: 'Include the date and amount of the fee.' },
      { id: 'statement', label: 'I need a statement or record', tip: 'Tell us the date range you need.', category: 'general' }
    ]
  },
  {
    id: 'account', label: 'Account & security', hint: 'Login, profile and safety', category: 'account',
    subs: [
      { id: 'login', label: "I can't log in", tip: 'Tell us what happens when you try. Never send your password.' },
      { id: 'email', label: 'Change my email or phone', tip: 'Tell us what should change.' },
      { id: 'verify', label: 'Verification / KYC help', tip: 'Tell us which step or document you are stuck on.' },
      { id: 'suspicious', label: 'Suspicious activity on my account', tip: 'Describe what you noticed and when.' }
    ]
  },
  {
    id: 'referrals', label: 'Referrals & bonuses', hint: 'Invites and rewards', category: 'general',
    subs: [
      { id: 'bonus-missing', label: 'A referral bonus is missing', tip: 'Tell us who you referred and when they deposited.' },
      { id: 'link', label: 'Problem with my referral link', tip: 'Tell us what happens when someone opens it.' },
      { id: 'how', label: 'How do bonuses work?', tip: 'Tell us what you would like explained.' }
    ]
  },
  {
    id: 'other', label: 'Something else', hint: 'Anything not listed', category: 'other',
    subs: [
      { id: 'feedback', label: 'Feedback or suggestion', tip: 'Tell us what would make Pulse better.', category: 'general' },
      { id: 'other', label: 'Another question', tip: 'Describe what you need help with.' }
    ]
  }
]

// The topics the admin set in Business Settings > Support page; empty means the built-in list above.
export function activeSupportTopics(settings) {
  const list = settings?.supportTopics
  return Array.isArray(list) && list.length > 0 ? list : SUPPORT_TOPICS
}

// Help-centre answers whose category matches a support topic (by its name or id), so the person can try them
// before opening a case. The admin links them simply by giving a question the same category as the topic.
export function faqForTopic(helpQA, topic, max = 4) {
  const names = new Set([String(topic.label || '').trim().toLowerCase(), String(topic.id || '').toLowerCase()])
  return (helpQA || [])
    .filter((q) => !q.hidden && q.category && names.has(String(q.category).trim().toLowerCase()))
    .slice(0, max)
}
