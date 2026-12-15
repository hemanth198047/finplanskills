"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireCtx } from "@/server/context";
import { addComment, deleteComment, TARGETS, CommentError, type CommentTarget } from "@/server/comments";
import { addNote, deleteNote, ReviewError, NOTE_KINDS, type NoteKind } from "@/server/review";
import { dismissSuggestion, restoreSuggestions } from "@/server/suggestions";
import { s, friendly, type FormState } from "@/server/forms";

const msg = (e: unknown) => (e instanceof CommentError || e instanceof ReviewError ? e.message : friendly(e));

export async function addCommentAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const type = s(fd, "type") as CommentTarget, id = s(fd, "id");
  if (!TARGETS.includes(type)) return { error: "Something went wrong. Please reload the page." };
  try { addComment(ctx, type, id, s(fd, "body")); } catch (e) { return { error: msg(e), values: { body: s(fd, "body") } }; }
  revalidatePath("/", "layout");
  return { ok: "Comment added." };
}
export async function deleteCommentAction(fd: FormData) {
  const ctx = await requireCtx();
  try { deleteComment(ctx, s(fd, "comment")); } catch { /* already gone or not yours: nothing to do */ }
  revalidatePath("/", "layout");
}
export async function addNoteAction(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requireCtx(); const month = s(fd, "month"), kind = s(fd, "kind") as NoteKind;
  if (!(kind in NOTE_KINDS)) return { error: "Choose which prompt this answers." };
  try { addNote(ctx, month, kind, s(fd, "body")); } catch (e) { return { error: msg(e), values: { body: s(fd, "body"), kind } }; }
  revalidatePath("/review");
  return { ok: "Added." };
}
export async function deleteNoteAction(fd: FormData) {
  const ctx = await requireCtx(); let month = "";
  try { month = deleteNote(ctx, s(fd, "note")); } catch { redirect("/review"); }
  redirect(`/review?month=${month}`);
}
export async function dismissAction(fd: FormData) {
  const ctx = await requireCtx(); dismissSuggestion(ctx, s(fd, "key"));
  revalidatePath("/", "layout");
}
export async function restoreAction() {
  const ctx = await requireCtx(); restoreSuggestions(ctx);
  revalidatePath("/", "layout");
}
