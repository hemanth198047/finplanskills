import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Banner, Button, Card, Field, H1, Muted } from "../ui/bits";
import { c, r } from "../ui/theme";
import { useApp } from "../ui/context";
import { useLoad } from "../ui/useLoad";
import { enqueue, newRef } from "../lib/queue";
import { cleanAmount } from "../lib/money";
import { isISODate, phoneToday } from "../lib/dates";
import { saveQueue } from "../lib/storage";

const Chip = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ paddingVertical: 9, paddingHorizontal: 14, borderRadius: r.pill, borderWidth: 1.5, borderColor: on ? c.violet : c.line, backgroundColor: on ? c.violetWash : c.white, marginRight: 8, marginBottom: 8 }}><Text style={{ color: c.ink, fontWeight: on ? "800" : "600", fontSize: 15 }}>{label}</Text></Pressable>
);

export default function Add() {
  const { api, queue, setQueue, syncNow } = useApp(), { data: ctx, error } = useLoad("quick-context", () => api.quickContext());
  const [kind, setKind] = useState<"expense" | "income">("expense"), [amount, setAmount] = useState(""), [desc, setDesc] = useState(""), [date, setDate] = useState(phoneToday()), [acct, setAcct] = useState<string | null>(null), [cat, setCat] = useState<string | null>(null), [msg, setMsg] = useState<{ tone: "success" | "error" | "info"; text: string } | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { if (ctx && !acct && ctx.accounts[0]) setAcct(ctx.accounts[0].id); }, [ctx, acct]);
  async function save() {
    setMsg(null); const a = cleanAmount(amount);
    if (!a) return setMsg({ tone: "error", text: "Type an amount like 250 or 1,250.50." });
    if (!acct) return setMsg({ tone: "error", text: "Choose an account." });
    if (!isISODate(date)) return setMsg({ tone: "error", text: "Write the date as year-month-day, like 2026-12-16." });
    if (!desc.trim()) return setMsg({ tone: "error", text: "Add a short note, like “Lunch”." });
    setBusy(true);
    const q = enqueue(queue, { ref: newRef(), accountId: acct, kind, amount: a, date, description: desc.trim().slice(0, 140), categoryId: cat });
    setQueue(q); await saveQueue(q);
    setAmount(""); setDesc(""); setCat(null);
    const err = await syncNow(); setBusy(false);
    setMsg(err ? { tone: "info", text: "Saved on this phone. It will be sent as soon as you are connected." } : { tone: "success", text: "Saved." });
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <H1>Add an entry</H1><Muted>Works without a connection. Entries wait on your phone and are sent when you are back online.</Muted><View style={{ height: 12 }} />
        {!ctx && error ? <Banner tone="warn">{error} Open this screen once while connected so your accounts are saved on the phone.</Banner> : null}
        <Card>
          <View style={{ flexDirection: "row", marginBottom: 12 }}><Chip label="Money out" on={kind === "expense"} onPress={() => setKind("expense")} /><Chip label="Money in" on={kind === "income"} onPress={() => setKind("income")} /></View>
          <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="250" />
          <Field label="Note" value={desc} onChangeText={setDesc} placeholder="Lunch" maxLength={140} />
          <Field label="Date" value={date} onChangeText={setDate} autoCapitalize="none" keyboardType="numbers-and-punctuation" hint="Year-month-day." />
          {ctx ? <><Text style={{ fontWeight: "700", color: c.ink, marginBottom: 6 }}>Account</Text><View style={{ flexDirection: "row", flexWrap: "wrap" }}>{ctx.accounts.length === 0 ? <Muted>No account you can add to yet.</Muted> : ctx.accounts.map((a) => <Chip key={a.id} label={a.name} on={acct === a.id} onPress={() => setAcct(a.id)} />)}</View>
            <Text style={{ fontWeight: "700", color: c.ink, marginVertical: 6 }}>Category (optional)</Text><View style={{ flexDirection: "row", flexWrap: "wrap" }}>{ctx.categories.map((x) => <Chip key={x.id} label={`${x.emoji} ${x.name}`} on={cat === x.id} onPress={() => setCat(cat === x.id ? null : x.id)} />)}</View></> : null}
          {msg ? <Banner tone={msg.tone}>{msg.text}</Banner> : null}
          <Button title="Save entry" onPress={save} busy={busy} disabled={!ctx} />
        </Card>
        {queue.pending.length > 0 ? <Banner tone="info">{queue.pending.length} waiting to be sent.</Banner> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
