"use client";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";
import { Notice } from "./bits";
import type { FormState } from "@/server/forms";

export function Submit({ children, className = "btn btn-primary", pendingText = "Saving…" }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending} aria-disabled={pending}>{pending ? pendingText : children}</button>;
}

export function Messages({ state }: { state: FormState }) {
  return (
    <>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {state.warning && <Notice tone="warn">{state.warning}</Notice>}
      {state.ok && <Notice tone="success">{state.ok}</Notice>}
    </>
  );
}
