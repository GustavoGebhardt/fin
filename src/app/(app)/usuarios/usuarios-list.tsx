"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, Copy, MoreHorizontal, UserPlus, X } from "lucide-react";

import { Field, FieldError, SubmitButton } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { NativeSelect } from "@/components/native-select";
import type { FormState } from "@/lib/forms";
import { getInitials } from "@/lib/utils";

import {
  alterarPapel,
  convidar,
  redefinirSenha,
  removerUsuario,
  revogar,
  type ConviteState,
} from "./actions";

type Usuario = { id: string; name: string; email: string; admin: boolean };
type Convite = { id: string; email: string | null; admin: boolean; expiraEm: string };

const dataCurta = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

function NovoConvite({ onClose }: { onClose: () => void }) {
  const [state, dispatch, pending] = useActionState<ConviteState, FormData>(convidar, undefined);
  const [copiado, setCopiado] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Convidar pessoa</DialogTitle>
          <DialogDescription>
            Gera um link de uso único. Quem abrir escolhe o próprio nome e senha.
          </DialogDescription>
        </DialogHeader>
        {state?.link ? (
          <div className="flex flex-col gap-4">
            <div className="flex gap-2">
              <Input readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} aria-label="Link do convite" />
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(state.link!);
                  setCopiado(true);
                }}
              >
                {copiado ? <Check /> : <Copy />}
                {copiado ? "Copiado" : "Copiar"}
              </Button>
            </div>
            <p className="text-muted-foreground text-sm">
              Envie por um canal seu (WhatsApp, e-mail). Vale até{" "}
              {dataCurta.format(new Date(state.expiraEm!))} e só pode ser usado uma vez — este link
              não será mostrado de novo.
            </p>
            <DialogFooter>
              <Button type="button" onClick={onClose}>
                Pronto
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form action={dispatch} className="flex flex-col gap-4">
            <Field label="E-mail (opcional)">
              <Input name="email" type="email" autoComplete="off" placeholder="Restringe o convite a este e-mail" />
            </Field>
            <Field label="Validade">
              <NativeSelect name="validadeDias" defaultValue="7">
                <option value="1">1 dia</option>
                <option value="7">7 dias</option>
                <option value="30">30 dias</option>
              </NativeSelect>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="admin" className="accent-primary size-4" />
              Também pode gerenciar usuários (admin)
            </label>
            <FieldError error={state?.error} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <SubmitButton pending={pending}>Gerar link</SubmitButton>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function NovaSenha({ usuario, onClose }: { usuario: Usuario; onClose: () => void }) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(redefinirSenha, undefined);
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nova senha para {usuario.name.split(" ")[0]}</DialogTitle>
          <DialogDescription>As sessões abertas dessa pessoa serão encerradas.</DialogDescription>
        </DialogHeader>
        <form action={dispatch} className="flex flex-col gap-4">
          <input type="hidden" name="userId" value={usuario.id} />
          <Field label="Nova senha">
            <Input name="password" type="password" required minLength={12} autoComplete="new-password" />
          </Field>
          <FieldError error={state?.error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <SubmitButton pending={pending}>Definir senha</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UsuariosList({
  usuarios,
  convites,
  euId,
}: {
  usuarios: Usuario[];
  convites: Convite[];
  euId: string;
}) {
  const [novo, setNovo] = useState(false);
  const [senhaDe, setSenhaDe] = useState<Usuario | null>(null);

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      {novo && <NovoConvite onClose={() => setNovo(false)} />}
      {senhaDe && <NovaSenha usuario={senhaDe} onClose={() => setSenhaDe(null)} />}

      <Button onClick={() => setNovo(true)} className="self-start">
        <UserPlus /> Convidar pessoa
      </Button>

      <ul className="bg-card ring-foreground/8 divide-y overflow-hidden rounded-2xl ring-1">
        {usuarios.map((u) => (
          <li key={u.id} className="flex items-center gap-3 px-4 py-3">
            <span className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
              {getInitials(u.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {u.name}
                {u.id === euId && <span className="text-muted-foreground font-normal"> (você)</span>}
              </p>
              <p className="text-muted-foreground truncate text-xs">{u.email}</p>
            </div>
            {u.admin && (
              <span className="bg-accent text-accent-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                admin
              </span>
            )}
            {u.id !== euId ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Ações para ${u.name}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setSenhaDe(u)}>Definir nova senha</DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      const fd = new FormData();
                      fd.set("userId", u.id);
                      fd.set("role", u.admin ? "user" : "admin");
                      void alterarPapel(fd);
                    }}
                  >
                    {u.admin ? "Remover permissão de admin" : "Tornar admin"}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      if (!window.confirm(`Remover o acesso de ${u.name}? Os lançamentos continuam.`)) return;
                      const fd = new FormData();
                      fd.set("userId", u.id);
                      void removerUsuario(fd);
                    }}
                  >
                    Remover acesso
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <span className="w-8" />
            )}
          </li>
        ))}
      </ul>

      {convites.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-muted-foreground text-sm font-medium">Convites pendentes</h2>
          <ul className="bg-card ring-foreground/8 divide-y overflow-hidden rounded-2xl ring-1">
            {convites.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{c.email ?? "Qualquer e-mail"}</p>
                  <p className="text-muted-foreground text-xs">
                    Vale até {dataCurta.format(new Date(c.expiraEm))}
                    {c.admin && " · admin"}
                  </p>
                </div>
                <form action={revogar}>
                  <input type="hidden" name="id" value={c.id} />
                  <Button type="submit" variant="ghost" size="sm">
                    <X /> Revogar
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
