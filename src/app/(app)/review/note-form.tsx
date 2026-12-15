"use client";
import { useActionState, useEffect, useRef } from "react";
import { addNoteAction } from "@/app/actions/collab";
import { Messages, Submit } from "@/ui/forms";
import { NOTE_LABELS } from "./labels";

export function NoteForm({ month }: { month: string }) {
  const [state, action] = useActionState(addNoteAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3" noValidate>
      <input type="hidden" name="month" value={month} /><Messages state={state} />
      <div><label htmlFor="kind" className="mb-1 block font-extrabold">Add a note</label>
        <select id="kind" name="kind" className="input" defaultValue={state.values?.kind || "went_well"}>{Object.entries(NOTE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <div><label htmlFor="body" className="sr-only">Your note</label><textarea id="body" name="body" rows={2} maxLength={500} className="input" defaultValue={state.values?.body} /></div>
      <Submit pendingText="Adding…">Add to the review</Submit>
    </form>
  );
}
