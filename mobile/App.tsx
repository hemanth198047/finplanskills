import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { createApi, type Session } from "./src/lib/api";
import { emptyQueue, flush, type QueueState } from "./src/lib/queue";
import { clearAll, loadQueue, loadSession, saveQueue, saveSession } from "./src/lib/storage";
import { AppProvider, type AppCtx } from "./src/ui/context";
import { c } from "./src/ui/theme";
import Connect from "./src/screens/Connect";
import Home from "./src/screens/Home";
import Activity from "./src/screens/Activity";
import Add from "./src/screens/Add";
import Reports from "./src/screens/Reports";
import More from "./src/screens/More";

const TABS = [["home", "Home", "🏠"], ["activity", "Activity", "🧾"], ["add", "Add", "➕"], ["reports", "Reports", "📊"], ["more", "More", "⚙️"]] as const;
type Tab = (typeof TABS)[number][0];

function Shell({ session, onSignedOut }: { session: Session; onSignedOut: () => void }) {
  const insets = useSafeAreaInsets(), [tab, setTab] = useState<Tab>("home"), [queue, setQueueState] = useState<QueueState>(emptyQueue()), queueRef = useRef(queue), [busy, setBusy] = useState(false);
  const api = useMemo(() => createApi(session, { onSignedOut: () => { clearAll().finally(onSignedOut); } }), [session, onSignedOut]);
  const setQueue = useCallback((q: QueueState) => { queueRef.current = q; setQueueState(q); }, []);
  const syncNow = useCallback(async (): Promise<string | null> => {
    if (busy) return null; setBusy(true);
    try { const o = await flush(queueRef.current, api); setQueue(o.state); await saveQueue(o.state); return o.offline || o.message ? o.message ?? "Not connected." : null; } finally { setBusy(false); }
  }, [api, busy, setQueue]);
  useEffect(() => { loadQueue().then((q) => { setQueue(q); if (q.pending.length) flush(q, api).then((o) => { setQueue(o.state); saveQueue(o.state); }); }); }, [api, setQueue]);
  useEffect(() => { const sub = AppState.addEventListener("change", (st) => { if (st === "active" && queueRef.current.pending.length) syncNow(); }); return () => sub.remove(); }, [syncNow]);
  const value: AppCtx = { session, api, locale: session.household?.locale ?? "en-IN", currency: session.household?.currency ?? "INR", household: session.household?.name ?? "Hearth", queue, setQueue, syncNow, signOut: async () => { try { await api.logout(); } catch { /* server unreachable: the token is still erased here */ } await clearAll(); onSignedOut(); } };
  const Screen = { home: Home, activity: Activity, add: Add, reports: Reports, more: More }[tab];
  return (
    <AppProvider value={value}>
      <View style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}>
        <View style={{ flex: 1 }}><Screen /></View>
        <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: c.white, borderTopWidth: 1.5, borderTopColor: c.line, paddingBottom: insets.bottom }}>
          {TABS.map(([k, label, icon]) => (
            <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} accessibilityLabel={k === "more" && queue.failed.length ? `${label}, ${queue.failed.length} need attention` : label} onPress={() => setTab(k)} style={{ flex: 1, alignItems: "center", paddingVertical: 8 }}>
              <View style={{ backgroundColor: tab === k ? c.violetWash : "transparent", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 2 }}><Text style={{ fontSize: 22 }}>{icon}</Text></View>
              <Text style={{ fontSize: 12, fontWeight: tab === k ? "800" : "600", color: tab === k ? c.violet : c.soft }}>{label}{k === "more" && queue.failed.length ? " •" : ""}</Text>
            </Pressable>))}
        </View>
      </View>
    </AppProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => { loadSession().then((s) => setSession(s)); }, []);
  const out = useCallback(() => setSession(null), []);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {session === undefined ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.paper }}><ActivityIndicator color={c.violet} size="large" /></View>
        : session === null ? <GateWrap onSignedIn={async (s) => { await saveSession(s); setSession(s); }} />
        : <Shell session={session} onSignedOut={out} />}
    </SafeAreaProvider>
  );
}
function GateWrap({ onSignedIn }: { onSignedIn: (s: Session) => void }) { const insets = useSafeAreaInsets(); return <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: c.paper }}><Connect onSignedIn={onSignedIn} /></View>; }
