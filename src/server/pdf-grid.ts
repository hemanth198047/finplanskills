import { layoutToGrid, type TextItem } from "@/domain/pdf-layout";
import type { Grid } from "@/domain/importer";

export class PdfReadError extends Error {}
const MAX_PAGES = 80;

/** Reads the text of a PDF statement in memory. The file is never written anywhere. No passwords are requested: a locked file is refused. */
export async function pdfToGrid(bytes: Uint8Array): Promise<{ grid: Grid; headerFound: boolean; pages: number }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), disableFontFace: true, useSystemFonts: false, verbosity: 0, stopAtErrors: false }).promise;
  } catch (e) {
    if (e && typeof e === "object" && (e as { name?: string }).name === "PasswordException") throw new PdfReadError("This PDF is locked with a password. Hearth never asks for it. Open the file in your PDF viewer, save an unlocked copy, and upload that, or download Excel or CSV instead.");
    throw new PdfReadError("We could not open that PDF. It may be damaged. Try downloading it again, or choose Excel or CSV.");
  }
  try {
    if (doc.numPages > MAX_PAGES) throw new PdfReadError(`That PDF has ${doc.numPages} pages. Download a shorter date range (up to ${MAX_PAGES} pages) and try again.`);
    const pages: TextItem[][] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p), tc = await page.getTextContent();
      const items: TextItem[] = [];
      for (const it of tc.items as { str?: string; transform?: number[]; width?: number; height?: number }[]) {
        if (typeof it.str !== "string" || !it.transform) continue;
        items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width ?? 0, h: it.height || Math.abs(it.transform[3]) || 9 });
      }
      pages.push(items);
    }
    if (pages.every((p) => p.every((i) => !i.str.trim()))) throw new PdfReadError("This PDF has no readable text. It is probably a scan or a photo, and Hearth does not do text recognition on images. Download the statement as Excel or CSV from net banking instead.");
    const { grid, headerFound } = layoutToGrid(pages);
    return { grid, headerFound, pages: doc.numPages };
  } finally { await doc.destroy().catch(() => {}); }
}
