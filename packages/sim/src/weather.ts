export type DailyWeather = { date: string; tMinC: number; tMaxC: number; rainMm: number };
function toIso(d: string): string { return d.slice(0,4)+"-"+d.slice(4,6)+"-"+d.slice(6,8); }
export async function fetchWeatherBrowser(lat: number, lon: number, start: string, end: string): Promise<DailyWeather[]> {
  const url = "https://power.larc.nasa.gov/api/temporal/daily/point" +
    "?parameters=T2M_MIN,T2M_MAX,PRECTOTCORR&community=AG" +
    "&longitude=" + lon + "&latitude=" + lat + "&start=" + start + "&end=" + end + "&format=JSON";
  const res = await fetch(url);
  if (!res.ok) throw new Error("NASA POWER fetch failed: " + res.status);
  const json = (await res.json()) as { properties?: { parameter?: Record<string, Record<string, number>> } };
  const p = json?.properties?.parameter;
  if (!p) throw new Error("NASA POWER: missing parameter block");
  const tmin = p.T2M_MIN ?? {}, tmax = p.T2M_MAX ?? {}, rain = p.PRECTOTCORR ?? {};
  return Object.keys(tmin).sort()
    .map((d) => ({ date: toIso(d), tMinC: tmin[d]!, tMaxC: tmax[d]!, rainMm: rain[d] ?? 0 }))
    .filter((w) => w.tMinC > -900 && w.tMaxC > -900 && w.rainMm > -900);
}