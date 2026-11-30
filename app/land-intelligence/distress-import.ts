import { strFromU8, unzipSync } from "fflate";
import type { ImportRow } from "./distress-adapters";
import { DISTRESS_LIMIT } from "./distress";

export const MAX_DISTRESS_FILE = 2 * 1024 * 1024;
export function parseDistressCSV(text: string): ImportRow[] {
  if (text.length > MAX_DISTRESS_FILE) throw new Error("CSV exceeds the 2 MB review limit.");
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false, closed = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') { quoted = false; closed = true; } else cell += c; }
    else if (c === '"' && !cell && !closed) quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; closed = false; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); if (row.some((v) => v.trim())) rows.push(row); row = []; cell = ""; closed = false;
      if (rows.length > DISTRESS_LIMIT + 1) throw new Error("Review at most 1,000 rows per import.");
    } else { if (closed && c.trim()) throw new Error("Unexpected text after a quoted CSV cell."); cell += c; }
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted cell.");
  row.push(cell); if (row.some((v) => v.trim())) rows.push(row);
  return tabularRows(rows);
}
function tabularRows(rows: string[][]): ImportRow[] {
  if (!rows.length) throw new Error("No header row found.");
  if (rows.length > DISTRESS_LIMIT + 1 || rows[0].length > 50) throw new Error("Import supports 1,000 rows and 50 columns at a time.");
  const headers = rows[0].map((h) => h.trim());
  const normalized = headers.map((h) => h.replace(/[^a-z0-9]/gi, "").toLowerCase());
  if (headers.some((h) => !h || h.length > 100) || new Set(normalized).size !== headers.length) throw new Error("Headers must be nonempty and unique.");
  return rows.slice(1).map((r, i) => {
    if (r.length > headers.length) throw new Error(`Row ${i + 2} has more cells than headers.`);
    return Object.fromEntries(headers.map((h, col) => [h, r[col] ?? ""]));
  });
}
export function rowsToCSV(rows: ImportRow[]): string {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const quote = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [keys.map(quote).join(","), ...rows.map((r) => keys.map((k) => quote(r[k])).join(","))].join("\n");
}
const decode = (s: string) => s.replace(/&#x([\da-f]+);|&#(\d+);|&(amp|lt|gt|quot|apos);/gi, (_, hex, num, entity) => {
  if (hex || num) { const n = parseInt(hex || num, hex ? 16 : 10); return n <= 0x10ffff ? String.fromCodePoint(n) : ""; }
  return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[entity.toLowerCase()];
});
const texts = (xml: string) => Array.from(xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g), (m) => decode(m[1])).join("");
const attr = (xml: string, key: string) => new RegExp(`(?:^|\\s)${key}=["']([^"']*)["']`).exec(xml)?.[1] ?? "";
export function parseDistressXLSX(bytes: Uint8Array, sheet = 0): { sheets: string[]; rows: ImportRow[] } {
  if (bytes.length > MAX_DISTRESS_FILE) throw new Error("Workbook exceeds the 2 MB review limit.");
  let expanded = 0, entries = 0;
  const files = unzipSync(bytes, { filter: (entry) => {
    expanded += entry.originalSize; entries++;
    if (expanded > 12 * 1024 * 1024 || entries > 300) throw new Error("Workbook expanded size exceeds the review limit.");
    return /^xl\/(worksheets\/sheet\d+\.xml|sharedStrings\.xml|styles\.xml|workbook\.xml|_rels\/workbook\.xml\.rels)$/.test(entry.name);
  } });
  const xml = (name: string) => files[name] ? strFromU8(files[name]) : "";
  const workbook = xml("xl/workbook.xml"), relations = xml("xl/_rels/workbook.xml.rels");
  const sheetTags = Array.from(workbook.matchAll(/<sheet\s([^>]+)\/?\s*>/g), (m) => m[1]);
  if (!sheetTags.length || sheetTags.length > 20 || !Number.isInteger(sheet) || sheet < 0 || sheet >= sheetTags.length) throw new Error("Choose a valid worksheet (up to 20 sheets).");
  const id = attr(sheetTags[sheet], "r:id");
  const relationship = Array.from(relations.matchAll(/<Relationship\s([^>]+)\/?\s*>/g), (m) => m[1]).find((r) => attr(r, "Id") === id);
  const target = relationship ? attr(relationship, "Target").replace(/^\/?xl\//, "").replace(/^\//, "") : "";
  if (!/^worksheets\/sheet\d+\.xml$/.test(target)) throw new Error("Unsupported or external worksheet reference.");
  const shared = Array.from(xml("xl/sharedStrings.xml").matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g), (m) => texts(m[1]));
  const styles = xml("xl/styles.xml");
  const formats = new Map(Array.from(styles.matchAll(/<numFmt\s([^>]+)\/?\s*>/g), (m) => [Number(attr(m[1], "numFmtId")), attr(m[1], "formatCode")]));
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? "";
  const dateStyles = Array.from(xfs.matchAll(/<xf\s([^>]+)>/g), (m) => {
    const n = Number(attr(m[1], "numFmtId"));
    return n >= 14 && n <= 22 || n >= 45 && n <= 47 || /[yd]/i.test((formats.get(n) ?? "").replace(/"[^"]*"|\[[^\]]*\]/g, ""));
  });
  const epoch = /date1904=["'](?:1|true)["']/.test(workbook) ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const rows: string[][] = [];
  for (const r of Array.from(xml(`xl/${target}`).matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g))) {
    const cells: string[] = [];
    for (const c of Array.from(r[1].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g))) {
      const ref = /^([A-Z]+)\d+$/.exec(attr(c[1], "r")); if (!ref) throw new Error("Cell reference missing.");
      const col = ref[1].split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      if (col > 49) throw new Error("At most 50 columns are supported.");
      if (/<f[\s>]/.test(c[2] ?? "")) throw new Error("Formula cells are not imported. Export reviewed values instead.");
      const value = decode(/<v[^>]*>([\s\S]*?)<\/v>/.exec(c[2] ?? "")?.[1] ?? "");
      const kind = attr(c[1], "t");
      cells[col] = kind === "s" ? shared[Number(value)] ?? "" : kind === "inlineStr" ? texts(c[2] ?? "") : dateStyles[Number(attr(c[1], "s"))] && value ? new Date(epoch + Number(value) * 86400000).toISOString().slice(0, 10) : value;
    }
    if (cells.some((c) => c?.trim())) rows.push(Array.from({ length: cells.length }, (_, i) => cells[i] ?? ""));
    if (rows.length > DISTRESS_LIMIT + 1) throw new Error("Review at most 1,000 rows per sheet.");
  }
  return { sheets: sheetTags.map((t) => decode(attr(t, "name"))), rows: tabularRows(rows) };
}
