import type { PaceState } from "@/domain/goals";
import { Icon } from "./icons";

export const PACE: Record<PaceState, { label: string; cls: string; bar: string; icon: "check" | "clock" | "alert" | "sparkle" }> = {
  done: { label: "Reached", cls: "bg-lagoon-wash text-lagoon-deep", bar: "bg-lagoon", icon: "check" },
  ahead: { label: "Ahead of plan", cls: "bg-lagoon-wash text-lagoon-deep", bar: "bg-lagoon", icon: "check" },
  on_track: { label: "On track", cls: "bg-lagoon-wash text-lagoon-deep", bar: "bg-lagoon", icon: "check" },
  a_little_behind: { label: "A little behind", cls: "bg-sun-wash text-[#7a4d00]", bar: "bg-sun-deep", icon: "clock" },
  behind: { label: "Behind", cls: "bg-coral-wash text-coral-deep", bar: "bg-coral", icon: "alert" },
  overdue: { label: "Date has passed", cls: "bg-coral-wash text-coral-deep", bar: "bg-coral", icon: "alert" },
  no_date: { label: "No date set", cls: "bg-violet-wash text-[#3d24b8]", bar: "bg-violet", icon: "sparkle" },
};
export function PacePill({ state }: { state: PaceState }) {
  const p = PACE[state];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-extrabold ${p.cls}`}><Icon name={p.icon} size={14} />{p.label}</span>;
}
export function Bar({ percent, label, cls = "bg-violet" }: { percent: number; label: string; cls?: string }) {
  return (
    <div className="h-3 overflow-hidden rounded-full bg-paper" role="progressbar" aria-label={label} aria-valuenow={Math.min(percent, 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${cls}`} style={{ width: `${Math.min(percent, 100)}%` }} />
    </div>
  );
}
