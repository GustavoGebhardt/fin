"use client";
/** Lista dos fixos do mês: metadados, lançar com valor faturado, editar e arquivar. */
import { useState } from "react";
import { Check } from "lucide-react";

import { Titulares } from "@/components/conta-selo";
import { Money } from "@/components/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatReaisInput } from "@/domain/money";

import { arquivarFixo, lancarFixoDoMes, restaurarFixo } from "./actions";
import { FixoForm, type FixoFormValores } from "./fixo-form";

type Option = { id: string; name: string; kind?: string };

export type FixoLinha = {
  id: string;
  description: string;
  amount: string;
  amountKind: "exato" | "estimado";
  dueDay: number | null;
  note: string | null;
  startsAt: string | null;
  active: boolean;
  categoryId: string;
  categoryName: string;
  accountId: string;
  accountName: string;
  accountKind: string;
  titulares: { id: string; name: string }[];
  vigenteNoMes: boolean;
  lancado: boolean;
  faturado: string | null;
  diferenca: string | null;
};

function rotuloConta(kind: string): string {
  if (kind === "cartao") return "crédito";
  return "débito";
}

function paraForm(f: FixoLinha): FixoFormValores {
  return {
    id: f.id,
    description: f.description,
    amount: f.amount,
    amountKind: f.amountKind,
    dueDay: f.dueDay,
    note: f.note,
    startsAt: f.startsAt,
    categoryId: f.categoryId,
    accountId: f.accountId,
  };
}

function LancarFixo({ fixo }: { fixo: FixoLinha }) {
  const estimado = fixo.amountKind === "estimado";
  return (
    <form action={lancarFixoDoMes} className="flex flex-col items-end gap-1">
      <input type="hidden" name="recurringId" value={fixo.id} />
      <div className="flex items-center gap-2">
        <Input
          name="valor"
          inputMode="decimal"
          aria-label={estimado ? "Valor faturado" : "Valor real faturado (opcional)"}
          defaultValue={formatReaisInput(BigInt(fixo.amount))}
          className="h-8 w-24"
        />
        <Button size="sm" variant="outline">
          Lançar
        </Button>
      </div>
      {estimado && (
        <p className="text-muted-foreground max-w-48 text-right text-[11px]">
          Valor estimado — ajuste se a conta veio diferente.
        </p>
      )}
    </form>
  );
}

function LinhaFixo({
  fixo,
  onEdit,
}: {
  fixo: FixoLinha;
  onEdit: (f: FixoLinha) => void;
}) {
  const previsto = BigInt(fixo.amount);
  const faturado = fixo.faturado != null ? BigInt(fixo.faturado) : null;
  const diferenca = fixo.diferenca != null ? BigInt(fixo.diferenca) : null;

  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-medium ${fixo.lancado ? "text-muted-foreground" : ""}`}>
          {fixo.description}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">
            {fixo.accountName} · {rotuloConta(fixo.accountKind)}
          </Badge>
          <Titulares titulares={fixo.titulares} />
          <Badge variant="secondary">{fixo.categoryName}</Badge>
          {fixo.dueDay != null && <Badge variant="outline">dia {fixo.dueDay}</Badge>}
          {fixo.amountKind === "estimado" && <Badge variant="outline">estimado</Badge>}
          {!fixo.vigenteNoMes && fixo.startsAt && (
            <Badge variant="outline">começa em {fixo.startsAt}</Badge>
          )}
        </div>
        {fixo.note && <p className="text-muted-foreground mt-1 text-xs">{fixo.note}</p>}
        <p className="text-muted-foreground mt-1 text-xs">
          {!fixo.vigenteNoMes
            ? "Ainda não entra na previsão deste mês"
            : fixo.lancado
              ? "Lançado neste mês"
              : "Ainda não lançado"}
        </p>
        {fixo.lancado && faturado != null && diferenca != null && (
          <p className="text-muted-foreground mt-1 text-xs">
            Previsto <Money value={previsto} /> · faturado <Money value={faturado} />
            {diferenca !== 0n && (
              <>
                {" "}
                · diferença <Money value={diferenca} sinal />
              </>
            )}
          </p>
        )}
      </div>
      <div className="flex items-center justify-end gap-2">
        <Money value={fixo.lancado && faturado != null ? faturado : previsto} className="text-sm font-medium" />
        {fixo.lancado ? (
          <span
            className="bg-accent text-accent-foreground flex size-8 items-center justify-center rounded-full"
            aria-label="Lançado"
          >
            <Check className="size-4" />
          </span>
        ) : fixo.vigenteNoMes ? (
          <LancarFixo fixo={fixo} />
        ) : null}
        <Button size="sm" variant="ghost" onClick={() => onEdit(fixo)}>
          Editar
        </Button>
        <form action={arquivarFixo}>
          <input type="hidden" name="id" value={fixo.id} />
          <Button size="sm" variant="ghost" className="text-muted-foreground">
            Arquivar
          </Button>
        </form>
      </div>
    </li>
  );
}

export function FixosList({
  fixos,
  arquivados,
  categorias,
  contas,
}: {
  fixos: FixoLinha[];
  arquivados: FixoLinha[];
  categorias: Option[];
  contas: Option[];
}) {
  const [editing, setEditing] = useState<FixoLinha | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      {editing && (
        <Dialog open onOpenChange={(open) => !open && setEditing(null)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Editar fixo</DialogTitle>
            </DialogHeader>
            <FixoForm
              key={editing.id}
              categorias={categorias}
              contas={contas}
              editing={paraForm(editing)}
              onSaved={() => setEditing(null)}
            />
          </DialogContent>
        </Dialog>
      )}

      {fixos.length === 0 ? (
        <p className="text-muted-foreground border-border rounded-2xl border border-dashed p-6 text-sm">
          Nenhum fixo cadastrado. Cadastre aluguel, academia, assinaturas — eles entram na previsão todo mês.
        </p>
      ) : (
        <ul className="bg-card ring-foreground/8 divide-y overflow-hidden rounded-2xl ring-1">
          {fixos.map((f) => (
            <LinhaFixo key={f.id} fixo={f} onEdit={setEditing} />
          ))}
        </ul>
      )}

      {arquivados.length > 0 && (
        <section className="flex flex-col gap-2">
          <Button
            variant="link"
            size="sm"
            className="text-muted-foreground self-start px-0"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? "Ocultar" : "Mostrar"} arquivados ({arquivados.length})
          </Button>
          {showArchived && (
            <ul className="flex flex-col divide-y">
              {arquivados.map((f) => (
                <li
                  key={f.id}
                  className="text-muted-foreground flex items-center justify-between gap-3 py-2 text-sm"
                >
                  <span className="line-through">{f.description}</span>
                  <form action={restaurarFixo}>
                    <input type="hidden" name="id" value={f.id} />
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
