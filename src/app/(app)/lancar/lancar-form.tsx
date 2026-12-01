"use client";
/**
 * Formulário de lançamento manual (Client Component). useActionState exibe erro
 * e estado pendente. Inclui rateio/reembolso opcional: parte reembolsável
 * por uma contraparte vira a-receber — a despesa entra cheia, o líquido abate.
 */
import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type FormState } from "@/lib/forms";

import { criarLancamentoManual } from "./actions";

type Option = { id: string; name: string; kind?: string };

export function LancarForm({
  contas,
  categorias,
  contrapartes,
  projetos,
  hoje,
}: {
  contas: Option[];
  categorias: Option[];
  contrapartes: Option[];
  projetos: Option[];
  /** Data civil de hoje no fuso do dono (vem do servidor — ver domain/dates). */
  hoje: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    criarLancamentoManual,
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex flex-col items-center gap-1 py-2">
        <span className="text-muted-foreground text-sm">Quanto foi?</span>
        <span className="flex items-center gap-2">
          <span className="text-muted-foreground font-display text-2xl font-medium">R$</span>
          <input
            name="valor"
            inputMode="decimal"
            placeholder="0,00"
            required
            autoFocus
            aria-label="Valor"
            className="font-display placeholder:text-muted-foreground/50 w-48 bg-transparent text-center text-5xl font-semibold tracking-tight outline-none"
          />
        </span>
      </label>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Categoria">
          <NativeSelect name="categoriaId" required>
            <option value="">Escolha…</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Pago com">
          <NativeSelect name="contaId" required>
            <option value="">Escolha…</option>
            {contas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.kind === "cartao" ? "(crédito)" : "(débito)"}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Descrição">
          <Input name="descricao" placeholder="Opcional" />
        </Field>
        <Field label="Data">
          <Input type="date" name="data" defaultValue={hoje} required />
        </Field>
      </div>

      <details className="group border-border rounded-2xl border">
        <summary className="text-muted-foreground flex cursor-pointer list-none items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium outline-none select-none focus-visible:ring-2 focus-visible:ring-ring">
          Parcelado, IOF, projetos ou dividido com alguém
          <span className="transition-transform group-open:rotate-45" aria-hidden>
            +
          </span>
        </summary>
        <div className="flex flex-col gap-4 border-t px-4 pt-4 pb-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Parcelas">
              <Input name="parcelas" type="number" inputMode="numeric" min={1} max={99} defaultValue={1} />
            </Field>
            <Field label="IOF">
              <Input name="iof" inputMode="decimal" placeholder="0,00" />
            </Field>
          </div>
          <p className="text-muted-foreground -mt-2 text-xs">
            Parcelar exige cartão. O IOF fica separado nos relatórios.
          </p>

          {projetos.length > 0 && (
            <fieldset className="flex flex-col gap-2 text-sm">
              <legend className="mb-2 text-sm font-medium">Projetos</legend>
              <div className="flex flex-wrap gap-4">
                {projetos.map((p) => (
                  <Label key={p.id} className="flex items-center gap-2 font-normal">
                    <Checkbox name="tags" value={p.id} />
                    {p.name}
                  </Label>
                ))}
              </div>
            </fieldset>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Alguém vai te devolver?">
              <NativeSelect name="contraparteId">
                <option value="">Ninguém</option>
                {contrapartes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Quanto vai voltar">
              <Input name="reembolsavel" inputMode="decimal" placeholder="0,00" />
            </Field>
          </div>
        </div>
      </details>

      <FieldError error={state?.error} />

      <SubmitButton pending={pending} pendingText="Lançando…">
        Lançar despesa
      </SubmitButton>
    </form>
  );
}
