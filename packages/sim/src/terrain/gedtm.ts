/**
 * Elevation fetch via Open-Meteo Elevation API (free, CORS-enabled, 90m DEM).
 * Up to 100 coordinate pairs per request. We sample an n×n grid over the bounds.
 *
 * Rate limit: 600 req/min per IP. We chunk 100 points/request and retry on 429
 * using the Retry-After header, plus a 60s cooldown to avoid hammering.
 */

export type Heightmap = {
  data: Float32Array;
  n: number;
  minM: number;
  maxM: number;
  bounds: { west: number; south: number; east: number; north: number };
};

const API = "https://api.open-meteo.com/v1/elevation";
const CHUNK = 100;

let lastRateLimit = 0;

async function fetchElevations(url: string, attempt = 0): Promise<Response> {
  // cooldown if we recently hit a 429
  if (Date.now() - lastRateLimit < 60_000) {
    const waitSec = Math.ceil((60_000 - (Date.now() - lastRateLimit)) / 1000);
    throw new Error(`Open-Meteo rate limit — wait ${waitSec}s before fetching terrain again`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 429) {
    lastRateLimit = Date.now();
    if (attempt < 2) {
      const retryAfter = Number(res.headers.get("Retry-After") ?? "10");
      await new Promise((r) => setTimeout(r, Math.max(retryAfter, 5) * 1000));
      return fetchElevations(url, attempt + 1);
    }
  }
  return res;
}

export async function fetchHeightmap(
  bounds: { west: number; south: number; east: number; north: number },
  n = 16,
): Promise<Heightmap> {
  const lats: number[] = [];
  const lngs: number[] = [];
  for (let j = 0; j < n; j++) {
    const lat = bounds.north - (j / (n - 1)) * (bounds.north - bounds.south);
    for (let i = 0; i < n; i++) {
      const lng = bounds.west + (i / (n - 1)) * (bounds.east - bounds.west);
      lats.push(lat);
      lngs.push(lng);
    }
  }

  const total = n * n;
  const elevations = new Float32Array(total);

  for (let start = 0; start < total; start += CHUNK) {
    const end = Math.min(total, start + CHUNK);
    const latChunk = lats.slice(start, end).map((v) => v.toFixed(6)).join(",");
    const lngChunk = lngs.slice(start, end).map((v) => v.toFixed(6)).join(",");

    const url = `${API}?latitude=${latChunk}&longitude=${lngChunk}`;
    const res = await fetchElevations(url);

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Open-Meteo elevation HTTP ${res.status}: ${body}`);
    }

    const json = (await res.json()) as { elevation?: number[] };
    const arr = json.elevation;
    if (!arr || arr.length !== end - start) {
      throw new Error(`Open-Meteo returned ${arr?.length ?? 0} points, expected ${end - start}`);
    }
    for (let k = 0; k < arr.length; k++) {
      elevations[start + k] = arr[k] ?? 0;
    }
  }

  let minM = Infinity;
  let maxM = -Infinity;
  for (let i = 0; i < total; i++) {
    const v = elevations[i]!;
    if (v < minM) minM = v;
    if (v > maxM) maxM = v;
  }
  if (!Number.isFinite(minM)) minM = 0;
  if (!Number.isFinite(maxM)) maxM = 0;

  return { data: elevations, n, minM, maxM, bounds };
}