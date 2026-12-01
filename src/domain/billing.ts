/**
 * Ciclo de cartão e faturas (R1) — cartão = conta-passivo, vencimento DERIVADO
 * (I5). A data de saída do caixa nunca é digitada: é função pura do ciclo.
 *
 * Datas em UTC para não sofrer com fuso (a data é "de calendário").
 */
import { type Cents, ZERO } from "./money";
import { diaNoMesUTC } from "./dates";

export interface CicloCartao {
  /** Dia do fechamento da fatura (F). */
  readonly fechamento: number;
  /** Dia do vencimento (V). */
  readonly vencimento: number;
}

export interface Fatura {
  readonly fechamento: Date;
  readonly vencimento: Date;
}


/**
 * R1 — Em qual fatura cai uma compra no crédito.
 * Se `dia < F`, a fatura fecha em F do mês da compra; senão, no mês seguinte
 * (inclui o caso da compra no dia exato do fechamento → próxima fatura).
 * O vencimento é a 1ª data com dia V após o fechamento.
 */
export function faturaDaCompra(dataCompra: Date, ciclo: CicloCartao): Fatura {
  const y = dataCompra.getUTCFullYear();
  const m = dataCompra.getUTCMonth();
  const d = dataCompra.getUTCDate();

  const fechamentoNoMes = diaNoMesUTC(y, m, ciclo.fechamento);
  const fechamento =
    d < fechamentoNoMes.getUTCDate()
      ? fechamentoNoMes
      : diaNoMesUTC(y, m + 1, ciclo.fechamento);

  let vencimento = diaNoMesUTC(
    fechamento.getUTCFullYear(),
    fechamento.getUTCMonth(),
    ciclo.vencimento,
  );
  if (vencimento.getTime() <= fechamento.getTime()) {
    vencimento = diaNoMesUTC(
      fechamento.getUTCFullYear(),
      fechamento.getUTCMonth() + 1,
      ciclo.vencimento,
    );
  }
  return { fechamento, vencimento };
}

export interface CompraCredito {
  readonly data: Date;
  readonly valor: Cents;
  readonly descricao?: string;
}

export interface FaturaResumo {
  readonly fechamento: Date;
  readonly vencimento: Date;
  readonly total: Cents;
  /** Aberta = ainda acumulando (hoje antes do fechamento). */
  readonly aberta: boolean;
}

/** Agrupa compras nas suas faturas (por vencimento), somando os totais. */
export function agruparEmFaturas(
  compras: readonly CompraCredito[],
  ciclo: CicloCartao,
  hoje: Date,
): FaturaResumo[] {
  const porVencimento = new Map<string, { fechamento: Date; vencimento: Date; total: Cents }>();

  for (const c of compras) {
    const f = faturaDaCompra(c.data, ciclo);
    const chave = f.vencimento.toISOString().slice(0, 10);
    const atual =
      porVencimento.get(chave) ??
      { fechamento: f.fechamento, vencimento: f.vencimento, total: ZERO };
    atual.total += c.valor;
    porVencimento.set(chave, atual);
  }

  return [...porVencimento.values()]
    .map((f) => ({ ...f, aberta: hoje.getTime() < f.fechamento.getTime() }))
    .sort((a, b) => a.vencimento.getTime() - b.vencimento.getTime());
}

export type StatusFatura = "aberta" | "fechada" | "parcial" | "paga";

export interface FaturaComStatus extends FaturaResumo {
  readonly status: StatusFatura;
}

/**
 * S9 — atribui status às faturas dado o total já pago no cartão. Faturas fechadas
 * são quitadas em ordem de vencimento (FIFO): o dono paga integral, então o
 * comum é paga/fechada; "parcial" cobre o caso de pagamento incompleto. Faturas
 * abertas (ainda acumulando) não recebem pagamento.
 */
export function aplicarPagamentos(
  faturas: readonly FaturaResumo[],
  totalPago: Cents,
): FaturaComStatus[] {
  let restante = totalPago;
  return faturas.map((f) => {
    if (f.aberta) return { ...f, status: "aberta" };
    if (restante >= f.total) {
      restante -= f.total;
      return { ...f, status: "paga" };
    }
    if (restante > ZERO) {
      restante = ZERO;
      return { ...f, status: "parcial" };
    }
    return { ...f, status: "fechada" };
  });
}
