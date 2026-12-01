/**
 * Navegação do app (linguagem ubíqua do glossário). As telas do dia a dia
 * ficam na barra; o resto mora em "Mais", agrupado por assunto.
 */
import {
  ArrowLeftRight,
  Bot,
  CalendarClock,
  ChartColumn,
  CheckSquare,
  CreditCard,
  FolderKanban,
  HandCoins,
  House,
  Landmark,
  type LucideIcon,
  PiggyBank,
  Scale,
  Shapes,
  TrendingUp,
  Upload,
  UserCog,
  Users,
} from "lucide-react";

export interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
  /** Só aparece para admins (gestão de usuários). */
  adminOnly?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Barra principal (desktop) — o que se abre toda semana. */
export const navPrincipal: NavItem[] = [
  { title: "Início", url: "/", icon: House },
  { title: "Mês", url: "/previsao", icon: CalendarClock },
  { title: "Faturas", url: "/faturas", icon: CreditCard },
  { title: "Relatórios", url: "/relatorios", icon: ChartColumn },
  { title: "Evolução", url: "/evolucao", icon: TrendingUp },
];

/** "Mais" — agrupado. */
export const navGrupos: NavGroup[] = [
  {
    label: "Movimentos",
    items: [
      { title: "Renda", url: "/renda", icon: HandCoins },
      { title: "Parcelamentos", url: "/parcelamentos", icon: ArrowLeftRight },
      { title: "Investimentos", url: "/investimentos", icon: PiggyBank },
      { title: "Projetos", url: "/projetos", icon: FolderKanban },
    ],
  },
  {
    label: "Entrada de dados",
    items: [
      { title: "Importar extrato", url: "/importar", icon: Upload },
      { title: "Confirmação", url: "/confirmar", icon: CheckSquare },
      { title: "Conciliação", url: "/conciliacao", icon: Scale },
      { title: "Conectar agente", url: "/agentes", icon: Bot },
    ],
  },
  {
    label: "Cadastros",
    items: [
      { title: "Contas", url: "/contas", icon: Landmark },
      { title: "Categorias", url: "/categorias", icon: Shapes },
      { title: "Contrapartes", url: "/contrapartes", icon: Users },
      { title: "Usuários", url: "/usuarios", icon: UserCog, adminOnly: true },
    ],
  },
];

export function ativo(path: string, url: string): boolean {
  return url === "/" ? path === "/" : path === url || path.startsWith(`${url}/`);
}
