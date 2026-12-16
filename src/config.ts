import {
  Home,
  Beef,
  Wheat,
  Newspaper,
  BarChart3,
  ShoppingBag,
  Briefcase,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import {
  FacebookIcon,
  InstagramIcon,
  LinkedinIcon,
  YoutubeIcon,
} from "@/components/SocialIcons";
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
    description: "Mercado físico, leite e leilões",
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

export const siteSlogan = "Commodities agropecuárias";

export interface FooterSection {
  name: string;
  links: { name: string; href: string }[];
}

export const footerSections: FooterSection[] = [
  {
    name: "Cotações",
    links: [
      ...quoteMenu.map(({ name, href }) => ({ name, href })),
      {
        name: "Calculadora pecuária",
        href: "/ferramentas/calculadora-pecuaria",
      },
    ],
  },
  {
    name: "Plataforma",
    links: [
      ...navLinks
        .filter((l) => !l.megaMenu && l.href !== "/")
        .map(({ name, href }) => ({ name, href })),
      { name: "Planos", href: "/planos" },
    ],
  },
  {
    name: "Institucional",
    links: [
      { name: "Sobre", href: "/sobre" },
      { name: "Ajuda", href: "/ajuda" },
      { name: "Suporte", href: "/suporte" },
    ],
  },
];

export const legalLinks = [
  { name: "Termos", href: "/termos" },
  { name: "Privacidade", href: "/privacidade" },
];

export interface SocialLink {
  name: string;
  /** URL completa do perfil; vazio = o ícone não aparece no rodapé */
  href: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

export const socialLinks: SocialLink[] = [
  { name: "Instagram", href: "", icon: InstagramIcon },
  {
    name: "Facebook",
    href: "https://www.facebook.com/agrocommbr",
    icon: FacebookIcon,
  },
  { name: "YouTube", href: "", icon: YoutubeIcon },
  { name: "LinkedIn", href: "", icon: LinkedinIcon },
];
