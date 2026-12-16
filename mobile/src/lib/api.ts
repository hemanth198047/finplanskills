export class ApiError extends Error { constructor(message: string, public status: number, public offline = false) { super(message); } }
export interface HouseholdInfo { name: string; currency: string; locale: string }
export interface Session { baseUrl: string; token: string; household?: HouseholdInfo }
type Fetch = typeof fetch;

export interface QuickEntry { ref: string; accountId: string; kind: "expense" | "income"; amount: string; date: string; description: string; categoryId?: string | null }
export type QuickResult = { ref: string; ok: true; id: string; duplicate: boolean } | { ref: string; ok: false; error: string };
export interface Summary {
  household: { name: string; currency: string; locale: string }; today: string; period: { start: string; end: string; label: string };
  flow: { in_minor: number; out_minor: number; net_minor: number }; prevFlow: { in_minor: number; out_minor: number };
  liquidMinor: number; owedOnCardsMinor: number; debtsMinor: number; mixedCurrency: boolean;
  accounts: { id: string; name: string; kind: string; balanceMinor: number; currency: string; stale: boolean }[];
  topCategories: { id: string; name: string; emoji: string; minor: number }[]; review: { uncategorised: number; possible_duplicates: number; possible_transfers: number }; hasAccounts: boolean;
}
export interface Tx { id: string; accountName: string; kind: string; amountMinor: number; currency: string; date: string; description: string; categoryName: string | null; categoryEmoji: string | null; source: string; verification: string }
export interface QuickContext { userId: string; currency: string; today: string; accounts: { id: string; name: string; currency: string }[]; categories: { id: string; name: string; emoji: string; tier: string }[] }
export interface ReportInfo { id: string; title: string; blurb: string; group: string; usesPeriod: boolean }
export interface Report { id: string; title: string; about: string; currency: string; periodLabel: string | null; figures: { label: string; kind: string; value: number | string | null }[]; tables: { title: string; columns: { key: string; label: string; kind: string }[]; rows: Record<string, string | number | null>[]; note?: string }[]; notes: string[] }
export interface LoginResult { token: string; expires: string; user: { name: string; email: string }; household: { name: string; currency: string; locale: string } }

/** Talks to the person's own Hearth server. `onSignedOut` is called when the server says this phone is no longer signed in. */
export function createApi(session: Session | null, opts: { fetch?: Fetch; onSignedOut?: () => void; baseUrl?: string } = {}) {
  const f: Fetch = opts.fetch ?? fetch, base = (session?.baseUrl ?? opts.baseUrl ?? "").replace(/\/+$/, "");
  async function call<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (init.body !== undefined) headers["content-type"] = "application/json";
    if (init.auth !== false && session) headers.authorization = `Bearer ${session.token}`;
    let res: Response;
    try { res = await f(base + path, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) }); }
    catch { throw new ApiError("Could not reach your Hearth server. Check your connection and the server address.", 0, true); }
    let data: any = null; try { data = await res.json(); } catch { /* not JSON */ }
    if (res.status === 401 && init.auth !== false) { opts.onSignedOut?.(); throw new ApiError("You were signed out. Please sign in again.", 401); }
    if (!res.ok) throw new ApiError(typeof data?.error === "string" ? data.error : `The server answered with an error (${res.status}).`, res.status);
    return data as T;
  }
  return {
    login: (email: string, password: string, deviceName: string) => call<LoginResult>("/api/mobile/login", { method: "POST", auth: false, body: { email, password, deviceName } }),
    logout: () => call<{ ok: true }>("/api/mobile/logout", { method: "POST", body: {} }),
    summary: () => call<Summary>("/api/mobile/summary"),
    activity: (before?: string) => call<{ items: Tx[] }>(`/api/mobile/activity?limit=40${before ? `&before=${encodeURIComponent(before)}` : ""}`),
    quickContext: () => call<QuickContext>("/api/mobile/quick-context"),
    quickSync: (entries: QuickEntry[]) => call<{ results: QuickResult[] }>("/api/mobile/quick-sync", { method: "POST", body: { entries } }),
    reports: () => call<{ reports: ReportInfo[] }>("/api/mobile/reports"),
    report: (id: string, period: string) => call<Report>(`/api/mobile/reports/${encodeURIComponent(id)}?p=${encodeURIComponent(period)}`),
  };
}
export type Api = ReturnType<typeof createApi>;
