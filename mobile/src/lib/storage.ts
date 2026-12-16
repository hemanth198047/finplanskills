import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import type { Session } from "./api";
import { emptyQueue, type QueueState } from "./queue";

const SESSION = "hearth.session", QUEUE = "hearth.queue", CACHE = "hearth.cache.";
/** The sign-in token lives in the phone's secure storage. Everything else is ordinary app storage. */
export async function loadSession(): Promise<Session | null> {
  try { const raw = await SecureStore.getItemAsync(SESSION); if (!raw) return null; const s = JSON.parse(raw); return typeof s?.baseUrl === "string" && typeof s?.token === "string" ? s : null; } catch { return null; }
}
export const saveSession = (s: Session) => SecureStore.setItemAsync(SESSION, JSON.stringify(s));
export async function clearAll() { try { await SecureStore.deleteItemAsync(SESSION); } catch { /* nothing stored */ } await AsyncStorage.removeMany((await AsyncStorage.getAllKeys()).filter((x) => x.startsWith("hearth."))); }

export async function loadQueue(): Promise<QueueState> {
  try { const raw = await AsyncStorage.getItem(QUEUE); const q = raw ? JSON.parse(raw) : null; return q && Array.isArray(q.pending) && Array.isArray(q.failed) ? q : emptyQueue(); } catch { return emptyQueue(); }
}
export const saveQueue = (q: QueueState) => AsyncStorage.setItem(QUEUE, JSON.stringify(q));

/** The last good copy of a screen's data, so the app still shows something with no signal. */
export async function readCache<T>(key: string): Promise<{ at: string; data: T } | null> {
  try { const raw = await AsyncStorage.getItem(CACHE + key); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export const writeCache = (key: string, data: unknown) => AsyncStorage.setItem(CACHE + key, JSON.stringify({ at: new Date().toISOString(), data })).catch(() => {});
