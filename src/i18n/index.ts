import { en } from "./en";
import { hi } from "./hi";

export type Key = keyof typeof en;
export type Lang = "en" | "hi";
export const LANGS: { code: Lang; name: string }[] = [{ code: "en", name: "English" }, { code: "hi", name: "हिन्दी (Hindi)" }];
export const LANG_COOKIE = "fp_lang";
const CATALOGS: Record<Lang, Record<Key, string>> = { en, hi };

export const parseLang = (v: string | undefined | null): Lang => (v === "hi" ? "hi" : "en");

/** Looks a string up in the chosen language, falling back to English, and fills {name}-style placeholders. */
export function t(lang: Lang, key: Key, vars: Record<string, string | number> = {}): string {
  const text = CATALOGS[lang]?.[key] || en[key];
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}
