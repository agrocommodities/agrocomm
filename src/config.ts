import {
  Home,
  Beef,
  Wheat,
  Newspaper,
  HelpCircle,
  Info,
  MessageSquare,
  BarChart3,
  ShoppingBag,
  Briefcase,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { TIP_COMMODITIES, type TipMarket } from "@/lib/tip-commodities";

export interface NavLink {
  name: string;
  href: string;
  icon: LucideIcon;
  /** Abre o mega menu de cotações (`quoteMenu`) em vez de navegar */
  megaMenu?: boolean;
}

export interface MegaMenuItem {
  name: string;
  href: string;
  emoji: string;
}

export interface MegaMenuGroup {
  name: string;
  description: string;
  href: string;
  icon: LucideIcon;
  items: MegaMenuItem[];
}

function marketItems(market: TipMarket): MegaMenuItem[] {
  return TIP_COMMODITIES.filter((c) => c.market === market).map((c) => ({
    name: c.label,
    href: c.href,
    emoji: c.emoji,
  }));
}

export const quoteMenu: MegaMenuGroup[] = [
  {
    name: "Pecuária",
    description: "Mercado físico e leilões",
    href: "/cotacoes/pecuaria",
    icon: Beef,
    items: [
      ...marketItems("pecuaria"),
      {
        name: "Calculadora",
        href: "/ferramentas/calculadora-pecuaria",
        emoji: "🧮",
      },
    ],
  },
  {
    name: "Grãos",
    description: "Mercado físico por praça",
    href: "/cotacoes/graos",
    icon: Wheat,
    items: marketItems("graos"),
  },
  {
    name: "Chicago",
    description: "Contratos futuros da bolsa",
    href: "/cotacoes/chicago",
    icon: BarChart3,
    items: marketItems("chicago"),
  },
];

export const navLinks: NavLink[] = [
  { name: "Início", href: "/", icon: Home },
  {
    name: "Cotações",
    href: "/cotacoes/pecuaria",
    icon: BarChart3,
    megaMenu: true,
  },
  { name: "Dicas", href: "/dicas", icon: Sparkles },
  { name: "Notícias", href: "/noticias", icon: Newspaper },
  { name: "Classificados", href: "/classificados", icon: ShoppingBag },
  { name: "Vagas", href: "/vagas", icon: Briefcase },
];

export const footerLinks = [
  { name: "Ajuda", href: "/ajuda", icon: HelpCircle },
  { name: "Sobre", href: "/sobre", icon: Info },
  { name: "Suporte", href: "/suporte", icon: MessageSquare },
];
