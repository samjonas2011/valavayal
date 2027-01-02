/**
 * Land presets: build a Polygon from a centre + size (square / rectangle),
 * or wrap a drawn polygon. Uses the same Polygon type as polygon.ts.
 */

import { makePolygon, type LngLat, type Polygon } from "./polygon.js";

const M_PER_DEG = (Math.PI * 6378137) / 180;

/** Default centre — Madurai. */
export const DEFAULT_CENTER: LngLat = { lng: 78.1198, lat: 9.9252 };

export type SquareSize = { sideM: number };
export type RectSize = { lengthM: number; breadthM: number };

/** Build a square polygon (axis-aligned) around a centre from a side length in metres. */
export function polygonFromSquare(size: SquareSize, center: LngLat = DEFAULT_CENTER): Polygon {
  const half = size.sideM / 2;
  const dLat = half / M_PER_DEG;
  const dLng = half / (M_PER_DEG * Math.cos((center.lat * Math.PI) / 180));
  const pts: LngLat[] = [
    { lng: center.lng - dLng, lat: center.lat - dLat },
    { lng: center.lng + dLng, lat: center.lat - dLat },
    { lng: center.lng + dLng, lat: center.lat + dLat },
    { lng: center.lng - dLng, lat: center.lat + dLat },
  ];
  return makePolygon(pts);
}

/** Build a rectangle polygon (axis-aligned) around a centre from length × breadth in metres. */
export function polygonFromRect(size: RectSize, center: LngLat = DEFAULT_CENTER): Polygon {
  const halfL = size.lengthM / 2;
  const halfB = size.breadthM / 2;
  const dLat = halfB / M_PER_DEG;
  const dLng = halfL / (M_PER_DEG * Math.cos((center.lat * Math.PI) / 180));
  const pts: LngLat[] = [
    { lng: center.lng - dLng, lat: center.lat - dLat },
    { lng: center.lng + dLng, lat: center.lat - dLat },
    { lng: center.lng + dLng, lat: center.lat + dLat },
    { lng: center.lng - dLng, lat: center.lat + dLat },
  ];
  return makePolygon(pts);
}

/** Wrap an already-drawn polygon. */
export function polygonFromDrawn(points: LngLat[]): Polygon {
  return makePolygon(points);
}

export function areaAcresFromCoords(points: LngLat[]): number {
  return makePolygon(points).areaAcres;
}