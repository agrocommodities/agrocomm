"use client";

import { useState } from "react";
import { formatDocument, validateDocument } from "@/lib/document";

interface Props {
  defaultValue: string | null;
  className: string;
}

export default function DocumentField({ defaultValue, className }: Props) {
  const [value, setValue] = useState(formatDocument(defaultValue ?? ""));
  const status = validateDocument(value);

  let message = "Opcional. Usado para preencher seus pagamentos.";
  let messageClass = "text-white/50";
  if (status.state === "incomplete") {
    message = `${status.type} incompleto`;
  } else if (status.state === "valid") {
    message = `${status.type} válido`;
    messageClass = "text-green-400";
  } else if (status.state === "invalid") {
    message =
      status.type === "CPF"
        ? "CPF inválido. Se for CNPJ, continue digitando."
        : "CNPJ inválido";
    messageClass = "text-red-400";
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="document" className="text-xs text-white/60 font-medium">
        CPF/CNPJ (opcional)
      </label>
      <input
        id="document"
        name="document"
        type="text"
        value={value}
        onChange={(e) => setValue(formatDocument(e.target.value))}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="CPF ou CNPJ"
        aria-invalid={status.state === "invalid"}
        aria-describedby="document-status"
        className={className}
      />
      <p
        id="document-status"
        aria-live="polite"
        className={`text-xs ${messageClass}`}
      >
        {message}
      </p>
    </div>
  );
}
