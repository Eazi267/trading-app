// Stage 51 — starter questions for the Help centre (FAQ).
//
// Until the admin saves the Help centre editor for the first time (settings.helpQAStandIn is not false), and
// while the list is empty, these stand-in questions are shown on /help, on the front page and as quick answers
// in Support. The editor opens with them filled in, so the admin can reword, hide, delete or add to them.
// The first Save in the editor stores the admin's own list and switches the stand-ins off for good.
//
// The wording only states things Pulse really does (reviews, labels, logs). Edit anything that is different
// in your own business before going live.
export const STARTER_HELP_QA = [
  { id: 'starter-open-account', category: 'Account', hidden: false,
    question: 'How do I open an account?',
    answer: 'Press "Open an account" and fill in the short form. You do not need to choose a tier or make a deposit to sign up.' },
  { id: 'starter-deposit', category: 'Deposits', hidden: false,
    question: 'How do deposits work?',
    answer: 'Request a deposit from your Balance page. Our team reviews and approves it before it affects your balance.' },
  { id: 'starter-withdrawal', category: 'Withdrawals', hidden: false,
    question: 'How do I withdraw?',
    answer: 'Request a withdrawal from your Balance page. Each request is reviewed before it is paid out, and you can follow its status in your transaction history.' },
  { id: 'starter-session', category: 'Investments', hidden: false,
    question: 'What is a trading session?',
    answer: 'A session commits part of your available balance for a set number of days. Its result is calculated from real price movement and certified by a person before it reaches your balance.' },
  { id: 'starter-payout-limit', category: 'Investments', hidden: false,
    question: 'What does the payout limit mean?',
    answer: 'Each tier limits the most a session can pay out on a gain. Losses are never capped. The limit for a tier is shown on the tier before you start a session.' },
  { id: 'starter-result-waiting', category: 'Investments', hidden: false,
    question: 'Why is my session result still waiting?',
    answer: 'When a session ends, an account manager reviews and certifies the result first. Nothing posts to your balance unchecked.' },
  { id: 'starter-prices', category: 'General', hidden: false,
    question: 'Are the prices live?',
    answer: 'Every price is labelled "Live feed", "Feed delayed" or "Simulated". Check the label next to the price you are looking at.' },
  { id: 'starter-support', category: 'General', hidden: false,
    question: 'How do I contact support?',
    answer: 'Open a case from the Support page. Each case is tracked separately and replies appear in your notifications.' }
]

// True while the stand-in questions are what visitors see.
export function helpStandInActive(settings) {
  const own = Array.isArray(settings?.helpQA) ? settings.helpQA : []
  return own.length === 0 && settings?.helpQAStandIn !== false
}

// The questions to show everywhere on the client side: the admin's own list, or the stand-ins until they take over.
// Pass the translator (tr) when showing them to visitors: the built-in wording is translated, the admin's own wording
// is untouched (text that is not in the translation list comes back unchanged).
export function effectiveHelpQA(settings, tr) {
  const own = Array.isArray(settings?.helpQA) ? settings.helpQA : []
  const list = own.length > 0 ? own : helpStandInActive(settings) ? STARTER_HELP_QA : []
  return tr ? list.map((q) => ({ ...q, question: tr(q.question), answer: tr(q.answer) })) : list
}
