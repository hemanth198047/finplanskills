"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LANG_COOKIE, parseLang } from "@/i18n";
import { s } from "@/server/forms";

/** Stored in a cookie on this device only. It holds nothing but the language code. */
export async function setLangAction(fd: FormData) {
  const lang = parseLang(s(fd, "lang"));
  (await cookies()).set(LANG_COOKIE, lang, { sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/settings?notice=lang_saved");
}
