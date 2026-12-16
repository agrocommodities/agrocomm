"use client";

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";

const SLIDES = [
  {
    href: "/ferramentas/calculadora-pecuaria",
    image: "/images/banner/pecuaria.webp",
    title: "Calculadora de lucro",
    accent: "na pecuária",
    description:
      "Compare custos, receitas e margens na cria, recria e engorda.",
    cta: "Simular resultado",
  },
  {
    href: "/vagas",
    image: "/images/banner/vagas.webp",
    title: "Vagas no",
    accent: "agronegócio",
    description:
      "Encontre oportunidades no campo ou divulgue as vagas da sua empresa.",
    cta: "Explorar vagas",
  },
  {
    href: "/dicas",
    image: "/images/banner/dicas-investimento.webp",
    title: "Dicas de",
    accent: "investimento",
    description:
      "Confira o calendário de sugestões de IA para comprar, manter ou vender commodities.",
    cta: "Ver dicas",
  },
];

const AUTOPLAY_MS = 6000;
const CONTROL_CLASS =
  "flex size-11 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-400";

function HighlightsCarousel() {
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  function goTo(index: number) {
    setActive((index + SLIDES.length) % SLIDES.length);
  }

  useEffect(() => {
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const updateAutoplay = () => setAutoplay(!motionPreference.matches);
    updateAutoplay();
    motionPreference.addEventListener("change", updateAutoplay);
    return () => motionPreference.removeEventListener("change", updateAutoplay);
  }, []);

  useEffect(() => {
    if (!autoplay || hovered || focused) return;
    const timer = window.setTimeout(
      () => setActive((active + 1) % SLIDES.length),
      AUTOPLAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [active, autoplay, hovered, focused]);

  return (
    <section
      aria-label="Destaques AgroComm"
      aria-roledescription="carrossel"
      className="relative isolate grid overflow-hidden rounded-2xl border border-green-400/20 bg-[#141f16] shadow-lg shadow-black/15 sm:min-h-80"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setHovered(false);
      }}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        touchStart.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchCancel={() => {
        touchStart.current = null;
      }}
      onTouchEnd={(event) => {
        const start = touchStart.current;
        touchStart.current = null;
        if (!start) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
          goTo(active + (dx < 0 ? 1 : -1));
        }
      }}
    >
      {SLIDES.map((slide, index) => (
        <Link
          key={slide.href}
          href={slide.href}
          inert={index !== active}
          className={`group/slide relative col-start-1 row-start-1 flex flex-col justify-center pb-17 transition-opacity duration-500 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-green-400 motion-reduce:transition-none ${index === active ? "z-10 opacity-100" : "pointer-events-none opacity-0"}`}
        >
          <div className="relative h-40 overflow-hidden sm:absolute sm:inset-y-0 sm:right-0 sm:h-full sm:w-[60%]">
            <Image
              src={slide.image}
              alt=""
              fill
              preload={index === 0}
              loading={index === 0 ? undefined : "eager"}
              sizes="(max-width: 639px) calc(100vw - 16px), (max-width: 1023px) 60vw, (max-width: 1279px) calc(60vw - 211px), 556px"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-linear-to-t from-[#141f16] via-transparent sm:bg-linear-to-r sm:via-[#141f16]/30 sm:to-transparent" />
          </div>

          <div className="relative px-5 pt-2 sm:w-[55%] sm:px-8 sm:pt-6 xl:pl-10">
            <h2 className="text-[clamp(1.75rem,4.3vw,2.75rem)] leading-[1.05] font-extrabold tracking-tight text-white lg:text-[clamp(2rem,3.25vw,2.75rem)]">
              {slide.title}
              <span className="block text-green-400">{slide.accent}</span>
            </h2>
            <p className="mt-2.5 max-w-[34ch] text-sm leading-relaxed text-white/80 sm:text-base">
              {slide.description}
            </p>
            <span className="mt-4 inline-flex items-center gap-2 rounded-lg bg-green-400 px-4 py-2.5 text-sm font-extrabold text-green-950 transition-colors group-hover/slide:bg-green-300">
              {slide.cta}
              <ArrowRight aria-hidden="true" className="size-4" />
            </span>
          </div>
        </Link>
      ))}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center gap-2 px-5 pb-3 sm:px-8 xl:px-10">
        <button
          type="button"
          onClick={() => goTo(active - 1)}
          aria-label="Destaque anterior"
          className={`pointer-events-auto ${CONTROL_CLASS}`}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        {SLIDES.map((slide, index) => (
          <button
            key={slide.href}
            type="button"
            onClick={() => goTo(index)}
            aria-label={`${slide.title} ${slide.accent}`}
            aria-current={index === active}
            className="pointer-events-auto grid h-11 w-8 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-green-400"
          >
            <span
              className={`h-1.5 rounded-full transition-[width,background-color] motion-reduce:transition-none ${index === active ? "w-6 bg-green-400" : "w-2 bg-white/55"}`}
            />
          </button>
        ))}
        <button
          type="button"
          onClick={() => goTo(active + 1)}
          aria-label="Próximo destaque"
          className={`pointer-events-auto ${CONTROL_CLASS}`}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => setAutoplay(!autoplay)}
          aria-label={autoplay ? "Pausar rotação" : "Ativar rotação"}
          className={`pointer-events-auto ${CONTROL_CLASS}`}
        >
          {autoplay ? (
            <Pause aria-hidden="true" className="size-4" />
          ) : (
            <Play aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>
    </section>
  );
}

export default function HomeCalculatorBanner({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();

  if (pathname !== "/") return null;

  return (
    <div className="bg-background pt-3 md:pt-5">
      <div className="mx-auto grid max-w-7xl gap-4 px-2 md:gap-8 md:px-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <HighlightsCarousel />
        {children}
      </div>
    </div>
  );
}
