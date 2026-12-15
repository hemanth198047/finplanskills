"use client";
import { useActionState, useState } from "react";
import { createBillAction, updateBillAction } from "@/app/actions/bills";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";
import { BILL_KIND_LABEL } from "@/server/bill-labels";
import { FREQUENCY_LABEL } from "@/domain/recurrence";

export interface BillFormProps {
  id?: string; accounts: { id: string; name: string; currency: string }[]; categories: { id: string; name: string; emoji: string; tier: string }[];
  defaults: Record<string, string>; today: string; currency: string;
}

export function BillForm({ id, accounts, categories, defaults, today, currency }: BillFormProps) {
  const [state, action] = useActionState(id ? updateBillAction : createBillAction, {});
  const v = { ...defaults, ...(state.values ?? {}) };
  const [dir, setDir] = useState<"out" | "in">(v.direction === "in" ? "in" : "out");
  return (
    <form action={action} className="space-y-5" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      <Messages state={state} />
      <fieldset className="card">
        <legend className="mb-2 text-xl font-bold">Which way does the money go?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="choice"><input type="radio" name="direction" value="out" checked={dir === "out"} onChange={() => setDir("out")} /><span className="choice-body block"><span className="block font-extrabold">Money going out</span><span className="block text-sm text-ink-soft">A bill, EMI, rent or subscription you pay.</span></span></label>
          <label className="choice"><input type="radio" name="direction" value="in" checked={dir === "in"} onChange={() => setDir("in")} /><span className="choice-body block"><span className="block font-extrabold">Money coming in</span><span className="block text-sm text-ink-soft">Salary or other regular income. It makes the forecast more realistic.</span></span></label>
        </div>
      </fieldset>
      <div className="card space-y-4">
        <Field label="What is it called?" htmlFor="name"><input id="name" name="name" className="input" defaultValue={v.name} placeholder={dir === "in" ? "Salary, Rent received…" : "Electricity, Home loan EMI, Streaming…"} maxLength={80} required /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {dir === "out" ? <Field label="Kind" htmlFor="kind"><select id="kind" name="kind" className="input" defaultValue={v.kind || "bill"}>{Object.entries(BILL_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field> : <input type="hidden" name="kind" value="other" />}
          <Field label={`Amount (${currency})`} htmlFor="amount"><input id="amount" name="amount" inputMode="decimal" autoComplete="off" className="input" defaultValue={v.amount} placeholder="0.00" required /></Field>
        </div>
        <label className="flex items-start gap-3"><input type="checkbox" name="estimate" value="1" defaultChecked={v.estimate === "1"} className="mt-1 size-5 accent-[var(--color-violet)]" />
          <span><span className="font-extrabold">The amount changes each time</span><span className="block text-ink-soft">{dir === "in" ? "Like freelance income. We will treat it as an estimate and say so." : "Like electricity. We will treat it as an estimate and say so."}</span></span></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="How often?" htmlFor="frequency"><select id="frequency" name="frequency" className="input" defaultValue={v.frequency || "monthly"}>{Object.entries(FREQUENCY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="First due date" htmlFor="startDate" hint="Later dates follow the same day of the month. A bill due on the 31st falls on the last day of shorter months."><input id="startDate" name="startDate" type="date" className="input" defaultValue={v.startDate || today} required /></Field>
          <Field label="Last due date (optional)" htmlFor="endDate" hint="For an EMI, the date of the final payment."><input id="endDate" name="endDate" type="date" className="input" defaultValue={v.endDate} /></Field>
          <Field label="Remind me" htmlFor="remindDays" hint="It is marked “due soon” this many days before."><select id="remindDays" name="remindDays" className="input" defaultValue={v.remindDays || "3"}>{[0, 1, 2, 3, 5, 7, 14].map((d) => <option key={d} value={d}>{d === 0 ? "On the day" : `${d} day${d === 1 ? "" : "s"} before`}</option>)}</select></Field>
        </div>
      </div>
      <div className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={dir === "in" ? "Usually received into (optional)" : "Usually paid from (optional)"} htmlFor="account" hint="Helps us suggest the matching transaction."><select id="account" name="account" className="input" defaultValue={v.account}><option value="">Not sure</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></Field>
          <Field label="Category (optional)" htmlFor="category"><select id="category" name="category" className="input" defaultValue={v.category}><option value="">None yet</option>{categories.filter((c) => (dir === "in" ? c.tier === "income" : c.tier !== "income")).map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select></Field>
        </div>
        <fieldset>
          <legend className="mb-1 font-extrabold">Who can see this bill?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="choice"><input type="radio" name="visibility" value="household" defaultChecked={(v.visibility || "household") === "household"} /><span className="choice-body block"><span className="block font-extrabold">Everyone in the household</span><span className="block text-sm text-ink-soft">Adults can also mark it paid.</span></span></label>
            <label className="choice"><input type="radio" name="visibility" value="private" defaultChecked={v.visibility === "private"} /><span className="choice-body block"><span className="block font-extrabold">Only me</span><span className="block text-sm text-ink-soft">Nobody else sees it, not even the owner.</span></span></label>
          </div>
        </fieldset>
        <Field label="Notes (optional)" htmlFor="notes"><textarea id="notes" name="notes" rows={2} className="input" defaultValue={v.notes} /></Field>
      </div>
      <Submit pendingText="Saving…">{id ? "Save changes" : "Add this bill"}</Submit>
    </form>
  );
}
