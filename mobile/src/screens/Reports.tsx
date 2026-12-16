import React, { useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Banner, Button, Card, H1, H2, Muted } from "../ui/bits";
import { c, r } from "../ui/theme";
import { useApp } from "../ui/context";
import { useLoad } from "../ui/useLoad";
import { formatMoney } from "../lib/money";
import type { Report, ReportInfo } from "../lib/api";

const PERIODS: [string, string][] = [["week", "Week"], ["month", "Month"], ["quarter", "Quarter"], ["half", "6 months"], ["year", "Year"]];

function Fmt(kind: string, v: string | number | null, cur: string, locale: string) { return v === null || v === undefined ? "-" : kind === "money" && typeof v === "number" ? formatMoney(v, cur, locale) : kind === "percent" ? `${v}%` : String(v); }

function ReportScreen({ info, onBack }: { info: ReportInfo; onBack: () => void }) {
  const { api, locale } = useApp(), [period, setPeriod] = useState("year"), { data, error, offline, loading, reload } = useLoad<Report>(`report.${info.id}.${period}`, () => api.report(info.id, period));
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.violet} />}>
      <Button kind="secondary" title="‹ All reports" onPress={onBack} /><H1>{info.title}</H1><Muted>{data?.periodLabel ?? info.blurb}</Muted><View style={{ height: 10 }} />
      {info.usesPeriod ? <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 6 }}>{PERIODS.map(([k, l]) => <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: period === k }} onPress={() => setPeriod(k)} style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: r.pill, borderWidth: 1.5, borderColor: period === k ? c.ink : c.line, backgroundColor: period === k ? c.ink : c.white, marginRight: 8, marginBottom: 8 }}><Text style={{ color: period === k ? c.white : c.ink, fontWeight: "700" }}>{l}</Text></Pressable>)}</View> : null}
      {offline ? <Banner tone="warn">No connection. Showing the last saved copy, if there is one.</Banner> : error ? <Banner tone="error">{error}</Banner> : null}
      {data ? <>
        {data.figures.length > 0 ? <Card>{data.figures.map((f) => <View key={f.label} style={{ marginBottom: 10 }}><Muted>{f.label}</Muted><Text style={{ fontSize: 22, fontWeight: "800", color: c.ink }}>{Fmt(f.kind, f.value, data.currency, locale)}</Text></View>)}</Card> : null}
        {data.tables.map((t, i) => (
          <Card key={i}><H2>{t.title}</H2>{t.rows.length === 0 ? <Muted>Nothing to show here.</Muted> : t.rows.slice(0, 40).map((row, ri) => (
            <View key={ri} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <Text style={{ fontWeight: "800", color: c.ink, fontSize: 16 }}>{Fmt(t.columns[0].kind, row[t.columns[0].key] ?? null, data.currency, locale)}</Text>
              {t.columns.slice(1).map((col) => <View key={col.key} style={{ flexDirection: "row", justifyContent: "space-between" }}><Muted>{col.label}</Muted><Text style={{ color: c.ink, fontSize: 14 }}>{Fmt(col.kind, row[col.key] ?? null, data.currency, locale)}</Text></View>)}
            </View>))}{t.rows.length > 40 ? <Muted>Showing the first 40 of {t.rows.length}. The website has the full list and a download.</Muted> : null}{t.note ? <Muted>{t.note}</Muted> : null}</Card>))}
        <Muted>{data.about}</Muted>{data.notes.map((n, i) => <Muted key={i}>{n}</Muted>)}
      </> : null}
    </ScrollView>
  );
}

export default function Reports() {
  const { api } = useApp(), { data, error, offline, loading, reload } = useLoad("reports.list", () => api.reports()), [open, setOpen] = useState<ReportInfo | null>(null);
  if (open) return <ReportScreen info={open} onBack={() => setOpen(null)} />;
  const groups = [...new Set((data?.reports ?? []).map((x) => x.group))];
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={c.violet} />}>
      <H1>Reports</H1><Muted>Every figure is plain arithmetic on your records, worked out by your server.</Muted><View style={{ height: 10 }} />
      {offline ? <Banner tone="warn">No connection. Showing the saved list.</Banner> : error ? <Banner tone="error">{error}</Banner> : null}
      {groups.map((g) => <View key={g}><H2>{g}</H2>{data!.reports.filter((x) => x.group === g).map((x) => (
        <Pressable key={x.id} accessibilityRole="button" onPress={() => setOpen(x)} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}><Card style={{ marginBottom: 10 }}><Text style={{ fontWeight: "800", color: c.ink, fontSize: 16 }}>{x.title}</Text><Muted>{x.blurb}</Muted></Card></Pressable>))}</View>)}
    </ScrollView>
  );
}
