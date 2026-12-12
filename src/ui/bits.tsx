import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { formatMoney } from "@/domain/money";
import { PROVENANCE_LABEL, type Provenance } from "@/domain/types";

export function Money({ minor, currency, locale, tone, signed, compact, className = "" }: { minor: number; currency: string; locale: string; tone?: "auto" | "in" | "out"; signed?: boolean; compact?: boolean; className?: string }) {
  const cls = tone === "in" ? "money-in" : tone === "out" ? "money-out" : tone === "auto" ? (minor > 0 ? "money-in" : minor < 0 ? "money-out" : "") : "";
  return <span className={`tnum ${cls} ${className}`}>{formatMoney(minor, currency, locale, { signed, compact })}</span>;
}

export function ProvenanceBadge({ kind, label }: { kind: Provenance; label?: string }) {
  const cls = { user_entered: "badge-user", imported: "badge-imported", estimated: "badge-estimate", inferred: "badge-inferred" }[kind];
  const icon: IconName = kind === "imported" ? "link" : kind === "estimated" ? "sparkle" : kind === "inferred" ? "eye" : "pencil";
  return <span className={`badge ${cls}`}><Icon name={icon} size={13} />{label ?? PROVENANCE_LABEL[kind]}</span>;
}

export function DemoBadge() {
  return <span className="badge badge-demo">Fictional demo data</span>;
}

export function PageHeader({ title, subtitle, action, back }: { title: string; subtitle?: ReactNode; action?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 font-extrabold text-violet no-underline hover:underline">
          <Icon name="arrowL" size={18} />{back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-1 max-w-prose text-ink-soft">{subtitle}</p>}
        </div>
        {action}
      </div>
    </header>
  );
}

export function EmptyState({ title, children, action, icon = "sparkle" }: { title: string; children?: ReactNode; action?: ReactNode; icon?: IconName }) {
  return (
    <div className="card-flat text-center">
      <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-sun-wash text-[#7a4d00]"><Icon name={icon} /></div>
      <h2 className="text-xl font-bold">{title}</h2>
      {children && <p className="mx-auto mt-1 max-w-md text-ink-soft">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warn"; children: ReactNode }) {
  const t = {
    info: "bg-violet-wash text-ink border-[#cfc4ff]", error: "bg-coral-wash text-[#7d1d12] border-[#ffb7ab]",
    success: "bg-lagoon-wash text-[#064d4d] border-[#9fe3dc]", warn: "bg-sun-wash text-[#5c3a00] border-[#ffe08a]",
  }[tone];
  const icon: IconName = tone === "error" || tone === "warn" ? "alert" : tone === "success" ? "check" : "sparkle";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`mb-4 flex gap-3 rounded-2xl border-2 px-4 py-3 ${t}`}>
      <Icon name={icon} className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <p className="hint" id={htmlFor ? `${htmlFor}-hint` : undefined}>{hint}</p>}
    </div>
  );
}

export function Spinner() { return null; }
