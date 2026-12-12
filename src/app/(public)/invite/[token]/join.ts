"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/context";
import { acceptInvite } from "@/server/households";

export async function joinAction(fd: FormData) {
  const user = await requireUser();
  try { acceptInvite(user.id, user.display_name, String(fd.get("token") ?? "")); } catch { redirect("/dashboard?notice=failed"); }
  redirect("/dashboard");
}
