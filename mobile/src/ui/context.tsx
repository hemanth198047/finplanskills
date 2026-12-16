import React, { createContext, useContext } from "react";
import type { Api, Session } from "../lib/api";
import type { QueueState } from "../lib/queue";
export interface AppCtx { session: Session; api: Api; locale: string; currency: string; household: string; queue: QueueState; setQueue: (q: QueueState) => void; syncNow: () => Promise<string | null>; signOut: () => Promise<void> }
const Ctx = createContext<AppCtx | null>(null);
export const AppProvider = ({ value, children }: { value: AppCtx; children: React.ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
export function useApp(): AppCtx { const v = useContext(Ctx); if (!v) throw new Error("No app context"); return v; }
