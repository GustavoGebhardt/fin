/**
 * Próximo estado do seletor de visão por titular.
 * Cada clique isola a opção escolhida: Todos, ou um titular só.
 */
export function visaoAposClique(
  usuarios: readonly { id: string }[],
  clique: "todos" | string,
): { todos: boolean; selecionados: string[]; cookieIds: string[] } {
  if (clique === "todos") {
    return {
      todos: true,
      selecionados: usuarios.map((u) => u.id),
      cookieIds: [],
    };
  }
  return { todos: false, selecionados: [clique], cookieIds: [clique] };
}
