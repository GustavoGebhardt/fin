"use client";
/** Cadastro ou edição de um fixo recorrente (assinatura). */
import { useActionState } from "react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { Input } from "@/components/ui/input";
import { formatReaisInput } from "@/domain/money";
import { type FormState } from "@/lib/forms";

import { criarFixo, editarFixo } from "./actions";

type Option = { id: string; name: string; kind?: string };

export type FixoFormValores = {
  id: string;
  description: string;
  amount: string;
  amountKind: "exato" | "estimado";
  dueDay: number | null;
  note: string | null;
  startsAt: string | null;
  categoryId: string;
  accountId: string;
};

export function FixoForm({
  categorias,
  contas,
  editing,
  onSaved,
}: {
  categorias: Option[];
  contas: Option[];
  editing?: FixoFormValores;
  onSaved?: () => void;
}) {
  const actionFn = editing ? editarFixo : criarFixo;
  const [state, action, pending] = useActionState<FormState, FormData>(
    async (prev, formData) => {
      const r = await actionFn(prev, formData);
      if (r?.ok) onSaved?.();
      return r;
    },
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      {editing && <input type="hidden" name="id" value={editing.id} />}
      <Field label="Descrição (ex.: Academia)">
        <Input name="descricao" required defaultValue={editing?.description} />
      </Field>
      <Field label="Valor mensal (previsto)">
        <Input
          name="valor"
          inputMode="decimal"
          placeholder="0,00"
          required
          defaultValue={editing ? formatReaisInput(BigInt(editing.amount)) : undefined}
        />
      </Field>
      <Field label="Tipo de valor">
        <NativeSelect name="tipoValor" defaultValue={editing?.amountKind ?? "exato"}>
          <option value="exato">Exato</option>
          <option value="estimado">Estimado / variável</option>
        </NativeSelect>
      </Field>
      <Field label="Categoria">
        <NativeSelect name="categoriaId" required defaultValue={editing?.categoryId ?? ""}>
          <option value="">Selecione…</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label="Cobrado em">
        <NativeSelect name="contaId" required defaultValue={editing?.accountId ?? ""}>
          <option value="">Selecione…</option>
          {contas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.kind === "cartao" ? "(crédito)" : "(débito)"}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <Field label="Dia previsto (opcional)">
          <Input
            name="diaPrevisto"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            defaultValue={editing?.dueDay ?? undefined}
          />
        </Field>
        <Field label="Início (AAAA-MM)">
          <Input
            name="inicio"
            placeholder="2027-01"
            defaultValue={editing?.startsAt ?? ""}
          />
        </Field>
      </div>
      <Field label="Observação (opcional)">
        <Input name="observacao" defaultValue={editing?.note ?? ""} />
      </Field>
      <FieldError error={state?.error} />
      <SubmitButton pending={pending}>{editing ? "Salvar fixo" : "Adicionar fixo"}</SubmitButton>
    </form>
  );
}
