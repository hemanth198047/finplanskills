"use client";
import { useActionState, useState } from "react";
import { inviteAction, addMemberAction, settingsAction } from "@/app/actions/household";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";
import { Icon } from "@/ui/icons";

const ROLES = [["adult", "Adult"], ["teen", "Teenager"], ["child", "Child"], ["dependent", "Dependent"]] as const;

export function InviteForm() {
  const [state, action] = useActionState(inviteAction, {});
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="space-y-3" noValidate>
      <Messages state={state} />
      {state.link && (
        <div className="rounded-2xl bg-lagoon-wash p-3">
          <label htmlFor="invite-link" className="label">Private invite link</label>
          <div className="flex gap-2"><input id="invite-link" readOnly value={state.link} className="input" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-secondary btn-small shrink-0" onClick={() => { navigator.clipboard?.writeText(state.link!).then(() => setCopied(true)); }}><Icon name="link" size={18} />{copied ? "Copied" : "Copy"}</button></div>
          <p className="hint">This link is shown only now. Anyone who has it can join, so send it privately.</p>
        </div>
      )}
      <Field label="Their name" htmlFor="iname"><input id="iname" name="name" maxLength={80} className="input" defaultValue={state.values?.name} /></Field>
      <Field label="Role" htmlFor="irole"><select id="irole" name="role" className="input" defaultValue="adult">{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Submit pendingText="Creating…">Create invite link</Submit>
    </form>
  );
}

export function AddMemberForm() {
  const [state, action] = useActionState(addMemberAction, {});
  return (
    <form action={action} className="space-y-3" noValidate>
      <Messages state={state} />
      <Field label="Name" htmlFor="mname"><input id="mname" name="name" maxLength={80} className="input" defaultValue={state.values?.name} /></Field>
      <Field label="Role" htmlFor="mrole"><select id="mrole" name="role" className="input" defaultValue="child">{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Submit pendingText="Adding…">Add to household</Submit>
    </form>
  );
}

export function SettingsForm({ name, style }: { name: string; style: string }) {
  const [state, action] = useActionState(settingsAction, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2" noValidate>
      <div className="sm:col-span-2"><Messages state={state} /></div>
      <Field label="Household name" htmlFor="sname"><input id="sname" name="name" defaultValue={name} maxLength={80} className="input" /></Field>
      <Field label="How you handle money" htmlFor="sstyle" hint="Sets the default for new accounts only. Existing accounts keep their own setting.">
        <select id="sstyle" name="style" defaultValue={style} className="input">
          <option value="partly_shared">Partly shared</option><option value="shared">Fully shared</option><option value="mostly_separate">Mostly separate</option><option value="shared_goals_private_accounts">Shared goals, private accounts</option>
        </select>
      </Field>
      <div><Submit pendingText="Saving…">Save settings</Submit></div>
    </form>
  );
}
