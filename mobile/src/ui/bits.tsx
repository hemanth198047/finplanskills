import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { c, r } from "./theme";

export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => <View style={[s.card, style]}>{children}</View>;
export const H1 = ({ children }: { children: React.ReactNode }) => <Text accessibilityRole="header" style={s.h1}>{children}</Text>;
export const H2 = ({ children }: { children: React.ReactNode }) => <Text accessibilityRole="header" style={s.h2}>{children}</Text>;
export const Muted = ({ children, style }: { children: React.ReactNode; style?: object }) => <Text style={[s.muted, style]}>{children}</Text>;
export function Button({ title, onPress, kind = "primary", disabled, busy }: { title: string; onPress: () => void; kind?: "primary" | "secondary" | "danger"; disabled?: boolean; busy?: boolean }) {
  const bg = kind === "primary" ? c.sun : kind === "danger" ? c.coralWash : c.white, bd = kind === "primary" ? c.sunDeep : kind === "danger" ? c.coral : c.ink;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || busy), busy }} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: bd, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }]}>
    {busy ? <ActivityIndicator color={c.ink} /> : <Text style={[s.btnText, kind === "danger" && { color: c.coralDeep }]}>{title}</Text>}</Pressable>;
}
export function Field({ label, hint, ...p }: { label: string; hint?: string } & TextInputProps) {
  return <View style={{ marginBottom: 14 }}><Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor="#8a8aaa" {...p} style={[s.input, p.style]} />{hint ? <Muted style={{ marginTop: 4 }}>{hint}</Muted> : null}</View>;
}
export function Banner({ tone, children }: { tone: "info" | "warn" | "error" | "success"; children: React.ReactNode }) {
  const m = { info: [c.violetWash, c.violet], warn: [c.sunWash, c.sunDeep], error: [c.coralWash, c.coral], success: [c.lagoonWash, c.lagoon] }[tone];
  return <View accessibilityRole="alert" style={[s.banner, { backgroundColor: m[0], borderColor: m[1] }]}><Text style={{ color: c.ink, fontSize: 15, lineHeight: 21 }}>{children}</Text></View>;
}
export const Row = ({ left, right, sub }: { left: string; right?: string; sub?: string }) => (
  <View style={s.row}><View style={{ flex: 1, paddingRight: 12 }}><Text style={s.rowL}>{left}</Text>{sub ? <Muted>{sub}</Muted> : null}</View>{right ? <Text style={s.rowR}>{right}</Text> : null}</View>
);
const s = StyleSheet.create({
  card: { backgroundColor: c.white, borderColor: c.line, borderWidth: 1.5, borderRadius: r.card, padding: 16, marginBottom: 14 },
  h1: { fontSize: 28, fontWeight: "800", color: c.ink, marginBottom: 4 }, h2: { fontSize: 19, fontWeight: "800", color: c.ink, marginBottom: 8 },
  muted: { fontSize: 14, color: c.soft, lineHeight: 20 },
  btn: { minHeight: 50, borderRadius: r.pill, borderWidth: 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 22, marginBottom: 10 }, btnText: { color: c.ink, fontWeight: "800", fontSize: 16 },
  label: { fontSize: 15, fontWeight: "700", color: c.ink, marginBottom: 6 },
  input: { minHeight: 50, borderRadius: r.input, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.white, paddingHorizontal: 14, fontSize: 17, color: c.ink },
  banner: { borderWidth: 1.5, borderRadius: 16, padding: 12, marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line }, rowL: { fontSize: 16, fontWeight: "700", color: c.ink }, rowR: { fontSize: 16, fontWeight: "800", color: c.ink },
});
