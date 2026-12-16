"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

type Props = Omit<React.ComponentProps<"input">, "type">;

/** Campo de senha com botão para mostrar/esconder o que foi digitado. */
export default function PasswordInput({ className = "", ...props }: Props) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? "text" : "password"}
        className={`w-full bg-white/10 border border-white/20 rounded-lg pl-4 pr-11 py-2.5 text-sm placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-green-400/50 transition ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Esconder senha" : "Mostrar senha"}
        title={visible ? "Esconder senha" : "Mostrar senha"}
        aria-controls={props.id}
        className="absolute inset-y-0 right-0 flex items-center px-3 rounded-r-lg text-white/40 hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400/50 transition-colors cursor-pointer"
      >
        <Icon className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
