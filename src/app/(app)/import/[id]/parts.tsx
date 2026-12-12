"use client";
import type { Grid, ImportSettings } from "@/domain/importer";
import { remapAction } from "@/app/actions/imports";
import { Field } from "@/ui/bits";
import { useState } from "react";

export function BulkSelect() {
  const set = (v: boolean) => (e: React.MouseEvent<HTMLButtonElement>) => {
    const form = e.currentTarget.closest("form");
    form?.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name^="inc_"]').forEach((c) => (c.checked = v));
  };
  return (
    <div className="flex gap-2"><button type="button" onClick={set(true)} className="btn btn-secondary btn-small">Tick all</button><button type="button" onClick={set(false)} className="btn btn-secondary btn-small">Untick all</button></div>
  );
}

export function MappingForm({ id, grid, settings }: { id: string; grid: Grid; settings: ImportSettings }) {
  const [style, setStyle] = useState<"split" | "single">(settings.amountCol >= 0 && settings.debitCol < 0 ? "single" : "split");
  const [headerRow, setHeaderRow] = useState(settings.headerRow + 1);
  const header = grid[Math.max(headerRow - 1, 0)] ?? [];
  const width = Math.max(...grid.slice(0, 40).map((r) => r.length), 1);
  const opts = (optional: boolean) => (
    <>
      {optional && <option value="-1">Not in this file</option>}
      {!optional && <option value="-1">Choose…</option>}
      {Array.from({ length: width }, (_, i) => <option key={i} value={i}>{`Column ${i + 1}${header[i] ? `: ${header[i].slice(0, 28)}` : ""}`}</option>)}
    </>
  );
  const Sel = ({ name, label, value, optional = true, hint }: { name: string; label: string; value: number; optional?: boolean; hint?: string }) => (
    <Field label={label} htmlFor={name} hint={hint}><select id={name} name={name} defaultValue={String(value)} key={`${name}-${headerRow}`} className="input">{opts(optional)}</select></Field>
  );
  return (
    <form action={remapAction} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <div>
        <p className="mb-1 font-extrabold">First lines of your file</p>
        <div className="overflow-x-auto rounded-2xl border-2 border-line">
          <table className="data text-sm"><tbody>
            {grid.slice(0, 8).map((r, i) => (
              <tr key={i} className={i === headerRow - 1 ? "bg-violet-wash font-bold" : ""}><th scope="row" className="w-8 text-ink-soft">{i + 1}</th>{r.slice(0, 8).map((c, j) => <td key={j} className="max-w-40 truncate">{c || "·"}</td>)}</tr>
            ))}
          </tbody></table>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Which line has the column names?" htmlFor="headerRow" hint="Count from the top, as numbered above. Use 0 if there is no header line.">
          <input id="headerRow" name="headerRow" type="number" min={0} max={60} value={headerRow} onChange={(e) => setHeaderRow(Number(e.target.value))} className="input" />
        </Field>
        <Sel name="dateCol" label="Date" value={settings.dateCol} optional={false} />
        <Sel name="descCol" label="Description" value={settings.descCol} hint="Narration, particulars or remarks." />
        <Sel name="balanceCol" label="Running balance (optional)" value={settings.balanceCol} hint="Lets us double-check the numbers." />
      </div>
      <fieldset>
        <legend className="mb-1 font-extrabold">How does the file show money in and out?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="choice"><input type="radio" name="style" value="split" checked={style === "split"} onChange={() => setStyle("split")} /><span className="choice-body block"><span className="block font-extrabold">Two columns</span><span className="block text-sm text-ink-soft">Separate debit (out) and credit (in) columns.</span></span></label>
          <label className="choice"><input type="radio" name="style" value="single" checked={style === "single"} onChange={() => setStyle("single")} /><span className="choice-body block"><span className="block font-extrabold">One amount column</span><span className="block text-sm text-ink-soft">Signs, Dr/Cr markers, or a type column tell them apart.</span></span></label>
        </div>
      </fieldset>
      {style === "split" ? (
        <div className="grid gap-4 sm:grid-cols-2"><Sel name="debitCol" label="Money out (debit / withdrawal)" value={settings.debitCol} /><Sel name="creditCol" label="Money in (credit / deposit)" value={settings.creditCol} /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Sel name="amountCol" label="Amount" value={settings.amountCol} />
          <Sel name="typeCol" label="Type column (Dr/Cr), if any" value={settings.typeCol} />
          <Field label="A plain amount with no sign or Dr/Cr means" htmlFor="positiveMeans" hint="Credit card statements usually show purchases as plain numbers, which means money out.">
            <select id="positiveMeans" name="positiveMeans" defaultValue={settings.positiveMeans} className="input"><option value="in">Money in</option><option value="out">Money out</option></select>
          </Field>
        </div>
      )}
      {style === "split" && <input type="hidden" name="positiveMeans" value={settings.positiveMeans} />}
      <Field label="Date style" htmlFor="dateFormat" hint="For dates like 03/04/2026, is the day or the month first?">
        <select id="dateFormat" name="dateFormat" defaultValue={settings.dateFormat} className="input sm:max-w-xs"><option value="dmy">Day first (03/04 is 3 April)</option><option value="mdy">Month first (03/04 is 4 March)</option><option value="ymd">Year first</option></select>
      </Field>
      <button className="btn btn-secondary">Read again with these columns</button>
    </form>
  );
}
