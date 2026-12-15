import { listComments, type CommentTarget } from "@/server/comments";
import { deleteCommentAction } from "@/app/actions/collab";
import type { Ctx } from "@/server/context";
import { CommentForm } from "./comment-form";

export function Comments({ ctx, type, id }: { ctx: Ctx; type: CommentTarget; id: string }) {
  let items; try { items = listComments(ctx, type, id); } catch { return null; }
  return (
    <section className="card mt-5" aria-labelledby={`cm-${id}`}>
      <h2 id={`cm-${id}`} className="mb-1 text-xl font-bold">Comments</h2>
      <p className="mb-2 text-sm text-ink-soft">Seen only by people who can already see this.</p>
      {items.length === 0 ? <p className="text-ink-soft">No comments yet.</p> : (
        <ul className="divide-y divide-line">
          {items.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0"><p className="text-sm font-bold text-ink">{c.member_name} <span className="font-normal text-ink-soft">{c.created_at.slice(0, 10)}</span></p><p className="whitespace-pre-wrap break-words">{c.body}</p></div>
              {c.mine && <form action={deleteCommentAction}><input type="hidden" name="comment" value={c.id} /><button className="btn btn-quiet text-sm" aria-label="Delete your comment">Delete</button></form>}
            </li>
          ))}
        </ul>
      )}
      <CommentForm type={type} id={id} />
    </section>
  );
}
