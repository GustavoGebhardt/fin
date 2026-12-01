import { describe, it, expect } from "vitest";
import {
  type LedgerEntry,
  assertBalanced,
  accountBalance,
  UnbalancedEntryError,
} from "./ledger";

function entry(
  id: string,
  postings: LedgerEntry["postings"],
): LedgerEntry {
  return { id, occurredOn: new Date("2026-06-01"), postings };
}

describe("assertBalanced", () => {
  it("aceita evento que fecha em zero (débito = crédito)", () => {
    const e = entry("e1", [
      { accountId: "despesa:mercado", kind: "despesa", amount: 5000n },
      { accountId: "conta:nubank", kind: "corrente", amount: -5000n },
    ]);
    expect(() => assertBalanced(e)).not.toThrow();
  });

  it("rejeita evento desbalanceado", () => {
    const e = entry("e2", [
      { accountId: "despesa:mercado", kind: "despesa", amount: 5000n },
      { accountId: "conta:nubank", kind: "corrente", amount: -4999n },
    ]);
    expect(() => assertBalanced(e)).toThrow(UnbalancedEntryError);
  });
});

describe("accountBalance", () => {
  it("compra no crédito aumenta a dívida; pagamento zera (cartão = passivo)", () => {
    const compra = entry("c1", [
      { accountId: "despesa:gadgets", kind: "despesa", amount: 20000n },
      { accountId: "cartao:nubank", kind: "cartao", amount: -20000n },
    ]);
    const pagamento = entry("p1", [
      { accountId: "cartao:nubank", kind: "cartao", amount: 20000n },
      { accountId: "conta:nubank", kind: "corrente", amount: -20000n },
    ]);

    // Só a compra: cartão tem saldo -20000 (dívida de 200,00)
    expect(accountBalance([compra], "cartao:nubank")).toBe(-20000n);
    // Compra + pagamento: dívida volta a zero
    expect(accountBalance([compra, pagamento], "cartao:nubank")).toBe(0n);
    // A conta corrente foi debitada no pagamento
    expect(accountBalance([compra, pagamento], "conta:nubank")).toBe(-20000n);
  });
});
