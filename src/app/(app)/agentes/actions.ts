"use server";
/** Desconectar um agente MCP autorizado. */
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import { desconectarAgente } from "@/server/agentes";

export async function desconectar(formData: FormData) {
  const { user } = await verifySession();
  const clientId = String(formData.get("clientId") ?? "");
  // Só apaga tokens do PRÓPRIO usuário: o par (user, client) é o filtro.
  if (clientId) await desconectarAgente(user.id, clientId);
  revalidatePath("/agentes");
}
