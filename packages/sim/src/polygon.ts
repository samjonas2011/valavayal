/**
 * Free-polygon math: area (shoelace), point-in-polygon (ray cast), bbox, centroid.
 * All in lng/lat degrees; area converted to acres.
 */

export type LngLat = { lng: number; lat: number };

export type Polygon = {
  points: LngLat[];
  areaAcres: number;
  widthM: number;
  heightM: number;
  bounds: { west: number; south: number; east: number; north: number };
  center: { lng: number; lat: number };
};

const EARTH_R = 6378137;
const M_PER_DEG = (Math.PI * EARTH_R) / 180;
const SQ_M_PER_ACRE = 4046.86;

/** Shoelace area of a lng/lat polygon → acres (equirectangular local projection). */
export function polygonAreaAcres(points: LngLat[]): number {
  if (points.length < 3) return 0;
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const cos = Math.cos((lat0 * Math.PI) / 180);
  const xy = points.map((p) => ({
    x: p.lng * M_PER_DEG * cos,
    y: p.lat * M_PER_DEG,
  }));
  let a = 0;
  for (let i = 0; i < xy.length; i++) {
    const p = xy[i]!;
    const q = xy[(i + 1) % xy.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a / 2) / SQ_M_PER_ACRE;
}

/** Ray-casting point-in-polygon. */
export function pointInPolygon(lng: number, lat: number, points: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i]!.lng;
    const yi = points[i]!.lat;
    const xj = points[j]!.lng;
    const yj = points[j]!.lat;
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function polygonBBox(points: LngLat[]): {
  west: number;
  south: number;
  east: number;
  north: number;
} {
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const p of points) {
    if (p.lng < west) west = p.lng;
    if (p.lng > east) east = p.lng;
    if (p.lat < south) south = p.lat;
    if (p.lat > north) north = p.lat;
  }
  return { west, south, east, north };
}

export function polygonCentroid(points: LngLat[]): { lng: number; lat: number } {
  const lng = points.reduce((s, p) => s + p.lng, 0) / points.length;
  const lat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  return { lng, lat };
}

/** Build the Polygon object from raw points. */
export function makePolygon(points: LngLat[]): Polygon {
  const bounds = polygonBBox(points);
  const center = polygonCentroid(points);
  const midLat = (bounds.south + bounds.north) / 2;
  const cos = Math.cos((midLat * Math.PI) / 180);
  const widthM = (bounds.east - bounds.west) * M_PER_DEG * cos;
  const heightM = (bounds.north - bounds.south) * M_PER_DEG;
  return {
    points,
    areaAcres: polygonAreaAcres(points),
    widthM,
    heightM,
    bounds,
    center,
  };
}