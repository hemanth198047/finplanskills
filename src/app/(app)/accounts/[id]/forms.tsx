"use client";
import { useActionState } from "react";
import { updateBalanceAction, sharingAction, deleteAccountAction } from "@/app/actions/accounts";
import { Messages, Submit } from "@/ui/forms";
import { VISIBILITY_LABEL, ROLE_LABEL, type Visibility, type Role } from "@/domain/types";

export function BalanceForm({ id }: { id: string }) {
  const [state, action] = useActionState(updateBalanceAction, {});
  return (
    <form action={action} className="space-y-3">
      <Messages state={state} />
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1"><label htmlFor="balance" className="label">Real balance today</label><input id="balance" name="balance" inputMode="decimal" autoComplete="off" className="input" placeholder="e.g. 12,500.50" /></div>
        <Submit className="btn btn-primary" pendingText="Saving…">Save balance</Submit>
      </div>
      <button name="mode" value="same" formNoValidate className="btn btn-quiet btn-small">It already matches, mark as confirmed</button>
    </form>
  );
}

export function SharingForm({ id, visibility, members, grants }: { id: string; visibility: Visibility; members: { id: string; name: string; role: Role }[]; grants: { member_id: string; level: string }[] }) {
  const [state, action] = useActionState(sharingAction, {});
  const g = new Map(grants.map((x) => [x.member_id, x.level]));
  return (
    <form action={action} className="space-y-4">
      <Messages state={state} />
      <input type="hidden" name="id" value={id} />
      <fieldset>
        <legend className="sr-only">Who can see this account</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(VISIBILITY_LABEL) as Visibility[]).map((v) => (
            <label key={v} className="choice"><input type="radio" name="visibility" value={v} defaultChecked={visibility === v} />
              <span className="choice-body block"><span className="block font-extrabold">{VISIBILITY_LABEL[v].title}</span><span className="block text-sm text-ink-soft">{VISIBILITY_LABEL[v].help}</span></span></label>
          ))}
        </div>
      </fieldset>
      {members.length > 0 && (
        <fieldset>
          <legend className="mb-1 font-extrabold">Choose people for this account</legend>
          <p className="hint mb-2">Used when you pick “Selected people”, and to give someone extra access under “Whole household” or “Totals only”. Has no effect under “Only me”. Children and dependents see totals only unless you pick more here.</p>
          <ul className="divide-y divide-line rounded-2xl border-2 border-line">
            {members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <label htmlFor={`g-${m.id}`} className="font-bold">{m.name} <span className="font-normal text-ink-soft">({ROLE_LABEL[m.role]})</span></label>
                <select id={`g-${m.id}`} name={`grant_${m.id}`} defaultValue={g.get(m.id) ?? ""} className="input !w-auto !min-h-10 !py-1">
                  <option value="">Default for this setting</option><option value="totals">Totals only</option><option value="details">Can view transactions</option><option value="edit">Can view and add transactions</option>
                </select>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
      <Submit pendingText="Saving…">Save sharing</Submit>
    </form>
  );
}

export function DangerZone({ id }: { id: string }) {
  const [state, action] = useActionState(deleteAccountAction, {});
  return (
    <details className="mt-5 rounded-2xl border-2 border-coral-wash p-4">
      <summary className="cursor-pointer font-extrabold text-coral-deep">Delete this account permanently</summary>
      <form action={action} className="mt-3 space-y-3">
        <Messages state={state} />
        <input type="hidden" name="id" value={id} />
        <p className="text-ink-soft">This removes the account and every transaction in it. This cannot be undone. If you only want it out of sight, archive it instead.</p>
        <div><label htmlFor="confirm" className="label">Type the word delete to confirm</label><input id="confirm" name="confirm" autoComplete="off" className="input max-w-xs" /></div>
        <Submit className="btn btn-danger" pendingText="Deleting…">Delete account and transactions</Submit>
      </form>
    </details>
  );
}
