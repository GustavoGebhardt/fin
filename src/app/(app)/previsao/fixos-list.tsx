"use client";
/** Lista dos fixos do mês: nome, valor, metadados e menu de ações. */
import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Wallet } from "lucide-react";

import { Field } from "@/components/form-field";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

function rotuloTitulares(titulares: FixoLinha["titulares"]): string {
  if (titulares.length === 0) return "de todos";
  return titulares.map((t) => t.name.split(" ")[0]).join(", ");
}

function statusFixo(fixo: FixoLinha): string {
  if (!fixo.vigenteNoMes) return "Fora deste mês";
  if (fixo.lancado) return "Lançado";
  return "Pendente";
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

function metaFixo(fixo: FixoLinha): string {
  return [
    rotuloTitulares(fixo.titulares),
    `${fixo.accountName} · ${rotuloConta(fixo.accountKind)}`,
    fixo.dueDay != null ? `dia ${fixo.dueDay}` : null,
    fixo.categoryName,
    fixo.amountKind === "estimado" ? "estimado" : null,
    !fixo.vigenteNoMes && fixo.startsAt ? `começa em ${fixo.startsAt}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function LancarFixoDialog({
  fixo,
  onClose,
}: {
  fixo: FixoLinha;
  onClose: () => void;
}) {
  const estimado = fixo.amountKind === "estimado";
  const [pending, startTransition] = useTransition();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[min(90dvh,36rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Lançar no mês</DialogTitle>
          <DialogDescription>
            {fixo.description}. O valor previsto é o cadastrado; ajuste se o faturado veio diferente.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          action={(formData) => {
            startTransition(async () => {
              await lancarFixoDoMes(formData);
              onClose();
            });
          }}
        >
          <input type="hidden" name="recurringId" value={fixo.id} />
          <Field label={estimado ? "Valor faturado" : "Valor real faturado (opcional)"}>
            <Input
              name="valor"
              inputMode="decimal"
              defaultValue={formatReaisInput(BigInt(fixo.amount))}
              autoFocus
            />
          </Field>
          {estimado && (
            <p className="text-muted-foreground text-sm">
              Valor estimado — ajuste se a conta veio diferente.
            </p>
          )}
          <Button type="submit" disabled={pending} className="h-11 w-full sm:h-9 sm:w-auto sm:self-end">
            {pending ? "Lançando…" : "Lançar"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FixoAcoes({
  fixo,
  onEdit,
  onLancar,
}: {
  fixo: FixoLinha;
  onEdit: (f: FixoLinha) => void;
  onLancar: (f: FixoLinha) => void;
}) {
  const [pending, startTransition] = useTransition();
  const podeLancar = fixo.active && fixo.vigenteNoMes && !fixo.lancado;

  function arquivar() {
    const fd = new FormData();
    fd.set("id", fixo.id);
    startTransition(() => arquivarFixo(fd));
  }

  function restaurar() {
    const fd = new FormData();
    fd.set("id", fixo.id);
    startTransition(() => restaurarFixo(fd));
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          aria-label={`Ações de ${fixo.description}`}
          disabled={pending}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        {podeLancar && (
          <DropdownMenuItem className="min-h-11 px-2 py-2" onSelect={() => onLancar(fixo)}>
            <Wallet /> Lançar no mês
          </DropdownMenuItem>
        )}
        <DropdownMenuItem className="min-h-11 px-2 py-2" onSelect={() => onEdit(fixo)}>
          <Pencil /> Editar
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {fixo.active ? (
          <DropdownMenuItem
            variant="destructive"
            className="min-h-11 px-2 py-2"
            onSelect={arquivar}
          >
            <Archive /> Arquivar
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem className="min-h-11 px-2 py-2" onSelect={restaurar}>
            <ArchiveRestore /> Restaurar
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LinhaFixo({
  fixo,
  onEdit,
  onLancar,
}: {
  fixo: FixoLinha;
  onEdit: (f: FixoLinha) => void;
  onLancar: (f: FixoLinha) => void;
}) {
  const previsto = BigInt(fixo.amount);
  const faturado = fixo.faturado != null ? BigInt(fixo.faturado) : null;
  const diferenca = fixo.diferenca != null ? BigInt(fixo.diferenca) : null;
  const valor = fixo.lancado && faturado != null ? faturado : previsto;
  const status = statusFixo(fixo);
  const pendente = fixo.vigenteNoMes && !fixo.lancado;
  const mostraComparativo = fixo.lancado && faturado != null && diferenca != null && diferenca !== 0n;

  return (
    <li className="flex min-w-0 items-start gap-1 px-3 py-3 sm:items-center sm:gap-3 sm:px-4">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <p className="min-w-0 text-[15px] leading-snug font-semibold break-words">
            {fixo.description}
          </p>
          <Money value={valor} className="text-foreground shrink-0 text-[15px] font-semibold" />
        </div>
        <p className="mt-1 text-xs leading-relaxed break-words">
          <span className={pendente ? "text-foreground font-medium" : "text-muted-foreground"}>
            {status}
          </span>
          <span className="text-muted-foreground"> · {metaFixo(fixo)}</span>
        </p>
        {fixo.note && (
          <p className="text-muted-foreground mt-1 text-xs leading-relaxed break-words">{fixo.note}</p>
        )}
        {mostraComparativo && faturado != null && diferenca != null && (
          <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
            Previsto <Money value={previsto} /> · faturado <Money value={faturado} />
            {" · "}
            diferença <Money value={diferenca} sinal />
          </p>
        )}
      </div>
      <FixoAcoes fixo={fixo} onEdit={onEdit} onLancar={onLancar} />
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
  const [lancando, setLancando] = useState<FixoLinha | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {editing && (
        <Dialog open onOpenChange={(open) => !open && setEditing(null)}>
          <DialogContent className="max-h-[min(90dvh,40rem)] overflow-y-auto sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Editar fixo</DialogTitle>
              <DialogDescription>Altere os dados do fixo. O valor cadastrado continua sendo o previsto.</DialogDescription>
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

      {lancando && <LancarFixoDialog fixo={lancando} onClose={() => setLancando(null)} />}

      {fixos.length === 0 ? (
        <p className="text-muted-foreground border-border rounded-2xl border border-dashed p-6 text-sm">
          Nenhum fixo cadastrado. Cadastre aluguel, academia, assinaturas — eles entram na previsão todo mês.
        </p>
      ) : (
        <ul className="bg-card ring-foreground/8 min-w-0 divide-y overflow-hidden rounded-2xl ring-1">
          {fixos.map((f) => (
            <LinhaFixo key={f.id} fixo={f} onEdit={setEditing} onLancar={setLancando} />
          ))}
        </ul>
      )}

      {arquivados.length > 0 && (
        <section className="flex min-w-0 flex-col gap-2">
          <Button
            variant="link"
            size="sm"
            className="text-muted-foreground h-11 self-start px-0 sm:h-8"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? "Ocultar" : "Mostrar"} arquivados ({arquivados.length})
          </Button>
          {showArchived && (
            <ul className="bg-card ring-foreground/8 min-w-0 divide-y overflow-hidden rounded-2xl ring-1">
              {arquivados.map((f) => (
                <li key={f.id} className="flex min-w-0 items-center gap-2 px-3 py-2 sm:px-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-muted-foreground truncate text-sm line-through">{f.description}</p>
                    <p className="text-muted-foreground mt-0.5 truncate text-xs">{metaFixo(f)}</p>
                  </div>
                  <Money value={BigInt(f.amount)} className="text-muted-foreground shrink-0 text-sm" />
                  <FixoAcoes fixo={f} onEdit={setEditing} onLancar={setLancando} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
