/** Display-only formatting. Parcel/account IDs and years remain strings at call sites. */
export const displayNumber = (value: number | null | undefined, digits = 3) => value == null || !Number.isFinite(value) ? "Not reported" : value.toLocaleString("en-US", { maximumFractionDigits: digits });
export const displayMoney = (value: number | null | undefined) => value == null || !Number.isFinite(value) ? "Not in this feed" : value.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
/** Scroll the reader, never the underlying map/page. Run after the selected content commits. */
export function scrollReaderTo(target: HTMLElement | null) {
  const reader = target?.closest<HTMLElement>(".li-inspection-scroll");
  if (!reader || !target) return;
  const top = reader.scrollTop + target.getBoundingClientRect().top - reader.getBoundingClientRect().top - 8;
  reader.scrollTo({ top: Math.max(0, top), behavior: "auto" });
}
