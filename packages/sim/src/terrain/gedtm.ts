/**
 * Real elevation fetch via Open-Meteo Elevation API.
 * - CORS-enabled, no API key, 90m Copernicus DEM
 * - Up to 100 coordinate pairs per request
 * - We sample an n×n grid over the bounds and batch the queries.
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

export async function fetchHeightmap(
  bounds: { west: number; south: number; east: number; north: number },
  n = 16,
): Promise<Heightmap> {
  // build n×n grid of lat/lng points (row 0 = north edge)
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
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    let res: Response;
    try {
      res = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      throw new Error(`Open-Meteo elevation HTTP ${res.status}: ${await res.text()}`);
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