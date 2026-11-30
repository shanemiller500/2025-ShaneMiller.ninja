// Bounded, allowlisted official public-data queries. No user-supplied upstream URLs or arbitrary SQL.
const cache = new Map<string, { expires: number; value: unknown }>();
const flights = new Map<string, Promise<unknown>>();
const cooldowns = new Map<string, number>();
let active = 0;
const queue: (() => void)[] = [];
export class SafetyProviderError extends Error {
  constructor(message: string, public status = 503) { super(message); }
}
export async function federalQuery(url: string, params: URLSearchParams, ttl = 3600000, method: "GET" | "POST" = "GET"): Promise<Record<string, any>> {
  const key = `${url}?${params}`;
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.value as Record<string, any>;
  const flight = flights.get(key);
  if (flight) return flight as Promise<Record<string, any>>;
  const promise = (async () => {
    if (active >= 4) await new Promise<void>((resolve) => queue.push(resolve)); else active++;
    try {
    const host = new URL(url).host;
    if ((cooldowns.get(host) || 0) > Date.now()) throw new SafetyProviderError("The public data provider requested a pause. Please retry later.", 429);
    const response = await fetch(method === "GET" ? `${url}?${params}` : url, { method, ...(method === "POST" ? { headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: params } : {}), signal: AbortSignal.timeout(12000), cache: "no-store", redirect: "error" });
    if (response.status === 429 || response.status === 503) {
      const retry = response.headers?.get("Retry-After");
      const until = retry && /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : retry ? Date.parse(retry) : Date.now() + 60000;
      cooldowns.set(host, Number.isFinite(until) ? until : Date.now() + 60000);
    }
    if (!response.ok) throw new SafetyProviderError(`Public data provider returned HTTP ${response.status}.`, response.status === 429 ? 429 : 503);
    const raw = await response.text();
    if (raw.length > 2_000_000) throw new SafetyProviderError("Public data response exceeded the bounded query budget.");
    const json = JSON.parse(raw);
    if (!json || json.error) throw new SafetyProviderError("The public data provider could not answer this query.");
    if (cache.size >= 128) cache.delete(cache.keys().next().value!);
    cache.set(key, { expires: Date.now() + ttl, value: json });
    return json;
    } finally { const next = queue.shift(); if (next) next(); else active--; }
  })();
  flights.set(key, promise);
  try { return await promise; } finally { flights.delete(key); }
}
