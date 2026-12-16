import { Hand, ShoppingCart, Tag, type LucideIcon } from "lucide-react";
import type { TipAction, TipConfidence } from "@/lib/tip-commodities";

interface ActionStyle {
  label: string;
  meaning: string;
  icon: LucideIcon;
  text: string;
  badge: string;
  cell: string;
  bar: string;
}

export const ACTION_STYLES: Record<TipAction, ActionStyle> = {
  comprar: {
    label: "Comprar",
    meaning: "Bom momento para quem precisa do produto",
    icon: ShoppingCart,
    text: "text-green-300",
    badge: "border-green-400/40 bg-green-400/15 text-green-200",
    cell: "bg-green-400/20 text-green-100 hover:bg-green-400/30",
    bar: "bg-green-400",
  },
  manter: {
    label: "Manter",
    meaning: "Melhor esperar antes de negociar",
    icon: Hand,
    text: "text-amber-200",
    badge: "border-amber-300/40 bg-amber-300/15 text-amber-100",
    cell: "bg-amber-300/15 text-amber-50 hover:bg-amber-300/25",
    bar: "bg-amber-300",
  },
  vender: {
    label: "Vender",
    meaning: "Bom momento para quem tem o produto",
    icon: Tag,
    text: "text-sky-300",
    badge: "border-sky-400/40 bg-sky-400/15 text-sky-100",
    cell: "bg-sky-400/20 text-sky-50 hover:bg-sky-400/30",
    bar: "bg-sky-400",
  },
};

export const ACTION_ORDER: TipAction[] = ["comprar", "manter", "vender"];

export const CONFIDENCE: Record<
  TipConfidence,
  { label: string; level: number }
> = {
  baixa: { label: "Baixa", level: 1 },
  media: { label: "Média", level: 2 },
  alta: { label: "Alta", level: 3 },
};

export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
