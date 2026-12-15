"use client";

import { useState, useTransition } from "react";
import { BriefcaseBusiness, Lock, User } from "lucide-react";
import { updateOwnRoleAction } from "@/actions/auth";
import { RoleIconRenderer } from "@/components/admin/IconPicker";
import SettingsSection from "@/components/SettingsSection";
import type { SelfAssignableRole } from "@/lib/roles";

interface Props {
  roles: SelfAssignableRole[];
  currentRoleId: number | null;
  /** Set when the current role can only be changed by an administrator. */
  lockedRoleName: string | null;
}

export default function RoleSelector({
  roles,
  currentRoleId,
  lockedRoleName,
}: Props) {
  const [savedId, setSavedId] = useState(currentRoleId);
  const [selectedId, setSelectedId] = useState(currentRoleId);
  const [message, setMessage] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  if (lockedRoleName) {
    return (
      <SettingsSection icon={BriefcaseBusiness} title="Cargo">
        <div className="flex items-start gap-3 rounded-lg border border-white/10 bg-white/5 px-4 py-3">
          <Lock className="mt-0.5 w-4 h-4 shrink-0 text-white/40" />
          <div>
            <p className="text-sm font-medium">{lockedRoleName}</p>
            <p className="mt-0.5 text-xs text-white/50">
              Este cargo tem permissões especiais e só pode ser alterado por um
              administrador.
            </p>
          </div>
        </div>
      </SettingsSection>
    );
  }

  function handleSave() {
    setMessage(null);
    startTransition(async () => {
      const result = await updateOwnRoleAction(selectedId);
      if (result.error) {
        setMessage({ type: "error", text: result.error });
        return;
      }
      setSavedId(selectedId);
      setMessage({ type: "success", text: "Cargo atualizado com sucesso!" });
    });
  }

  const options = [
    ...roles,
    {
      id: null,
      name: "Sem cargo",
      description: "Não informar minha atuação",
      icon: null,
    },
  ];

  return (
    <SettingsSection
      icon={BriefcaseBusiness}
      title="Cargo"
      description="Escolha a opção que melhor descreve sua atuação no agro."
    >
      <fieldset disabled={pending} className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">Cargo</legend>
        {options.map((option) => {
          const selected = selectedId === option.id;
          return (
            <label
              key={option.id ?? "none"}
              className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition has-focus-visible:ring-2 has-focus-visible:ring-green-400/50 ${
                selected
                  ? "bg-green-600/20 border-green-400/30"
                  : "bg-white/5 border-white/10 hover:border-white/30"
              }`}
            >
              <input
                type="radio"
                name="ownRole"
                value={option.id ?? ""}
                checked={selected}
                onChange={() => {
                  setSelectedId(option.id);
                  setMessage(null);
                }}
                className="sr-only"
              />
              <span
                className={`shrink-0 ${selected ? "text-green-400" : "text-white/40"}`}
              >
                {option.icon ? (
                  <RoleIconRenderer
                    iconName={option.icon}
                    className="w-5 h-5"
                  />
                ) : (
                  <User className="w-5 h-5" />
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{option.name}</span>
                {option.description && (
                  <span className="block text-xs text-white/50">
                    {option.description}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>

      {message && (
        <p
          role={message.type === "error" ? "alert" : "status"}
          className={`text-sm border rounded-lg px-4 py-2.5 ${
            message.type === "error"
              ? "text-red-400 bg-red-400/10 border-red-400/20"
              : "text-green-400 bg-green-400/10 border-green-400/20"
          }`}
        >
          {message.text}
        </p>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={pending || selectedId === savedId}
        className="self-start bg-green-600 hover:bg-green-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm px-6 py-3 rounded-lg transition-colors cursor-pointer"
      >
        {pending ? "Salvando…" : "Salvar cargo"}
      </button>
    </SettingsSection>
  );
}
