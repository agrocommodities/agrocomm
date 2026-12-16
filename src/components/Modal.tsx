"use client";

import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type RefObject,
} from "react";

type CloseHandler = () => void;

const ModalCloseContext = createContext<RefObject<CloseHandler | null> | null>(
  null,
);

/** Troca o que acontece ao fechar o modal; sem efeito fora de um modal. */
export function useModalCloseHandler(handler: CloseHandler) {
  const handlerRef = useContext(ModalCloseContext);

  useEffect(() => {
    if (!handlerRef) return;
    handlerRef.current = handler;
    return () => {
      handlerRef.current = null;
    };
  }, [handlerRef, handler]);
}

export default function Modal({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const closeHandlerRef = useRef<CloseHandler | null>(null);

  const onClose = useCallback(() => {
    if (closeHandlerRef.current) closeHandlerRef.current();
    else router.back();
  }, [router]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center">
      {/* Overlay */}
      {/* biome-ignore lint/a11y/useSemanticElements: overlay div cannot be a button */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") onClose();
        }}
        role="button"
        tabIndex={-1}
        aria-label="Fechar modal"
      />

      {/* Modal */}
      {/* The panel clips the rounded corners; the inner area scrolls, keeping the scrollbar away from the edges */}
      <div className="relative z-10 flex flex-col w-full max-w-3xl max-h-[90dvh] sm:max-h-[85dvh] overflow-hidden mx-3 sm:mx-4 py-3 sm:pr-1.5 bg-[#394634] border border-white/15 rounded-2xl shadow-2xl">
        <div className="modal-scroll relative flex-1 min-h-0 overflow-y-auto px-4 py-2 sm:pl-8 sm:pr-6.5 sm:py-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="absolute top-2 right-4 sm:top-5 sm:right-6.5 z-10 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <ModalCloseContext value={closeHandlerRef}>
            {children}
          </ModalCloseContext>
        </div>
      </div>
    </div>
  );
}
