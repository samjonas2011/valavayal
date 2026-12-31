export const EARTH_RADIUS_M = 6378137;

export type LngLat = { lng: number; lat: number };

export function haversineM(a: LngLat, b: LngLat): number {
  const R = EARTH_RADIUS_M;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function boundsAreaM2(b: { west: number; south: number; east: number; north: number }): number {
  const w = haversineM({ lng: b.west, lat: b.south }, { lng: b.east, lat: b.south });
  const h = haversineM({ lng: b.west, lat: b.south }, { lng: b.west, lat: b.north });
  return w * h;
}

export function boundsAreaAcres(b: { west: number; south: number; east: number; north: number }): number {
  return boundsAreaM2(b) / 4046.86;
}

export function boundsDimensionsM(b: { west: number; south: number; east: number; north: number }): {
  widthM: number;
  heightM: number;
} {
  const midLat = (b.south + b.north) / 2;
  const midLng = (b.west + b.east) / 2;
  const widthM = haversineM({ lng: b.west, lat: midLat }, { lng: b.east, lat: midLat });
  const heightM = haversineM({ lng: midLng, lat: b.south }, { lng: midLng, lat: b.north });
  return { widthM, heightM };
}