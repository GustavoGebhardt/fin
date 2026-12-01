/** Known institutions, offered as suggestions in the account form (free text is still allowed). */
export const INSTITUICOES: ReadonlyArray<string> = [
  "Nubank",
  "Sicredi",
  "Mercado Pago",
  "Itaú",
  "Inter",
  "Banco do Brasil",
  "Caixa",
  "Bradesco",
  "Santander",
  "C6 Bank",
  "PicPay",
  "XP",
  "BTG",
];

/** One- or two-letter badge for an account. */
export function siglaDaInstituicao(nome: string | null | undefined, fallback: string): string {
  const base = (nome || fallback).trim();
  const partes = base.split(/\s+/).filter(Boolean);
  if (partes.length >= 2) return (partes[0][0] + partes[1][0]).toUpperCase();
  return base.slice(0, 2).toUpperCase();
}
