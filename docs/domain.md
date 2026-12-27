# Domain

The app answers two different questions and never mixes them:

- **What did I spend, and on what?** Purchase date and category (behavior).
- **What will leave the account, and when?** Cash flow, card bills and installments (forecast).

Code, tables and screens use the Portuguese domain terms below.

## Glossary

| Term | Meaning |
|---|---|
| **Livre de verdade** | Headline number: checking balances − open card debt − future installments. Investments are excluded. Always derived, never stored. |
| **Lançamento** | A ledger entry: one event made of postings that sum to zero. |
| **Fatura** | A credit card bill. Its status (open, closed, partially paid, paid) is derived. |
| **Ciclo (F/V)** | A card's closing day (fechamento) and due day (vencimento). They decide which bill a purchase belongs to. |
| **Parcelamento** | An installment plan. The first installment is real; the future ones are projections. |
| **A-receber** | Money someone owes the household (reimbursement). It offsets a full-value expense without changing it. |
| **Contraparte** | A person with a two-way balance (they owe us or we owe them). |
| **Rateio / pass-through** | A split expense / an expense fully reimbursed (real spending = 0). |
| **Baixa** | Writing off an a-receber as a loss. Manual only. |
| **Fixo** | A recurring monthly expense. It feeds the month's committed floor. The registered amount is the forecast; posting may use the billed amount. Optional start month, due day and note. Archive instead of delete. |
| **Eixos** | Each leaf category has two axes: *necessidade/supérfluo* (need/want) and *fixo/variável* (fixed/variable). |
| **Projeto (tag)** | A dimension that crosses categories, e.g. a wedding or a trip. |
| **Titular** | Holder of a real account. Accounts without holders belong to everyone. |
| **Conciliação** | Comparing the derived balance with the bank's real balance. |
| **Fila de confirmação** | Imported or agent-proposed transactions waiting for human approval. |

## Ledger model

- Double-entry and append-only: nothing is edited or deleted. A correction is a **reversal**
  (estorno) entry, and an edit is a reversal plus a new entry in the same transaction.
- Money is integer cents (`bigint`). Splits and installments distribute the remainder explicitly,
  so no cent is ever lost.
- Account kinds: `corrente` (asset), `cartao` (liability, with a billing cycle), `investimento`
  (asset), `despesa` and `renda` (results), `a_receber` (asset), `ajuste` (opening balance and
  reconciliation).
- Technical accounts follow id conventions: `despesa:<category>`, `a_receber:<counterparty>`,
  `despesa:iof`, `despesa:perdas`, `ajuste:conciliacao`, `renda`.

| Event | Postings | Builder (`src/domain/entries.ts`) |
|---|---|---|
| Purchase | expense ↑ / checking or card ↓ | `montarDespesa` |
| Purchase with IOF | expense (net of IOF) ↑, IOF ↑ / source ↓ | `montarDespesa({ iof })` |
| Split / pass-through | full expense, plus a-receber ↑ / expense contra | `montarDespesa({ reembolso })` |
| Reimbursement received | checking or card ↑ / a-receber ↓ | `montarReembolso` |
| Transfer, bill payment, investment | destination ↑ / source ↓ | `montarTransferencia` |
| Write-off | loss ↑ / a-receber ↓ | `montarBaixa` |
| Reconciliation / opening balance | account ± delta / adjustment ∓ delta | `montarAjuste` |

## Invariants

| # | Invariant |
|---|---|
| **I1** | Amounts are always parsed deterministically. AI never reads or computes a monetary value. |
| **I2** | The value of a transaction is never edited to model a split or reimbursement: the full value stays and an a-receber offsets it. |
| **I3** | The bank is the truth: balances are reconciled against the real balance and differences are shown. |
| **I4** | Two views that never collapse: **cash** (full value, when it leaves the account) and **behavior** (net of reimbursements). |
| **I5** | A card is a liability account. The date money leaves is derived from the cycle, never typed. |
| **I6** | Investing is a transfer, never an expense. |
| **I7** | Human in the loop: nothing imported or proposed by an agent reaches the balances without confirmation. |
| **I8** | Every import is idempotent: the same transaction imported again never duplicates. |
| **I9** | Privacy: bank data is never sent to third parties together with identity. |

## Business rules

- **R1 — Due date of a card purchase.** With closing day F and due day V: a purchase before day F
  closes in that month's bill, otherwise in the next one. The due date is the first day V after the
  closing date. Example (F=25, V=2): 20/05 → closes 25/05 → due 02/06; 26/05 → closes 25/06 → due 02/07.
- **R1b — Installments.** Installment 1 follows R1; installment k falls k−1 months later. Every
  installment inherits the plan's category.
- **R2 — Account balance.** Opening balance + confirmed movements. Purchases increase card debt and
  payments reduce it. Investments are the sum of contributions (no returns).
- **R3 — Open card debt.** The sum of card balances: closed unpaid bills plus the open bill.
- **R4 — Future installments.** Only installments due after the current open bill, because the
  ones already billed are in R3.
- **R5 — Livre de verdade.** Checking balances − R3 − R4.
- **R6 — Month floor.** Recurring expenses not yet posted this month + this month's installments.
  Fixos with `starts_at` after the queried month stay out of the pending floor. The pending amount
  uses the registered forecast; the ledger records the billed amount when it differs.
  "Livre para o variável" = livre − committed.
- **R7 — Two views.** Cash uses the full value; behavior uses the value minus reimbursements received.
- **R8 — IOF.** Folded into the purchase and kept separately only for reporting.
- **R9 — Card credits.** A "payment received" on a card is either the holder's payment (with a
  matching debit in checking) or a reimbursement from a third party.

## Lifecycles

```
Bill (fatura):        open → closed → paid  (or partially paid)
A-receber:            open → partial → settled;  open/partial → written off (manual; reversible)
Staging transaction:  pending → confirmed | discarded   (only confirmed items affect balances)
```

## Main views

| Screen | Content | Rule |
|---|---|---|
| Início | Livre de verdade, upcoming bills, latest transactions | R5 |
| Mês (previsão) | Committed amount and what is free for variable spending | R6 |
| Faturas | Open and closed bills per card, with status | R1, R3 |
| Relatórios | Spending by category and by axis, IOF | R7 |
| Projetos | Cost per project | — |
| Evolução | Month-over-month totals | — |
| Contrapartes | Who owes whom | R9 |
| Conciliação | Derived vs real balance | I3 |
| Confirmação | Queue of imported/proposed transactions | I7 |
| Investimentos | Total invested per destination | I6 |
