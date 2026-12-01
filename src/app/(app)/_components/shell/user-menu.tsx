"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth/client";
import { getInitials } from "@/lib/utils";

export function UserMenu({ user }: { user: { name: string; email: string } }) {
  const router = useRouter();
  const sair = async () => {
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Conta"
        className="bg-foreground text-background focus-visible:ring-ring/40 flex size-8 items-center justify-center rounded-full text-[11px] font-semibold outline-none focus-visible:ring-3"
      >
        {getInitials(user.name)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-60">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="text-muted-foreground truncate text-xs">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/perfil">
            <KeyRound />
            Perfil e senha
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={sair}>
          <LogOut />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
