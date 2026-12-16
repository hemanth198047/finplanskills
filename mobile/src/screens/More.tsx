import React from "react";
import { Alert, Linking, ScrollView, View } from "react-native";
import { Banner, Button, Card, H1, H2, Muted, Row } from "../ui/bits";
import { useApp } from "../ui/context";
import { dismissFailed, retryFailed } from "../lib/queue";
import { saveQueue } from "../lib/storage";

export default function More() {
  const { session, queue, setQueue, syncNow, signOut, household } = useApp(), [note, setNote] = React.useState<string | null>(null), [busy, setBusy] = React.useState(false);
  const act = async (q: typeof queue) => { setQueue(q); await saveQueue(q); };
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <H1>More</H1><Muted>{household}</Muted><View style={{ height: 12 }} />
      <Card><H2>Waiting to send</H2>
        {queue.pending.length === 0 && queue.failed.length === 0 ? <Muted>Nothing is waiting. Everything you entered has been saved on your server.</Muted> : null}
        {queue.pending.length > 0 ? <><Muted>{queue.pending.length} {queue.pending.length === 1 ? "entry" : "entries"} saved on this phone, not sent yet.</Muted><View style={{ height: 8 }} /><Button title="Send now" busy={busy} onPress={async () => { setBusy(true); const e = await syncNow(); setBusy(false); setNote(e ?? "Sent."); }} /></> : null}
        {note ? <Banner tone="info">{note}</Banner> : null}
        {queue.failed.map((f) => (
          <View key={f.entry.ref} style={{ marginTop: 8 }}><Banner tone="error">{f.entry.description} ({f.entry.amount}): {f.error}</Banner>
            <Button kind="secondary" title="Try again" onPress={() => act(retryFailed(queue, f.entry.ref))} /><Button kind="danger" title="Discard this entry" onPress={() => act(dismissFailed(queue, f.entry.ref))} /></View>))}
      </Card>
      <Card><H2>This phone</H2><Row left="Server" right={session.baseUrl.replace(/^https?:\/\//, "")} />
        <Muted style={{ marginTop: 8 }}>Signed in with a token that only this phone holds. You can sign this phone out from the website too, under Your data, then Manage phones.</Muted><View style={{ height: 10 }} />
        <Button kind="secondary" title="Open the website" onPress={() => Linking.openURL(session.baseUrl)} />
        <Button kind="danger" title="Sign out" onPress={() => Alert.alert("Sign out?", queue.pending.length ? `${queue.pending.length} entries not yet sent will be lost.` : "You can sign in again any time.", [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => signOut() }])} /></Card>
      <Card><H2>About</H2><Muted>Hearth is not a financial adviser. Figures are only as complete as the records added. Your data stays on your own server; this app keeps a short-lived copy on the phone for offline use, which is erased when you sign out.</Muted></Card>
    </ScrollView>
  );
}
