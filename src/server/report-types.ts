import type { Period } from "@/domain/dates";
import type { Ctx } from "./context.ts";

export type Cell = string | number | null;
export interface Col { key: string; label: string; kind: "text" | "money" | "percent" | "count" | "date" }
export interface Table { title: string; columns: Col[]; rows: Record<string, Cell>[]; note?: string }
export interface Figure { label: string; kind: "money" | "percent" | "count" | "text"; value: number | string | null }
export type Group = "Overview" | "Spending" | "Money in" | "Accounts and wealth" | "Plans and commitments" | "Tidy-up";
export interface ReportResult { id: string; title: string; about: string; currency: string; periodLabel: string | null; figures: Figure[]; tables: Table[]; notes: string[] }
export interface ReportParams { period: Period; today: string; accountId?: string; categoryId?: string }
export interface ReportDef { id: string; title: string; blurb: string; group: Group; usesPeriod: boolean; filters?: ("account" | "category")[]; run(ctx: Ctx, p: ReportParams): ReportResult }
