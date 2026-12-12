"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import * as auth from "@/server/auth";
import { SESSION_COOKIE, currentUser, contextForUser, requireUser } from "@/server/context";
import { acceptInvite, createHousehold, type HouseholdInput } from "@/server/households";
import { createDemoHousehold } from "@/server/demo";
import { audit } from "@/server/audit";
import { s, keep, friendly, type FormState } from "@/server/forms";
import type { SharingStyle } from "@/domain/types";
import { CURRENCIES, CURRENCY_LOCALE } from "@/domain/currencies";

async function startSession(userId: string) {
  const { token, expires } = auth.createSession(userId);
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires });
}

const signupSchema = z.object({
  name: z.string().min(1, "Tell us what to call you.").max(80),
  email: z.string().email("That email address does not look right."),
  password: z.string(),
});

export async function signupAction(_: FormState, fd: FormData): Promise<FormState> {
  const values = keep(fd, ["name", "email"]);
  const invite = s(fd, "invite");
  const parsed = signupSchema.safeParse({ name: s(fd, "name"), email: s(fd, "email"), password: String(fd.get("password") ?? "") });
  if (!parsed.success) return { error: parsed.error.issues[0].message, values };
  const problem = auth.passwordProblem(parsed.data.password);
  if (problem) return { error: problem, values };
  if (auth.findUserByEmail(parsed.data.email)) return { error: "There is already an account with that email. Try signing in instead.", values };
  let userId: string;
  try {
    userId = auth.createUser(parsed.data.email, parsed.data.name, parsed.data.password);
    if (invite) acceptInvite(userId, parsed.data.name, invite);
  } catch (e) { return { error: friendly(e), values }; }
  audit({ userId, action: "user.signed_up" });
  await startSession(userId);
  redirect(invite ? "/dashboard" : "/onboarding");
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = s(fd, "email"), password = String(fd.get("password") ?? ""), invite = s(fd, "invite");
  const values = { email };
  if (!email || !password) return { error: "Enter your email and password.", values };
  if (auth.tooManyAttempts(email)) return { error: "Too many tries. Please wait about 15 minutes, then try again.", values };
  const uid = auth.checkLogin(email, password);
  if (!uid) { auth.recordFailedAttempt(email); return { error: "That email and password do not match. Check them and try again.", values }; }
  auth.clearAttempts(email);
  if (invite) { try { acceptInvite(uid, auth.findUserByEmail(email)!.display_name, invite); } catch (e) { return { error: friendly(e), values }; } }
  await startSession(uid);
  audit({ userId: uid, action: "user.signed_in" });
  redirect("/dashboard");
}

export async function logoutAction() {
  const jar = await cookies();
  const t = jar.get(SESSION_COOKIE)?.value;
  if (t) auth.destroySession(t);
  jar.delete(SESSION_COOKIE);
  redirect("/");
}

const STYLES: SharingStyle[] = ["shared", "partly_shared", "mostly_separate", "shared_goals_private_accounts"];

export async function onboardingAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (contextForUser(user)) redirect("/dashboard");
  const values = keep(fd, ["name", "currency", "timeZone", "style"]);
  const name = s(fd, "name"), currency = s(fd, "currency"), tz = s(fd, "timeZone"), style = s(fd, "style") as SharingStyle;
  if (!name) return { error: "Give your household a name, like “The Rao family”.", values };
  if (!CURRENCIES.includes(currency)) return { error: "Choose a currency from the list.", values };
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { return { error: "Choose a time zone from the list.", values }; }
  if (!STYLES.includes(style)) return { error: "Choose how your household handles money. You can change it later.", values };
  const input: HouseholdInput = { name, currency, locale: CURRENCY_LOCALE[currency], timeZone: tz, sharingStyle: style };
  createHousehold(user.id, user.display_name, input);
  redirect("/accounts/new?first=1");
}

export async function demoAction() {
  const user = await requireUser();
  if (!contextForUser(user)) createDemoHousehold(user.id, user.display_name);
  redirect("/dashboard");
}

export async function whoAmI() { return currentUser(); }
