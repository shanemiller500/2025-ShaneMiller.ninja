import { NextRequest, NextResponse } from "next/server";
import { distressSources, canImportDistress } from "@/app/land-intelligence/distress-sources";
import { normalizeDistressRows } from "@/app/land-intelligence/distress-adapters";
import { MAX_DISTRESS_FILE, parseDistressCSV, parseDistressXLSX, rowsToCSV } from "@/app/land-intelligence/distress-import";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  // Preview only; never writes files or activates a source. No cross-origin uploads.
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ error: "Same-origin import required." }, { status: 403 });
  const type = request.headers.get("content-type") ?? "";
  if (Number(request.headers.get("content-length")) > MAX_DISTRESS_FILE + 65536) return NextResponse.json({ error: "Import is limited to 2 MB." }, { status: 413 });
  try {
    // Bound the actual stream too; chunked requests cannot bypass Content-Length checks.
    const reader = request.body?.getReader(); if (!reader) throw new Error("No import body.");
    const chunks: Uint8Array[] = []; let size = 0;
    while (true) { const { value, done } = await reader.read(); if (done) break; size += value.length; if (size > MAX_DISTRESS_FILE + 65536) { await reader.cancel(); throw new Error("Import is limited to 2 MB."); } chunks.push(value); }
    const data = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
    const form = await new Response(data, { headers: { "Content-Type": type } }).formData();
    const source = distressSources().find((s) => s.id === form.get("sourceId")); if (!source) throw new Error("Choose a registered county source.");
    const file = form.get("file"); if (!(file instanceof File) || !file.size || file.size > MAX_DISTRESS_FILE) throw new Error("Choose a nonempty CSV, XLSX or PDF up to 2 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (/\.pdf$/i.test(file.name)) {
      if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("Invalid PDF signature.");
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(bytes);
      try {
        if (pdf.numPages > 25) throw new Error("Review up to 25 PDF pages at a time.");
        const result = await extractText(pdf, { mergePages: false });
        const pages = result.text as string[];
        if (pages.join("").length > 200000) throw new Error("PDF text exceeds the review limit.");
        return NextResponse.json({ format: "pdf", pages, csv: "", records: [], errors: [], canImport: false, reason: "PDF text requires human review into structured rows. Court deadlines and table columns must not be guessed." }, { headers: { "Cache-Control": "no-store" } });
      } finally { await (pdf as typeof pdf & { destroy?: () => Promise<void> }).destroy?.(); }
    }
    const parsed = /\.xlsx$/i.test(file.name) ? parseDistressXLSX(bytes, Number(form.get("sheet") ?? 0)) : /\.csv$/i.test(file.name) ? { rows: parseDistressCSV(new TextDecoder("utf-8", { fatal: true }).decode(bytes)), sheets: [] } : null;
    if (!parsed) throw new Error("Only CSV, XLSX and text-based PDF are supported.");
    const result = normalizeDistressRows(parsed.rows, source, new Date().toISOString());
    const canImport = canImportDistress(source) && result.records.length > 0 && result.errors.length === 0;
    const reason = canImport ? "Reviewed rows can be saved to this browser only." : result.errors.length ? "Correct every row before importing."
      : source.rights !== "approved" ? "Source clearance is unresolved. Preview is not source activation."
      : !source.manual ? "This source's scope does not permit additional manual imports. Preview cannot extend its clearance."
      : !source.storage ? "Storage is not cleared for this source." : !source.enabled ? "This source is disabled." : "No valid observation rows found.";
    return NextResponse.json({ format: "table", ...result, sheets: parsed.sheets, csv: rowsToCSV(parsed.rows), canImport, reason }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Import could not be read." }, { status: 400 }); }
}
