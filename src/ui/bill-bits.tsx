import { STATUS_LABEL, type BillStatus } from "@/domain/recurrence";
import { Icon } from "./icons";

const CLS: Record<BillStatus, string> = {
  overdue: "bg-coral-wash text-coral-deep", due_today: "bg-coral-wash text-coral-deep", due_soon: "bg-sun-wash text-[#7a4d00]",
  upcoming: "bg-violet-wash text-[#3d24b8]", paid: "bg-lagoon-wash text-lagoon-deep", skipped: "bg-paper text-ink-soft",
};
/** Always text plus an icon for urgent states, so meaning never depends on colour alone. */
export function StatusPill({ status }: { status: BillStatus }) {
  const icon = status === "paid" ? "check" : status === "overdue" || status === "due_today" ? "alert" : status === "due_soon" ? "clock" : null;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-extrabold ${CLS[status]}`}>{icon && <Icon name={icon} size={14} />}{STATUS_LABEL[status]}</span>;
}
