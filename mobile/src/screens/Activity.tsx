import React, { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { Banner, Button, H1, Muted } from "../ui/bits";
import { c } from "../ui/theme";
import { useApp } from "../ui/context";
import { ApiError, type Tx } from "../lib/api";
import { formatMoney } from "../lib/money";
import { friendlyDate, phoneToday } from "../lib/dates";
import { readCache, writeCache } from "../lib/storage";

export default function Activity() {
  const { api, locale, queue } = useApp(), [items, setItems] = useState<Tx[]>([]), [loading, setLoading] = useState(true), [more, setMore] = useState(false), [error, setError] = useState<string | null>(null), [offline, setOffline] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await api.activity(); setItems(r.items); setMore(r.items.length >= 40); setError(null); setOffline(false); writeCache("activity", r.items); }
    catch (e) { const c0 = await readCache<Tx[]>("activity"); if (c0) setItems((p) => (p.length ? p : c0.data)); setOffline(e instanceof ApiError && e.offline); setError(e instanceof ApiError && e.status !== 401 ? e.message : null); }
    finally { setLoading(false); }
  }, [api]);
  useEffect(() => { readCache<Tx[]>("activity").then((x) => x && setItems(x.data)); load(); }, [load]);
  async function older() { const last = items[items.length - 1]; if (!last) return; try { const r = await api.activity(last.date); const seen = new Set(items.map((i) => i.id)), add = r.items.filter((i) => !seen.has(i.id)); setItems([...items, ...add]); setMore(add.length > 0 && r.items.length >= 40); } catch (e) { setError(e instanceof ApiError ? e.message : "Could not load more."); } }
  const today = phoneToday();
  return (
    <FlatList data={items} keyExtractor={(i) => i.id} contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={c.violet} />}
      ListHeaderComponent={<View><H1>Activity</H1><Muted>Latest entries from accounts you can see.</Muted><View style={{ height: 10 }} />
        {queue.pending.length > 0 ? <Banner tone="info">{queue.pending.length} {queue.pending.length === 1 ? "entry is" : "entries are"} waiting to be sent from this phone. They show here once saved.</Banner> : null}
        {offline ? <Banner tone="warn">No connection. Showing the last saved list.</Banner> : error ? <Banner tone="error">{error}</Banner> : null}</View>}
      ListEmptyComponent={loading ? undefined : <Muted>Nothing here yet.</Muted>}
      renderItem={({ item: t }) => (
        <View style={{ flexDirection: "row", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.line }} accessible accessibilityLabel={`${t.description}, ${formatMoney(t.amountMinor, t.currency, locale)}, ${friendlyDate(t.date, today)}`}>
          <Text style={{ fontSize: 24, width: 38 }}>{t.categoryEmoji ?? (t.kind === "income" ? "💰" : t.kind === "transfer" ? "↔️" : "🧾")}</Text>
          <View style={{ flex: 1, paddingRight: 8 }}><Text style={{ fontSize: 16, fontWeight: "700", color: c.ink }} numberOfLines={2}>{t.description}</Text><Muted>{t.accountName} · {friendlyDate(t.date, today)}{t.categoryName ? ` · ${t.categoryName}` : ""}</Muted></View>
          <Text style={{ fontSize: 16, fontWeight: "800", color: t.amountMinor >= 0 ? c.lagoonDeep : c.ink }}>{formatMoney(t.amountMinor, t.currency, locale)}</Text>
        </View>)}
      ListFooterComponent={more ? <View style={{ paddingTop: 12 }}><Button kind="secondary" title="Show older" onPress={older} /></View> : undefined} />
  );
}
