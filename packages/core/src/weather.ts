import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DailyWeather } from "./types.js";

export type WeatherQuery = {
  lat: number;
  lon: number;
  start: string; // YYYYMMDD
  end: string; // YYYYMMDD
  cacheDir?: string;
};

export const MADURAI = { lat: 9.9252, lon: 78.1198 };

function toIso(yyyymmdd: string): string {
  return yyyymmdd.slice(0, 4) + "-" + yyyymmdd.slice(4, 6) + "-" + yyyymmdd.slice(6, 8);
}

function cachePath(q: WeatherQuery): string {
  const dir = q.cacheDir ?? ".cache";
  const name =
    "weather-" + q.lat.toFixed(2) + "-" + q.lon.toFixed(2) + "-" + q.start + "-" + q.end + ".json";
  return join(dir, name);
}

export function parsePowerResponse(json: unknown): DailyWeather[] {
  const root = json as {
    properties?: { parameter?: Record<string, Record<string, number>> };
  };
  const params = root?.properties?.parameter;
  if (!params) throw new Error("NASA POWER response missing properties.parameter");

  const tmin = params.T2M_MIN ?? {};
  const tmax = params.T2M_MAX ?? {};
  const rain = params.PRECTOTCORR ?? {};

  const dates = Object.keys(tmin).sort();
  return dates
    .map((d) => ({
      date: toIso(d),
      tMinC: tmin[d]!,
      tMaxC: tmax[d]!,
      rainMm: rain[d] ?? 0,
    }))
    .filter((w) => w.tMinC > -900 && w.tMaxC > -900 && w.rainMm > -900);
}

export async function fetchWeather(q: WeatherQuery): Promise<DailyWeather[]> {
  const dir = q.cacheDir ?? ".cache";
  mkdirSync(dir, { recursive: true });

  const path = cachePath(q);
  if (existsSync(path)) {
    return JSON.parse(readFileSync(path, "utf8")) as DailyWeather[];
  }

  const url =
    "https://power.larc.nasa.gov/api/temporal/daily/point" +
    "?parameters=T2M_MIN,T2M_MAX,PRECTOTCORR" +
    "&community=AG" +
    "&longitude=" + q.lon +
    "&latitude=" + q.lat +
    "&start=" + q.start +
    "&end=" + q.end +
    "&format=JSON";

  const res = await fetch(url);
  if (!res.ok) throw new Error("NASA POWER fetch failed: " + res.status);
  const json = await res.json();
  const days = parsePowerResponse(json);
  writeFileSync(path, JSON.stringify(days, null, 2));
  return days;
}