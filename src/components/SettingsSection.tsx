import type { LucideIcon } from "lucide-react";

interface Props {
  icon: LucideIcon;
  title: string;
  description?: string;
  children: React.ReactNode;
}

export default function SettingsSection({
  icon: Icon,
  title,
  description,
  children,
}: Props) {
  return (
    <section className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-6">
      <div className="mb-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <Icon className="w-5 h-5 shrink-0 text-green-400" />
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-white/50">{description}</p>
        )}
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </section>
  );
}
