import type { GoogleNotice } from "@/lib/google-messages";

const STYLES: Record<GoogleNotice["type"], string> = {
  error: "text-red-400 bg-red-400/10 border-red-400/20",
  info: "text-white/80 bg-white/10 border-white/20",
  success: "text-green-400 bg-green-400/10 border-green-400/20",
};

export default function GoogleNoticeBox({ notice }: { notice: GoogleNotice }) {
  return (
    <p
      role={notice.type === "error" ? "alert" : "status"}
      className={`text-sm border rounded-lg px-4 py-2.5 ${STYLES[notice.type]}`}
    >
      {notice.text}
    </p>
  );
}
