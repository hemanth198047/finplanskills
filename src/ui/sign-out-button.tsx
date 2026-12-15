"use client";
import { Icon } from "./icons";

/** Clears the account and category names kept on this device for offline quick-add. Pending entries are kept, tagged to their owner. */
function forget() { try { localStorage.removeItem("fp_quick_ctx"); } catch { /* storage unavailable */ } }

export function SignOutButton({ label, iconOnly = false }: { label: string; iconOnly?: boolean }) {
  return iconOnly
    ? <button onClick={forget} className="btn btn-quiet btn-small" aria-label={label}><Icon name="logout" size={20} /></button>
    : <button onClick={forget} className="btn btn-quiet w-full justify-start"><Icon name="logout" size={20} />{label}</button>;
}
