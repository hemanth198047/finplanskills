"use client";
import { useCallback, useEffect, useRef, useState } from "react";

interface Ctx { userId: string; currency: string; today: string; accounts: { id: string; name: string; currency: string }[]; categories: { id: string; name: string; emoji: string | null; tier: string }[] }
interface Queued { ref: string; userId: string; accountId: string; kind: "expense" | "income"; amount: string; date: string; description: string; categoryId: string }
const CTX = "fp_quick_ctx", QUEUE = "fp_quick_queue";

const read = <T,>(k: string, fallback: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const uuid = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/[x]/g, () => ((Math.random() * 16) | 0).toString(16)));
const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function QuickAdd() {
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [status, setStatus] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [online, setOnline] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const syncing = useRef(false);
  const [kind, setKind] = useState<"expense" | "income">("expense");

  const saveQueue = (q: Queued[]) => { setQueue(q); write(QUEUE, q); };

  const sync = useCallback(async (c: Ctx | null) => {
    if (syncing.current || !c || !navigator.onLine) return;
    const mine = read<Queued[]>(QUEUE, []).filter((q) => q.userId === c.userId);
    if (mine.length === 0) return;
    syncing.current = true;
    try {
      const res = await fetch("/api/quick-sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: c.userId, entries: mine.slice(0, 50) }) });
      if (res.status === 401) { setSignedOut(true); setStatus("Sign in to save your waiting entries. They are kept on this device."); return; }
      if (!res.ok) { setStatus("Could not save just now. Your entries are still on this device."); return; }
      const { results } = (await res.json()) as { results: ({ ref: string; ok: true } | { ref: string; ok: false; error: string })[] };
      const done = new Set(results.filter((r) => r.ok).map((r) => r.ref));
      const bad: Record<string, string> = {};
      for (const r of results) if (!r.ok) bad[r.ref] = r.error;
      setErrors(bad);
      const rest = read<Queued[]>(QUEUE, []).filter((q) => !done.has(q.ref));
      saveQueue(rest);
      setStatus(done.size ? `${done.size} saved to Hearth.${Object.keys(bad).length ? " Some need a fix below." : ""}` : "Some entries need a fix below.");
    } catch { setStatus("You look offline. Your entries are safe on this device and will save when you reconnect."); }
    finally { syncing.current = false; }
  }, []);

  const load = useCallback(async () => {
    const stored = read<Ctx | null>(CTX, null);
    if (stored) setCtx(stored);
    if (!navigator.onLine) return stored;
    try {
      const res = await fetch("/api/quick-context", { cache: "no-store" });
      if (res.status === 401) { setSignedOut(true); try { localStorage.removeItem(CTX); } catch {} setCtx(null); return null; }
      if (res.ok) { const fresh = (await res.json()) as Ctx; write(CTX, fresh); setCtx(fresh); setSignedOut(false); return fresh; }
    } catch { /* offline: use what is stored */ }
    return stored;
  }, []);

  useEffect(() => {
    setQueue(read<Queued[]>(QUEUE, [])); setOnline(navigator.onLine);
    let alive = true;
    load().then((c) => { if (alive) sync(c); });
    const on = () => { setOnline(true); load().then((c) => sync(c)); }, off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { alive = false; window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, [load, sync]);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ctx) return;
    const f = new FormData(e.currentTarget);
    const entry: Queued = { ref: uuid(), userId: ctx.userId, accountId: String(f.get("accountId") ?? ""), kind, amount: String(f.get("amount") ?? ""), date: String(f.get("date") ?? todayLocal()), description: String(f.get("description") ?? "").slice(0, 200), categoryId: String(f.get("categoryId") ?? "") };
    if (!entry.accountId || !entry.amount.trim()) { setStatus("Choose an account and enter an amount."); return; }
    // Always queue first, then sync, so nothing is lost if the connection drops mid-way.
    if (!write(QUEUE, [...read<Queued[]>(QUEUE, []), entry])) { setStatus("This device has no room to keep the entry. Nothing was saved."); return; }
    setQueue(read<Queued[]>(QUEUE, []));
    setStatus(navigator.onLine ? "Saving…" : "Saved on this device. It will go to Hearth when you are back online.");
    e.currentTarget.reset();
    sync(ctx);
  }

  const mine = queue.filter((q) => !ctx || q.userId === ctx.userId);
  const other = queue.length - mine.length;
  const nameOf = (id: string) => ctx?.accounts.find((a) => a.id === id)?.name ?? "Account";

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold">Quick add</h1>
      <p className="mt-1 text-ink-soft">Note a spend or a payment in a few taps. It works without a connection and saves to Hearth when you are back online.</p>
      <p className={`mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold ${online ? "bg-lagoon-wash text-ink" : "bg-sun-wash text-ink"}`}>{online ? "Online" : "Offline: entries are kept on this device"}</p>
      <p role="status" aria-live="polite" className="mt-3 min-h-6 font-bold">{status}</p>
      {signedOut && !ctx && <p className="card mt-3">You are signed out. <a className="font-bold text-violet underline" href="/login">Sign in</a> and come back here. Entries already waiting stay on this device.</p>}
      {!ctx && !signedOut && <p className="card mt-3">Open this page once while online and signed in, so Hearth can keep your account names for offline use.</p>}
      {ctx && ctx.accounts.length === 0 && <p className="card mt-3">You do not have an account you can add to yet.</p>}
      {ctx && ctx.accounts.length > 0 && (
        <form onSubmit={submit} className="card mt-4 space-y-4">
          <fieldset><legend className="mb-1 font-bold">What kind?</legend>
            <div className="flex gap-2">
              {(["expense", "income"] as const).map((k) => (
                <label key={k} className="choice flex-1"><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><span className="choice-body block text-center font-extrabold">{k === "expense" ? "Money out" : "Money in"}</span></label>
              ))}
            </div></fieldset>
          <div><label htmlFor="q-amount" className="mb-1 block font-bold">Amount</label>
            <input id="q-amount" name="amount" inputMode="decimal" autoComplete="off" required className="input" placeholder="250" /></div>
          <div><label htmlFor="q-account" className="mb-1 block font-bold">Account</label>
            <select id="q-account" name="accountId" className="input" required>{ctx.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <div><label htmlFor="q-cat" className="mb-1 block font-bold">Category <span className="font-normal text-ink-soft">(optional)</span></label>
            <select id="q-cat" name="categoryId" className="input"><option value="">Decide later</option>{ctx.categories.map((c) => <option key={c.id} value={c.id}>{c.emoji ? `${c.emoji} ` : ""}{c.name}</option>)}</select></div>
          <div><label htmlFor="q-date" className="mb-1 block font-bold">Date</label>
            <input id="q-date" name="date" type="date" defaultValue={todayLocal()} required className="input" /></div>
          <div><label htmlFor="q-desc" className="mb-1 block font-bold">Note <span className="font-normal text-ink-soft">(optional)</span></label>
            <input id="q-desc" name="description" maxLength={200} className="input" placeholder="Auto fare" /></div>
          <button className="btn btn-primary w-full">Add entry</button>
        </form>
      )}
      {(mine.length > 0 || other > 0) && (
        <section className="mt-6" aria-labelledby="wait"><h2 id="wait" className="mb-2 text-xl font-bold">Waiting to save ({mine.length})</h2>
          <ul className="space-y-2">
            {mine.map((q) => (
              <li key={q.ref} className="card flex items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-bold">{q.kind === "expense" ? "Out" : "In"} {q.amount} · {nameOf(q.accountId)}</p>
                  <p className="truncate text-sm text-ink-soft">{q.date}{q.description ? ` · ${q.description}` : ""}</p>
                  {errors[q.ref] && <p className="mt-1 text-sm font-bold text-coral-deep">Could not save: {errors[q.ref]}</p>}</div>
                <button type="button" className="btn btn-quiet btn-small" onClick={() => saveQueue(read<Queued[]>(QUEUE, []).filter((x) => x.ref !== q.ref))} aria-label={`Discard entry ${q.amount}`}>Discard</button>
              </li>
            ))}
          </ul>
          {other > 0 && <p className="mt-3 text-sm text-ink-soft">{other} waiting {other === 1 ? "entry belongs" : "entries belong"} to someone else who used this device. They will save when that person signs in.</p>}
        </section>
      )}
      <p className="mt-6 text-sm text-ink-soft">Quick add is in English for now. Account and category names are kept on this device only until you sign out. Entries are checked again by Hearth when they save.</p>
    </div>
  );
}
