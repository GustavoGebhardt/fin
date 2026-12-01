"use client";

import { useActionState, useEffect, useState } from "react";
import { Plus } from "lucide-react";

import { ContaSelo, Titulares } from "@/components/conta-selo";
import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { type FormState } from "@/lib/forms";
import { INSTITUICOES } from "@/lib/instituicoes";
import { cn, getInitials } from "@/lib/utils";

import { arquivarConta, restaurarConta, salvarConta } from "./actions";

type Kind = "corrente" | "cartao" | "investimento";
type Usuario = { id: string; name: string };

export type Conta = {
  id: string;
  name: string;
  kind: Kind;
  institution: string | null;
  cardClosingDay: number | null;
  cardDueDay: number | null;
  archived: boolean;
  /** Centavos serializados (bigint não atravessa a fronteira RSC→client). */
  saldo: string;
  titulares: Usuario[];
};

const kindLabel: Record<Kind, string> = {
  corrente: "Conta corrente",
  cartao: "Cartão de crédito",
  investimento: "Investimento",
};
const kindCurto: Record<Kind, string> = {
  corrente: "Conta",
  cartao: "Cartão",
  investimento: "Investimento",
};
const kindPlural: Record<Kind, string> = {
  corrente: "Contas",
  cartao: "Cartões",
  investimento: "Investimentos",
};

function ContaModal({
  editing,
  usuarios,
  onClose,
}: {
  editing: Conta | null;
  usuarios: Usuario[];
  onClose: () => void;
}) {
  const [kind, setKind] = useState<Kind>(editing?.kind ?? "corrente");
  const [titulares, setTitulares] = useState<Set<string>>(
    new Set(editing?.titulares.map((t) => t.id) ?? []),
  );
  const [state, dispatch, pending] = useActionState<FormState, FormData>(salvarConta, undefined);

  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  const alternar = (id: string) =>
    setTitulares((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar conta" : "Nova conta"}</DialogTitle>
          <DialogDescription>
            O tipo não muda depois de criado — o histórico depende dele.
          </DialogDescription>
        </DialogHeader>
        <form action={dispatch} className="flex flex-col gap-4">
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <input type="hidden" name="kind" value={kind} />

          {!editing && (
            <div role="radiogroup" aria-label="Tipo" className="bg-muted grid grid-cols-3 gap-1 rounded-xl p-1">
              {(Object.keys(kindLabel) as Kind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => setKind(k)}
                  className={cn(
                    "rounded-lg px-2 py-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    kind === k ? "bg-card shadow-sm" : "text-muted-foreground",
                  )}
                >
                  {kindCurto[k]}
                </button>
              ))}
            </div>
          )}

          <Field label="Nome">
            <Input
              name="name"
              required
              defaultValue={editing?.name}
              placeholder={kind === "cartao" ? "Cartão Nubank" : "Conta Sicredi conjunta"}
            />
          </Field>

          <Field label="Banco / instituição">
            <Input
              name="institution"
              list="instituicoes"
              defaultValue={editing?.institution ?? ""}
              placeholder="Nubank, Sicredi, Mercado Pago…"
            />
            <datalist id="instituicoes">
              {INSTITUICOES.map((i) => (
                <option key={i} value={i} />
              ))}
            </datalist>
          </Field>

          {kind === "cartao" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Fecha dia">
                <Input name="cardClosingDay" type="number" inputMode="numeric" min={1} max={31} required defaultValue={editing?.cardClosingDay ?? undefined} />
              </Field>
              <Field label="Vence dia">
                <Input name="cardDueDay" type="number" inputMode="numeric" min={1} max={31} required defaultValue={editing?.cardDueDay ?? undefined} />
              </Field>
            </div>
          )}

          {usuarios.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Titulares</legend>
              <div className="flex flex-wrap gap-2">
                {usuarios.map((u) => {
                  const ativo = titulares.has(u.id);
                  return (
                    <label
                      key={u.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                        ativo ? "border-primary bg-accent" : "border-border",
                      )}
                    >
                      <input
                        type="checkbox"
                        name="titulares"
                        value={u.id}
                        checked={ativo}
                        onChange={() => alternar(u.id)}
                        className="sr-only"
                      />
                      <span className={cn("flex size-6 items-center justify-center rounded-full text-[10px] font-semibold", ativo ? "bg-primary text-primary-foreground" : "bg-muted")}>
                        {getInitials(u.name)}
                      </span>
                      {u.name.split(" ")[0]}
                    </label>
                  );
                })}
              </div>
              <p className="text-muted-foreground text-xs">
                {titulares.size === 0
                  ? "Sem titular: a conta aparece em qualquer visão."
                  : titulares.size > 1
                    ? "Conta conjunta: aparece na visão de cada titular."
                    : "Aparece na visão deste titular."}
              </p>
            </fieldset>
          )}

          <FieldError error={state?.error} />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <SubmitButton pending={pending}>{editing ? "Salvar conta" : "Criar conta"}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ContasList({ contas, usuarios }: { contas: Conta[]; usuarios: Usuario[] }) {
  const [modal, setModal] = useState<{ editing: Conta | null } | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const ativas = contas.filter((c) => !c.archived);
  const arquivadas = contas.filter((c) => c.archived);

  return (
    <div className="flex flex-col gap-6">
      {modal && (
        <ContaModal
          key={modal.editing?.id ?? "nova"}
          editing={modal.editing}
          usuarios={usuarios}
          onClose={() => setModal(null)}
        />
      )}

      <Button onClick={() => setModal({ editing: null })} className="self-start">
        <Plus /> Nova conta
      </Button>

      {ativas.length === 0 && (
        <p className="text-muted-foreground border-border rounded-2xl border border-dashed p-6 text-sm">
          Nenhuma conta ainda. Cadastre cada banco e cartão que você usa — inclusive as conjuntas.
        </p>
      )}

      {(Object.keys(kindLabel) as Kind[]).map((kind) => {
        const lista = ativas.filter((c) => c.kind === kind);
        if (lista.length === 0) return null;
        return (
          <section key={kind} className="flex flex-col gap-2">
            <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {kindPlural[kind]}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {lista.map((c) => (
                <li key={c.id} className="bg-card ring-foreground/8 flex flex-col gap-3 rounded-2xl p-4 ring-1">
                  <div className="flex items-center gap-3">
                    <ContaSelo institution={c.institution} name={c.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.name}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {c.institution ?? "Sem instituição"}
                        {c.kind === "cartao" && c.cardClosingDay && ` · fecha ${c.cardClosingDay}, vence ${c.cardDueDay}`}
                      </p>
                    </div>
                    <Titulares titulares={c.titulares} />
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <Money value={BigInt(c.saldo)} className="text-lg font-semibold" />
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setModal({ editing: c })}>
                        Editar
                      </Button>
                      <form action={arquivarConta}>
                        <input type="hidden" name="id" value={c.id} />
                        <Button size="sm" variant="ghost" className="text-muted-foreground">
                          Arquivar
                        </Button>
                      </form>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {arquivadas.length > 0 && (
        <section className="flex flex-col gap-2">
          <Button
            variant="link"
            size="sm"
            className="text-muted-foreground self-start px-0"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? "Ocultar" : "Mostrar"} arquivadas ({arquivadas.length})
          </Button>
          {showArchived && (
            <ul className="flex flex-col divide-y">
              {arquivadas.map((c) => (
                <li key={c.id} className="text-muted-foreground flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="line-through">{c.name}</span>
                  <form action={restaurarConta}>
                    <input type="hidden" name="id" value={c.id} />
                    <Button size="sm" variant="ghost">
                      Restaurar
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
