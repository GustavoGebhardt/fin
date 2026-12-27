import { describe, it, expect } from "vitest";
import { visaoAposClique } from "./visao-selecao";

const usuarios = [
  { id: "gustavo", name: "Gustavo" },
  { id: "amanda", name: "Amanda" },
];

describe("visaoAposClique", () => {
  it("clicar em Amanda com Gustavo selecionado troca direto para Amanda", () => {
    expect(visaoAposClique(usuarios, "amanda")).toEqual({
      todos: false,
      selecionados: ["amanda"],
      cookieIds: ["amanda"],
    });
  });

  it("clicar em Gustavo isola Gustavo", () => {
    expect(visaoAposClique(usuarios, "gustavo")).toEqual({
      todos: false,
      selecionados: ["gustavo"],
      cookieIds: ["gustavo"],
    });
  });

  it("clicar em Todos volta ao recorte da casa", () => {
    expect(visaoAposClique(usuarios, "todos")).toEqual({
      todos: true,
      selecionados: ["gustavo", "amanda"],
      cookieIds: [],
    });
  });
});
