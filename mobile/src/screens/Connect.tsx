import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Banner, Button, Card, Field, H1, Muted } from "../ui/bits";
import { c } from "../ui/theme";
import { normalizeServerUrl } from "../lib/server-url";
import { createApi, ApiError, type Session } from "../lib/api";

export default function Connect({ onSignedIn, startUrl }: { onSignedIn: (s: Session) => void; startUrl?: string }) {
  const [server, setServer] = useState(startUrl ?? ""), [email, setEmail] = useState(""), [password, setPassword] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const u = normalizeServerUrl(server);
  async function go() {
    setError(null);
    const n = normalizeServerUrl(server); if (!n.ok) return setError(n.reason);
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    try {
      const r = await createApi(null, { baseUrl: n.url }).login(email.trim(), password, Platform.OS === "android" ? "Android phone" : "Phone");
      onSignedIn({ baseUrl: n.url, token: r.token, household: r.household });
    } catch (e) { setError(e instanceof ApiError ? e.message : "Something went wrong."); } finally { setBusy(false); }
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 48 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}><View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.sun, alignItems: "center", justifyContent: "center", marginRight: 10 }}><Text style={{ fontSize: 22 }}>🔥</Text></View><Text style={{ fontSize: 30, fontWeight: "800", color: c.ink }}>Hearth</Text></View>
        <H1>Welcome back</H1><Muted>Connect to your own Hearth server. This app shows your household&rsquo;s money, and works offline for quick entries.</Muted>
        <View style={{ height: 16 }} />
        <Card>
          <Field label="Server address" value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="hearth.example.com" hint="The address you use for Hearth in your browser." />
          {u.ok && u.insecure ? <Banner tone="warn">This address is not encrypted. Only use it on your own home network, because your password would travel in the open.</Banner> : null}
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" autoComplete="email" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="password" />
          {error ? <Banner tone="error">{error}</Banner> : null}
          <Button title="Sign in" onPress={go} busy={busy} />
        </Card>
        <Muted>Hearth never asks for your bank passwords. You make an account on the website first; this app signs in to it.</Muted>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
