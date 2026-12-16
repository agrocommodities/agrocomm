"use client";

import { useState, useTransition } from "react";
import { Link2 } from "lucide-react";
import { unlinkGoogleAction } from "@/actions/google";
import GoogleButton from "@/components/auth/GoogleButton";
import GoogleNoticeBox from "@/components/auth/GoogleNoticeBox";
import SettingsSection from "@/components/SettingsSection";
import type { GoogleNotice } from "@/lib/google-messages";

interface Props {
  googleEmail: string | null;
  hasPassword: boolean;
  notice: GoogleNotice | null;
}

export default function GoogleAccountCard({
  googleEmail,
  hasPassword,
  notice,
}: Props) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleUnlink() {
    if (!confirm("Desvincular o Google? Você passará a entrar só com senha."))
      return;
    startTransition(async () => {
      const result = await unlinkGoogleAction();
      setError(result.error ?? null);
    });
  }

  return (
    <SettingsSection
      icon={Link2}
      title="Conta do Google"
      description="Entre no AgroComm sem digitar sua senha."
    >
      {notice && <GoogleNoticeBox notice={notice} />}
      {error && <GoogleNoticeBox notice={{ type: "error", text: error }} />}

      {googleEmail ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 break-words text-sm text-white/80">
            Vinculada a <strong className="text-white">{googleEmail}</strong>
          </p>
          {hasPassword ? (
            <button
              type="button"
              onClick={handleUnlink}
              disabled={pending}
              className="text-sm text-red-400 hover:text-red-300 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {pending ? "Desvinculando…" : "Desvincular"}
            </button>
          ) : (
            <p className="text-xs text-white/50">
              Para desvincular, defina antes uma senha acima.
            </p>
          )}
        </div>
      ) : (
        <div className="self-start">
          <GoogleButton label="Vincular conta do Google" intent="link" />
        </div>
      )}
    </SettingsSection>
  );
}
