import type { Api, QuickEntry } from "./api";
import { ApiError } from "./api";

export interface Failed { entry: QuickEntry; error: string }
export interface QueueState { pending: QuickEntry[]; failed: Failed[] }
export const emptyQueue = (): QueueState => ({ pending: [], failed: [] });

export function newRef(rand: () => number = Math.random): string {
  // Only used so the server can tell it already saved this entry, so it does not need to be secret.
  const h = (n: number) => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join("");
  return `${h(8)}-${h(4)}-4${h(3)}-${"89ab"[Math.floor(rand() * 4)]}${h(3)}-${h(12)}`;
}
export function enqueue(q: QueueState, e: QuickEntry): QueueState { return { ...q, pending: [...q.pending, e] }; }
export function dismissFailed(q: QueueState, ref: string): QueueState { return { ...q, failed: q.failed.filter((f) => f.entry.ref !== ref) }; }
/** Failed entries can be corrected and tried again, so they go back to waiting. */
export function retryFailed(q: QueueState, ref: string): QueueState {
  const f = q.failed.find((x) => x.entry.ref === ref); return f ? { pending: [...q.pending, f.entry], failed: q.failed.filter((x) => x !== f) } : q;
}

export interface FlushOutcome { state: QueueState; saved: number; offline: boolean; signedOut: boolean; message: string | null }
/** Sends waiting entries. Saved ones leave the queue; ones the server refuses move to "failed" with its reason; if the phone is offline nothing is lost. */
export async function flush(q: QueueState, api: Pick<Api, "quickSync">): Promise<FlushOutcome> {
  if (q.pending.length === 0) return { state: q, saved: 0, offline: false, signedOut: false, message: null };
  let state = q, saved = 0;
  for (let i = 0; i < q.pending.length; i += 50) {
    const batch = q.pending.slice(i, i + 50);
    try {
      const { results } = await api.quickSync(batch);
      const byRef = new Map(results.map((r) => [r.ref, r]));
      for (const e of batch) {
        const r = byRef.get(e.ref);
        if (r?.ok) { saved += r.duplicate ? 0 : 1; state = { ...state, pending: state.pending.filter((p) => p.ref !== e.ref) }; }
        else if (r && !r.ok) state = { pending: state.pending.filter((p) => p.ref !== e.ref), failed: [...state.failed, { entry: e, error: r.error }] };
        // no result for an entry: keep it waiting and try again next time
      }
    } catch (err) {
      if (err instanceof ApiError && err.offline) return { state, saved, offline: true, signedOut: false, message: err.message };
      if (err instanceof ApiError && err.status === 401) return { state, saved, offline: false, signedOut: true, message: err.message };
      return { state, saved, offline: false, signedOut: false, message: err instanceof Error ? err.message : "Could not send. Your entries are safe on this phone." };
    }
  }
  return { state, saved, offline: false, signedOut: false, message: null };
}
