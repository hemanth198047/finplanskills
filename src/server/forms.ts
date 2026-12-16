import { NotFoundError, ForbiddenError } from "./accounts.ts";

export const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
export interface FormState { error?: string; ok?: string; values?: Record<string, string>; link?: string; warning?: string }
export const keep = (fd: FormData, keys: string[]): Record<string, string> => Object.fromEntries(keys.map((k) => [k, s(fd, k)]));

/** Turn a thrown error into text safe to show. Unknown errors are logged without details and replaced by a generic message. */
export function friendly(e: unknown): string {
  if (e instanceof NotFoundError || e instanceof ForbiddenError) return e.message;
  if (e instanceof Error && !(e as { code?: string }).code?.startsWith("ERR_SQLITE") && !/SQLITE|constraint/i.test(e.message)) return e.message;
  console.error("Unexpected error", e instanceof Error ? e.name : "unknown");
  return "Something went wrong and nothing was saved. Please try again.";
}

export const NOTICES: Record<string, { tone: "success" | "info" | "warn" | "error"; text: string }> = {
  added: { tone: "success", text: "Saved. It now appears in your activity." },
  updated: { tone: "success", text: "Changes saved." },
  deleted: { tone: "success", text: "Deleted." },
  sharing: { tone: "success", text: "Sharing updated. The change applies straight away." },
  balance: { tone: "success", text: "Balance saved and marked as confirmed today." },
  archived: { tone: "info", text: "Archived. It is hidden from lists and totals. You can restore it from Accounts." },
  restored: { tone: "success", text: "Restored." },
  invite_gone: { tone: "info", text: "Invitation cancelled. The link no longer works." },
  member_added: { tone: "success", text: "Added to your household." },
  member_removed: { tone: "info", text: "Removed from your household." },
  role: { tone: "success", text: "Role updated." },
  settings: { tone: "success", text: "Household settings saved." },
  mapped: { tone: "info", text: "Columns updated. Check the preview below." },
  undone: { tone: "info", text: "Import undone. Those transactions were removed." },
  connected: { tone: "success", text: "Connected. The first sync is done." },
  synced: { tone: "success", text: "Refreshed." },
  stopped: { tone: "info", text: "Sharing stopped. The connection can no longer fetch anything." },
  stopped_deleted: { tone: "info", text: "Sharing stopped and the imported data was deleted." },
  bill_added: { tone: "success", text: "Bill added. It will show up here as it comes due." },
  bill_saved: { tone: "success", text: "Bill updated." },
  bill_deleted: { tone: "info", text: "Bill deleted. Payments you recorded for it are still in your activity." },
  bill_paused: { tone: "info", text: "Paused. It will not appear until you resume it." },
  bill_resumed: { tone: "success", text: "Resumed." },
  bill_paid: { tone: "success", text: "Marked as paid." },
  bill_skipped: { tone: "info", text: "Skipped this one." },
  bill_reopened: { tone: "info", text: "Re-opened. Any payment you recorded is still in your activity." },
  budgets_saved: { tone: "success", text: "Budgets saved." },
  backup_restored: { tone: "success", text: "Backup restored. Everything starts private to you. Open each account to share it again." },
  transfer_linked: { tone: "success", text: "Linked as a transfer. It no longer counts as income or spending, and no balance changed." },
  transfer_unlinked: { tone: "info", text: "Unlinked. Both entries are back to ordinary money in and money out." },
  transfer_hidden: { tone: "info", text: "Hidden. We will not suggest that pair again." },
  email_sent: { tone: "success", text: "We sent a confirmation link to your email address. Reminders start only after you open it and press Confirm." },
  email_off: { tone: "info", text: "Reminder emails are off." },
  ai_on: { tone: "success", text: "AI help is on for your household. You can turn it off here at any time." },
  ai_off: { tone: "info", text: "AI help is off. Reports still work exactly the same." },
  ai_provider_saved: { tone: "success", text: "Saved. Use Test connection to check that it works." },
  ai_provider_removed: { tone: "info", text: "Provider key removed from Hearth." },
  ai_provider_ok: { tone: "success", text: "Connected. The provider answered." },
  ai_model_saved: { tone: "success", text: "Model changed. Use Test connection to check it works." },
  device_revoked: { tone: "info", text: "Signed out on that phone. It can no longer reach your data." },
  rule_added: { tone: "success", text: "Rule saved. New entries that match will be filed automatically. Use Apply to file existing ones." },
  rule_deleted: { tone: "info", text: "Rule removed. Entries it already filed keep their category." },
  lang_saved: { tone: "success", text: "Language saved on this device. Hindi covers menus and main headings for now." },
  debt_added: { tone: "success", text: "Added." },
  debt_saved: { tone: "success", text: "Updated." },
  debt_balance: { tone: "success", text: "Balance updated." },
  debt_archived: { tone: "info", text: "Archived. You can restore it from the Debts page." },
  debt_restored: { tone: "success", text: "Restored." },
  debt_deleted: { tone: "info", text: "Deleted." },
  goal_added: { tone: "success", text: "Goal added." },
  goal_saved: { tone: "success", text: "Goal updated." },
  goal_money: { tone: "success", text: "Saved." },
  goal_archived: { tone: "info", text: "Archived. You can restore it from the Goals page." },
  goal_restored: { tone: "success", text: "Restored." },
  goal_deleted: { tone: "info", text: "Goal deleted." },
  goal_round: { tone: "success", text: "Next round started." },
  failed: { tone: "error", text: "That did not work. Nothing was changed. Please try again." },
  forbidden: { tone: "error", text: "You do not have permission to do that." },
};
