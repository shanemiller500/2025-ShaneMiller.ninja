// Federal land disposal notices in Colorado: Bureau of Land Management "Notice of Realty Action" documents (direct,
// modified-competitive and competitive sales, conveyances and exchanges) from the Federal Register's documented public
// API (public domain, no key). Titles name the county, so notices are matched to a parcel by county name; the legal
// descriptions are not mapped (the Federal Register serves full text to browsers only, behind a CAPTCHA for scripts).

export type LandNotice = { title: string; date: string; url: string; abstract: string; documentNumber: string; counties: string[]; kind: "sale" | "conveyance" | "exchange" | "lease" | "other" };

const API = "https://www.federalregister.gov/api/v1/documents.json";
export const COLORADO_COUNTIES = ["Adams", "Alamosa", "Arapahoe", "Archuleta", "Baca", "Bent", "Boulder", "Broomfield", "Chaffee", "Cheyenne", "Clear Creek", "Conejos", "Costilla", "Crowley", "Custer", "Delta", "Denver", "Dolores", "Douglas", "Eagle", "El Paso", "Elbert", "Fremont", "Garfield", "Gilpin", "Grand", "Gunnison", "Hinsdale", "Huerfano", "Jackson", "Jefferson", "Kiowa", "Kit Carson", "La Plata", "Lake", "Larimer", "Las Animas", "Lincoln", "Logan", "Mesa", "Mineral", "Moffat", "Montezuma", "Montrose", "Morgan", "Otero", "Ouray", "Park", "Phillips", "Pitkin", "Prowers", "Pueblo", "Rio Blanco", "Rio Grande", "Routt", "Saguache", "San Juan", "San Miguel", "Sedgwick", "Summit", "Teller", "Washington", "Weld", "Yuma"];

/** Colorado counties named in a notice title ("… in Rio Blanco and Garfield Counties, CO"); empty when it is not a Colorado notice. */
export function noticeCounties(title: string) {
  if (!/\b(CO|Colorado)\b/.test(title)) return [];
  return COLORADO_COUNTIES.filter((county) => new RegExp(`\\b${county}\\b`).test(title));
}

export function noticeKind(title: string): LandNotice["kind"] {
  if (/\bsale\b/i.test(title)) return "sale";
  if (/convey/i.test(title)) return "conveyance";
  if (/exchange/i.test(title)) return "exchange";
  if (/lease/i.test(title)) return "lease";
  return "other";
}

export function parseNotices(results: Record<string, unknown>[]): LandNotice[] {
  return results.flatMap((row) => {
    const title = String(row.title ?? ""), counties = noticeCounties(title);
    if (!counties.length || !/realty action/i.test(title)) return [];
    return [{ title, date: String(row.publication_date ?? ""), url: String(row.html_url ?? ""), abstract: String(row.abstract ?? "").slice(0, 400), documentNumber: String(row.document_number ?? ""), counties, kind: noticeKind(title) }];
  });
}

let cache: { expires: number; notices: LandNotice[] } | null = null;

/** BLM Colorado realty notices since 2015, newest first, cached for a day per server instance. */
export async function coloradoLandNotices(): Promise<LandNotice[]> {
  if (cache && cache.expires > Date.now()) return cache.notices;
  const notices: LandNotice[] = [];
  for (let page = 1; page <= 5; page++) {
    const params = new URLSearchParams({ per_page: "100", page: String(page), order: "newest", "conditions[agencies][]": "land-management-bureau", "conditions[term]": "\"realty action\" Colorado", "conditions[publication_date][gte]": "2015-01-01" });
    for (const field of ["title", "publication_date", "html_url", "abstract", "document_number"]) params.append("fields[]", field);
    const response = await fetch(`${API}?${params}`, { signal: AbortSignal.timeout(12000), cache: "no-store" });
    if (!response.ok) throw new Error(`Federal Register HTTP ${response.status}`);
    const json = await response.json();
    notices.push(...parseNotices(Array.isArray(json.results) ? json.results : []));
    if (!json.next_page_url) break;
  }
  cache = { expires: Date.now() + 86_400_000, notices };
  return notices;
}

export const noticesFor = (notices: LandNotice[], county: string) => notices.filter((notice) => notice.counties.some((name) => name.toLowerCase() === county.trim().toLowerCase().replace(/\s+county$/, "")));
