/**
 * Logo do estabelecimento a partir da descrição do gasto.
 *
 * Usa o CDN do logo.dev por NOME de marca (`img.logo.dev/name/:marca`), que
 * busca a marca mais próxima. A descrição bancária é ruidosa ("PAG*IFOOD",
 * "Pix enviado — Drogasil", "Notebook (1/10)"), então primeiro extraímos um
 * palpite de marca; sem palpite razoável, nada é pedido (fica o fallback).
 *
 * Privacidade (I9): só o palpite de marca sai do app — nunca valor, data ou conta.
 */

/** Prefixos de adquirente/meio de pagamento que antecedem o nome da loja. */
const PREFIXOS = [
  /^pix (enviado|recebido|agendado)\s*[—–-]?\s*/i,
  /^(compra|pagamento|pagto|pgto) (no |com )?(d[ée]bito|cr[ée]dito|cart[ãa]o)\s*[—–-]?\s*/i,
  /^(transfer[êe]ncia|ted|doc)\s+(enviada|recebida)?\s*[—–-]?\s*/i,
  /^(pag|pg|mp|ifd|dl|ec|pp|sumup|stone|cielo|rede|pagseguro|mercadopago)\s*\*\s*/i,
];

/** Descrições que são movimento interno, não estabelecimento. */
const SEM_MARCA =
  /^(sal[áa]rio|renda|aporte|transfer[êe]ncia|pagamento de fatura|concilia[çc][ãa]o|ajuste|estorno|reembolso|saldo)/i;

/**
 * Palpite de marca a partir da descrição, ou `null` se não parece loja.
 * Ex.: "iFood — Japonês" → "iFood"; "PAG*Uber Trip" → "Uber"; "Posto Shell" → "Posto Shell".
 */
export function marcaDaDescricao(descricao: string | null | undefined): string | null {
  if (!descricao) return null;
  let s = descricao.trim();
  if (SEM_MARCA.test(s)) return null;
  for (const p of PREFIXOS) s = s.replace(p, "");
  s = s
    .replace(/\((\d+\/\d+|fixo|via [^)]*)\)/gi, "") // "(1/10)", "(fixo)", "(via MCP)"
    .replace(/\s*[—–|]\s.*$/, "") // "iFood — Japonês" → "iFood"
    .replace(/\s*\*.*$/, "") // "iFood *Restaurante" → "iFood"
    .replace(/\s+\d[\d\s./-]*$/, "") // números/datas no fim
    .replace(/\s{2,}/g, " ")
    .trim();
  if (s.length < 2 || !/[a-zà-ú]/i.test(s)) return null;
  // Uber Trip, Uber Eats… → a marca é a 1ª palavra quando a 2ª é genérica.
  s = s.replace(/^(\S+)\s+(trip|eats|br|brasil|ltda|s\.?a\.?|me|eireli|com|online|app)\b.*$/i, "$1");
  return s.slice(0, 40);
}

/** URL do logo no logo.dev (ou `null` sem chave/sem marca). 404 = sem logo. */
export function logoUrl(
  descricao: string | null | undefined,
  chavePublica: string | undefined,
): string | null {
  if (!chavePublica) return null;
  const marca = marcaDaDescricao(descricao);
  if (!marca) return null;
  const qs = new URLSearchParams({
    token: chavePublica,
    size: "64",
    format: "webp",
    retina: "true",
    fallback: "404",
  });
  return `https://img.logo.dev/name/${encodeURIComponent(marca)}?${qs}`;
}

/** Chave publicável do logo.dev (só no servidor; vai para o HTML como parte da URL). */
export function chaveLogoDev(): string | undefined {
  return process.env.LOGO_DEV_PUBLISHABLE_KEY || undefined;
}
