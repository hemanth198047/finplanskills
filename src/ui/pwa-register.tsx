"use client";
import { useEffect } from "react";

/** Registers the service worker that lets Quick add open without a connection. Production only. */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => { /* unsupported or blocked: the app still works online */ });
  }, []);
  return null;
}
