"use client";
import { useActionState, useEffect, useRef } from "react";
import { addCommentAction } from "@/app/actions/collab";
import { Messages, Submit } from "@/ui/forms";

export function CommentForm({ type, id }: { type: string; id: string }) {
  const [state, action] = useActionState(addCommentAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="mt-3 space-y-2" noValidate>
      <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} />
      <Messages state={state} />
      <label htmlFor={`c-${id}`} className="sr-only">Add a comment</label>
      <textarea id={`c-${id}`} name="body" rows={2} maxLength={1000} className="input" placeholder="Add a comment for the household" defaultValue={state.values?.body} />
      <Submit pendingText="Sending…">Comment</Submit>
    </form>
  );
}
