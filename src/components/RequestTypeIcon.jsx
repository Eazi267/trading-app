import { ArrowDownCircle, ArrowUpCircle, Receipt } from 'lucide-react'

// The round icon for a deposit, withdrawal or fee payment row (client history and the admin resolved list).
export default function RequestTypeIcon({ type }) {
  if (type === 'deposit') return <ArrowDownCircle size={17} />
  if (type === 'fee_payment') return <Receipt size={17} />
  return <ArrowUpCircle size={17} />
}
