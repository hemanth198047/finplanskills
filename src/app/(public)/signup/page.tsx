import type { Metadata } from "next";
import { SignupForm } from "./form";
import { first, type SP } from "@/server/period";
import { inviteByToken } from "@/server/households";
export const metadata: Metadata = { title: "Create your account" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const invite = first(sp.invite) ?? "";
  const inv = invite ? inviteByToken(invite) : undefined;
  return <SignupForm invite={invite} householdName={inv?.household_name} />;
}
