import { describe, it, expect } from "vitest";
import { dataCivil, hoje, hojeIso, inicioDoMes, mesCivil, mesInicioValido } from "./dates";

describe("dataCivil", () => {
  it("preserva o dia civil em qualquer fuso (ancora ao meio-dia)", () => {
    const d = dataCivil("2026-07-05");
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(6);
    expect(d.getDate()).toBe(5);
    expect(d.getHours()).toBe(12);
  });

  it("rejeita formatos que não são YYYY-MM-DD", () => {
    expect(() => dataCivil("05/07/2026")).toThrow(RangeError);
    expect(() => dataCivil("2026-7-5")).toThrow(RangeError);
    expect(() => dataCivil("")).toThrow(RangeError);
  });
});

describe("inicioDoMes", () => {
  it("retorna a janela [início, próximo mês) em UTC", () => {
    const { inicio, proximo } = inicioDoMes(new Date(Date.UTC(2026, 6, 15)));
    expect(inicio.toISOString()).toBe("2026-07-01T00:00:00.000Z");
    expect(proximo.toISOString()).toBe("2026-08-01T00:00:00.000Z");
  });

  it("vira o ano em dezembro", () => {
    const { proximo } = inicioDoMes(new Date(Date.UTC(2026, 11, 31)));
    expect(proximo.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});

describe("mesCivil", () => {
  it("formata o mês UTC como YYYY-MM", () => {
    expect(mesCivil(new Date(Date.UTC(2026, 11, 15)))).toBe("2026-12");
  });

  it("aceita só YYYY-MM com mês 01–12", () => {
    expect(mesInicioValido("2027-01")).toBe(true);
    expect(mesInicioValido("2027-13")).toBe(false);
    expect(mesInicioValido("2027-1")).toBe(false);
  });
});

describe("hoje", () => {
  it("usa o dia de Brasília, não o do relógio UTC do servidor", () => {
    // 31/10 às 22h em Brasília = 01h UTC do dia 01/11.
    const agora = new Date("2026-11-01T01:00:00Z");
    expect(hojeIso(agora)).toBe("2026-10-31");
    expect(inicioDoMes(hoje(agora)).inicio.toISOString()).toBe(
      "2026-10-01T00:00:00.000Z",
    );
  });
});
