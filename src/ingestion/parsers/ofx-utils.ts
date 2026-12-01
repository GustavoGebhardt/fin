/** Utilitários para parsear OFX SGML (formato bancário brasileiro). */

export function ofxField(block: string, tag: string): string | undefined {
  const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`));
  return m?.[1]?.trim();
}

/** Data OFX `20260602000000[-3:BRT]` → Date (UTC, início do dia). */
export function parseOfxDate(raw: string): Date {
  const y = Number(raw.slice(0, 4));
  const mo = Number(raw.slice(4, 6));
  const d = Number(raw.slice(6, 8));
  return new Date(Date.UTC(y, mo - 1, d));
}

/** Data CSV `DD/MM/YYYY` → Date (UTC, início do dia). */
export function parseBrDate(raw: string): Date {
  const [d, m, y] = raw.split("/").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
