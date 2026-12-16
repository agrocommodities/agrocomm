import GoogleButton from "@/components/auth/GoogleButton";
import GoogleNoticeBox from "@/components/auth/GoogleNoticeBox";
import type { GoogleNotice } from "@/lib/google-messages";

interface Props {
  enabled: boolean;
  label: string;
  notice?: GoogleNotice | null;
}

/** Botão do Google e separador exibidos acima dos formulários de acesso. */
export default function GoogleAuthSection({ enabled, label, notice }: Props) {
  if (!enabled && !notice) return null;

  return (
    <div className="flex flex-col gap-5 mb-5">
      {notice && <GoogleNoticeBox notice={notice} />}
      {enabled && (
        <>
          <GoogleButton label={label} />
          <div className="flex items-center gap-3 text-xs text-white/40">
            <span className="h-px flex-1 bg-white/10" />
            ou use seu e-mail
            <span className="h-px flex-1 bg-white/10" />
          </div>
        </>
      )}
    </div>
  );
}
