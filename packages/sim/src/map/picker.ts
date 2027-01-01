/**
 * Leaflet polygon picker: click to place vertices, click the first vertex
 * (or double-click) to close. Returns polygon lng/lat points, area (acres),
 * bbox dims, centroid.
 */

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { boundsAreaAcres, boundsDimensionsM } from "../terrain/geo.js";

export type LngLatPt = { lng: number; lat: number };

export type PickerResult = {
  /** polygon vertices in order */
  points: LngLatPt[];
  areaAcres: number;
  widthM: number;
  heightM: number;
  bounds: { west: number; south: number; east: number; north: number };
  center: { lng: number; lat: number };
};

export type PickerHandle = {
  map: L.Map;
  destroy: () => void;
};

export function createPicker(
  container: HTMLElement,
  initial: { lng: number; lat: number; zoom: number } = { lng: 78.1198, lat: 9.9252, zoom: 13 },
  onPick: (result: PickerResult) => void,
): PickerHandle {
  const map = L.map(container, { zoomControl: true, attributionControl: false }).setView(
    [initial.lat, initial.lng],
    initial.zoom,
  );

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
  }).addTo(map);

  const pts: L.LatLng[] = [];
  let layer: L.LayerGroup | null = null;
  let previewLine: L.Polyline | null = null;

  function redraw() {
    if (layer) map.removeLayer(layer);
    layer = L.layerGroup().addTo(map);
    for (const p of pts) {
      L.circleMarker(p, {
        radius: 5,
        color: "#22c55e",
        fillColor: "#22c55e",
        fillOpacity: 1,
        weight: 2,
      }).addTo(layer);
    }
    if (pts.length >= 3) {
      L.polygon(pts, { color: "#22c55e", weight: 2, fillOpacity: 0.15 }).addTo(layer);
    }
    if (previewLine) {
      map.removeLayer(previewLine);
      previewLine = null;
    }
  }

  function closePolygon() {
    if (pts.length < 3) return;
    const points = pts.map((p) => ({ lng: p.lng, lat: p.lat }));
    const bounds = {
      west: Math.min(...points.map((p) => p.lng)),
      east: Math.max(...points.map((p) => p.lng)),
      south: Math.min(...points.map((p) => p.lat)),
      north: Math.max(...points.map((p) => p.lat)),
    };
    const center = {
      lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
      lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    };
    const dims = boundsDimensionsM(bounds);
    const areaAcres = polygonAreaAcres(points);
    onPick({
      points,
      areaAcres,
      widthM: dims.widthM,
      heightM: dims.heightM,
      bounds,
      center,
    });
    // keep the polygon visible, stop adding
    pts.length = 0;
    redraw();
    if (layer) {
      L.polygon(points, { color: "#22c55e", weight: 2, fillOpacity: 0.15 }).addTo(layer);
    }
  }

  map.on("click", (e: L.LeafletMouseEvent) => {
    if (pts.length >= 3) {
      // close if clicking near the first vertex
      const first = map.latLngToContainerPoint(pts[0]!);
      const click = map.latLngToContainerPoint(e.latlng);
      if (first.distanceTo(click) < 12) {
        closePolygon();
        return;
      }
    }
    pts.push(e.latlng);
    redraw();
  });

  map.on("mousemove", (e: L.LeafletMouseEvent) => {
    if (pts.length === 0) return;
    if (previewLine) {
      map.removeLayer(previewLine);
      previewLine = null;
    }
    previewLine = L.polyline([...pts, e.latlng], {
      color: "#86efac",
      weight: 1,
      dashArray: "4 4",
    }).addTo(map);
  });

  map.on("dblclick", (e: L.LeafletMouseEvent) => {
    L.DomEvent.preventDefault(e.originalEvent);
    closePolygon();
  });

  return {
    map,
    destroy: () => map.remove(),
  };
}

/** Shoelace area of a lng/lat polygon, converted to acres. */
function polygonAreaAcres(points: LngLatPt[]): number {
  if (points.length < 3) return 0;
  const R = 6378137;
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const cos = Math.cos((lat0 * Math.PI) / 180);
  const xy = points.map((p) => ({
    x: ((p.lng * Math.PI) / 180) * R * cos,
    y: ((p.lat * Math.PI) / 180) * R,
  }));
  let area = 0;
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i]!;
    const b = xy[(i + 1) % xy.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area / 2) / 4046.86;
}