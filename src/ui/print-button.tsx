"use client";
export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="btn btn-secondary btn-small print:hidden">Print or save as PDF</button>;
}
