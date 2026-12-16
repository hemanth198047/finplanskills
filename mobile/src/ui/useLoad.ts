import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../lib/api";
import { readCache, writeCache } from "../lib/storage";

/** Loads from the server, keeps the last good copy, and falls back to it when the phone has no signal. */
export function useLoad<T>(key: string, fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null), [at, setAt] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [offline, setOffline] = useState(false), [loading, setLoading] = useState(true);
  const f = useRef(fetcher); f.current = fetcher;
  const load = useCallback(async () => {
    setLoading(true);
    try { const d = await f.current(); setData(d); setAt(new Date().toISOString()); setError(null); setOffline(false); writeCache(key, d); }
    catch (e) {
      const c = await readCache<T>(key);
      if (c) { setData((p) => p ?? c.data); setAt((p) => p ?? c.at); }
      setOffline(e instanceof ApiError && e.offline); setError(e instanceof ApiError ? (e.status === 401 ? null : e.message) : "Something went wrong.");
    } finally { setLoading(false); }
  }, [key]);
  useEffect(() => { readCache<T>(key).then((c) => { if (c) { setData(c.data); setAt(c.at); } }); load(); }, [key, load]);
  return { data, at, error, offline, loading, reload: load };
}
