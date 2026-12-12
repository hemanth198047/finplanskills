"use client";
import { useActionState } from "react";
import { updateTxAction } from "@/app/actions/transactions";
import { Messages, Submit } from "@/ui/forms";
import { Field } from "@/ui/bits";
import { currencyExponent } from "@/domain/money";

export function EditTxForm({ tx, categories, members }: {
  tx: { id: string; kind: string; amountMinor: number; currency: string; date: string; description: string; category: string; scope: string; notes: string; payer: string; isTransfer: boolean };
  categories: { id: string; name: string; emoji: string; tier: string }[]; members: { id: string; name: string }[];
}) {
  const [state, action] = useActionState(updateTxAction, {});
  const amount = (tx.amountMinor / 10 ** currencyExponent(tx.currency)).toFixed(currencyExponent(tx.currency));
  const cats = categories.filter((c) => (tx.kind === "income" ? c.tier === "income" : c.tier !== "income"));
  return (
    <form action={action} className="card space-y-4" noValidate>
      <Messages state={state} />
      <input type="hidden" name="id" value={tx.id} />
      {!tx.isTransfer && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`Amount (${tx.currency})`} htmlFor="amount"><input id="amount" name="amount" inputMode="decimal" defaultValue={amount} className="input" /></Field>
          <Field label="Date" htmlFor="date"><input id="date" name="date" type="date" defaultValue={tx.date} className="input" /></Field>
        </div>
      )}
      <Field label="Description" htmlFor="description"><input id="description" name="description" maxLength={120} defaultValue={tx.description} className="input" /></Field>
      {!tx.isTransfer && (tx.kind === "expense" || tx.kind === "income" || tx.kind === "refund") && (
        <Field label="Category" htmlFor="category"><select id="category" name="category" defaultValue={tx.category} className="input"><option value="">No category yet</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}</select></Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Paid or received by" htmlFor="payer"><select id="payer" name="payer" defaultValue={tx.payer} className="input"><option value="">Nobody in particular</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
        <Field label="Shared with the household?" htmlFor="scope"><select id="scope" name="scope" defaultValue={tx.scope} className="input"><option value="personal">Personal</option><option value="shared">Shared</option></select></Field>
      </div>
      <Field label="Note" htmlFor="notes"><textarea id="notes" name="notes" maxLength={500} defaultValue={tx.notes} className="input" /></Field>
      <Submit pendingText="Saving…">Save changes</Submit>
    </form>
  );
}
