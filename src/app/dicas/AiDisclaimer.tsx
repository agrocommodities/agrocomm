import Link from "next/link";
import { TriangleAlert } from "lucide-react";

export default function AiDisclaimer() {
  return (
    <aside
      aria-label="Aviso de responsabilidade"
      className="flex gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4"
    >
      <TriangleAlert
        aria-hidden="true"
        className="mt-0.5 size-5 shrink-0 text-amber-300"
      />
      <div className="text-sm leading-relaxed text-white/80">
        <p className="font-bold text-amber-200">
          Recomendações geradas por inteligência artificial
        </p>
        <p>
          A IA pode errar e nenhum analista revisa estas sugestões. Elas não
          garantem resultado. A decisão de negociar é sua, e a AgroComm não se
          responsabiliza por prejuízos ou maus negócios.{" "}
          <Link
            href="/termos"
            className="whitespace-nowrap text-amber-200 underline underline-offset-2 hover:text-amber-100"
          >
            Termos de uso
          </Link>
        </p>
      </div>
    </aside>
  );
}
