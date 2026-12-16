"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/context";
import { revokeDevice } from "@/server/mobile";
import { s } from "@/server/forms";

export async function revokeDeviceAction(fd: FormData) { const u = await requireUser(); revokeDevice(u.id, s(fd, "id")); redirect("/devices?notice=device_revoked"); }
