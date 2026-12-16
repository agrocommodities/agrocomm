"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { quoteMenu } from "@/config";

const CLOSE_DELAY_MS = 200;

/**
 * Must be rendered inside the sticky <header>: the panel is positioned against
 * it, so no element in between may be positioned (relative/absolute).
 */
export default function MegaMenu({ label }: { label: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [headerBottom, setHeaderBottom] = useState(0);
  const [lastPathname, setLastPathname] = useState(pathname);
  const rootRef = useRef<HTMLElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovering = useRef(false);
  const panelId = useId();

  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  function cancelClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function handlePointerEnter(e: React.PointerEvent) {
    if (e.pointerType !== "mouse") return;
    hovering.current = true;
    cancelClose();
    setOpen(true);
  }

  function handlePointerLeave(e: React.PointerEvent) {
    if (e.pointerType !== "mouse") return;
    hovering.current = false;
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY_MS);
  }

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!open) return;

    function measure() {
      const button = buttonRef.current;
      // Hidden by the breakpoint (e.g. the device was rotated)
      if (!button?.offsetParent) {
        setOpen(false);
        return;
      }
      const header = button.closest("header");
      if (header) setHeaderBottom(header.getBoundingClientRect().bottom);
    }
    function handlePointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }

    // Back/forward between ?commodity= URLs does not change the pathname
    function handlePopState() {
      setOpen(false);
    }

    measure();
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const isQuotePage = pathname.startsWith("/cotacoes/");

  return (
    <>
      <div
        aria-hidden="true"
        style={{ top: headerBottom }}
        className={`xl:hidden fixed inset-x-0 bottom-0 bg-black/60 transition-opacity duration-200 motion-reduce:transition-none
          ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      />

      <nav
        ref={rootRef}
        aria-label={label}
        className={open ? "mega-menu-open" : undefined}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
            setOpen(false);
          }
        }}
      >
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          // Hovering already opened it: a mouse click must not close it again
          onClick={() => setOpen((o) => hovering.current || !o)}
          className={`text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1 cursor-pointer xl:py-4 xl:-my-4
            ${open || isQuotePage ? "text-green-300" : "hover:text-green-300"}`}
        >
          {label}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          />
        </button>

        <div
          id={panelId}
          style={{ maxHeight: `calc(100dvh - ${headerBottom}px)` }}
          className={`absolute inset-x-0 top-full overflow-y-auto overscroll-contain bg-alt-background border-y border-white/10 rounded-b-2xl xl:rounded-none shadow-2xl
            transition-[opacity,translate,visibility] duration-200 ease-out motion-reduce:transition-none
            ${open ? "visible opacity-100 translate-y-0" : "invisible opacity-0 -translate-y-2 pointer-events-none"}`}
        >
          <div className="max-w-7xl mx-auto grid gap-5 px-3 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-4 xl:grid-cols-[1fr_1fr_2fr] xl:gap-10 xl:px-0 xl:py-8">
            {quoteMenu.map((group) => (
              <section key={group.href} aria-label={group.name}>
                <Link
                  href={group.href}
                  prefetch={false}
                  onClick={() => setOpen(false)}
                  aria-current={pathname === group.href ? "page" : undefined}
                  className="group flex items-center gap-3 rounded-xl p-1.5 hover:bg-white/5 transition-colors"
                >
                  <span className="flex items-center justify-center w-10 h-10 shrink-0 rounded-lg bg-green-500/15 text-green-400">
                    <group.icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-tight group-hover:text-green-300 transition-colors">
                      {group.name}
                    </span>
                    <span className="block text-xs text-white/60 leading-snug">
                      {group.description}
                    </span>
                  </span>
                  <span className="flex items-center gap-0.5 shrink-0 text-xs font-semibold text-green-400">
                    Ver tudo
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </Link>

                <ul
                  className={`mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 ${
                    group.items.length > 6 ? "xl:grid-cols-3" : "xl:grid-cols-1"
                  }`}
                >
                  {group.items.map((item) => {
                    const active = pathname === item.href;
                    return (
                      <li
                        key={item.href}
                        className="max-sm:last:odd:col-span-2"
                      >
                        <Link
                          href={item.href}
                          prefetch={false}
                          onClick={() => setOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={`flex items-center gap-2.5 h-full min-h-11 rounded-lg px-3 py-2 text-sm leading-tight transition-colors
                            ${active ? "bg-green-500/15 text-green-300 font-semibold" : "bg-white/5 text-white/85 hover:bg-white/10 hover:text-white"}`}
                        >
                          <span
                            aria-hidden="true"
                            className="w-5 shrink-0 text-center text-base leading-none"
                          >
                            {item.emoji}
                          </span>
                          {item.name}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </nav>
    </>
  );
}
