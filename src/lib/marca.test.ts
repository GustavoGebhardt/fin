import { describe, expect, it } from "vitest";
import { logoUrl, marcaDaDescricao } from "./marca";

describe("marcaDaDescricao", () => {
  it.each([
    ["iFood — Japonês", "iFood"],
    ["iFood *Restaurante", "iFood"],
    ["PAG*Uber Trip", "Uber"],
    ["Pix enviado — Drogasil", "Drogasil"],
    ["Supermercado Angeloni", "Supermercado Angeloni"],
    ["Posto Shell", "Posto Shell"],
    ["Notebook (1/10)", "Notebook"],
    ["Streaming (fixo)", "Streaming"],
    ["Amazon Marketplace", "Amazon Marketplace"],
    ["Padaria (via MCP)", "Padaria"],
    ["NETFLIX.COM 0800 123", "NETFLIX.COM"],
  ])("%s → %s", (desc, marca) => {
    expect(marcaDaDescricao(desc)).toBe(marca);
  });

  it.each(["Salário", "Pagamento de fatura", "Aporte na reserva", "Conciliação / saldo inicial", "", "123"])(
    "sem marca: %s",
    (desc) => {
      expect(marcaDaDescricao(desc)).toBeNull();
    },
  );
});

describe("logoUrl", () => {
  it("sem chave não pede nada", () => {
    expect(logoUrl("iFood", undefined)).toBeNull();
  });
  it("monta a URL por nome com fallback 404 e sem valor/data", () => {
    const url = logoUrl("Pix enviado — Drogasil", "pk_teste")!;
    expect(url.startsWith("https://img.logo.dev/name/Drogasil?")).toBe(true);
    expect(url).toContain("fallback=404");
  });
});
