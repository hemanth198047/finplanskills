import type { Metadata } from "next";
import { LoginForm } from "./form";
import { first, type SP } from "@/server/period";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  return <LoginForm invite={first(sp.invite) ?? ""} />;
}
