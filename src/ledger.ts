// Jirani's own books, kept as a double-entry ledger (amounts in cents).
//
// Customers pay shops straight to the shop's M-Pesa till or in cash, so
// Jirani never holds anyone's money. The ledger records only what moves
// between shops and Jirani: daily passes, pass refunds and pay-per-sale fees.
// Every transaction must balance: total debits = total credits.
//
// Accounts:
//   mpesa:paybill          money Jirani has received on its paybill (asset)
//   receivable:<shopId>    fees a pay-per-sale shop owes Jirani (asset)
//   deferred:<shopId>      today's pass, not yet earned (liability: refunded if no sale)
//   revenue:pass           earned daily passes
//   revenue:commission     earned pay-per-sale fees

export interface LedgerLine {
  account: string
  debit: number // cents
  credit: number // cents
}

export type LedgerKind = 'pass_paid' | 'pass_earned' | 'pass_refunded' | 'commission' | 'commission_paid'

export interface LedgerTx {
  id: string
  ref: string // M-Pesa receipt, order code or pass id; never changes
  kind: LedgerKind
  shopId: string
  orderId?: string
  at: number
  lines: LedgerLine[]
}

export const PAYBILL = 'mpesa:paybill'
export const receivable = (shopId: string) => `receivable:${shopId}`
export const deferred = (shopId: string) => `deferred:${shopId}`

/** One balanced two-line entry: debit one account, credit another. */
export function entry(kind: LedgerKind, shopId: string, ref: string, debit: string, credit: string, amount: number, extra: Partial<LedgerTx> = {}): LedgerTx {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`Ledger amount must be a positive whole number of cents, got ${amount}`)
  return {
    id: `${kind}:${ref}`,
    ref,
    kind,
    shopId,
    at: Date.now(),
    lines: [
      { account: debit, debit: amount, credit: 0 },
      { account: credit, debit: 0, credit: amount },
    ],
    ...extra,
  }
}

export const balanced = (tx: LedgerTx) => tx.lines.reduce((s, l) => s + l.debit - l.credit, 0) === 0

/**
 * Add transactions to the ledger. A transaction whose id is already there is
 * skipped, so the same event (e.g. an M-Pesa callback sent twice) is never
 * counted twice.
 */
export function post(ledger: LedgerTx[], txs: LedgerTx[]): LedgerTx[] {
  const seen = new Set(ledger.map((t) => t.id))
  const fresh: LedgerTx[] = []
  for (const tx of txs) {
    if (!balanced(tx)) throw new Error(`Unbalanced ledger transaction ${tx.id}`)
    if (seen.has(tx.id)) continue
    seen.add(tx.id)
    fresh.push(tx)
  }
  return fresh.length ? [...fresh, ...ledger] : ledger
}

/** Debit-positive balance of one account. */
export const balance = (ledger: LedgerTx[], account: string) =>
  ledger.reduce((s, t) => s + t.lines.reduce((a, l) => (l.account === account ? a + l.debit - l.credit : a), 0), 0)

/** What a shop owes Jirani right now (pay-per-sale fees not yet paid), in cents. */
export const owedBy = (ledger: LedgerTx[], shopId: string) => balance(ledger, receivable(shopId))
