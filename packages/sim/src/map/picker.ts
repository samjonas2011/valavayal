import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { boundsAreaAcres, boundsDimensionsM } from "../terrain/geo.js";

export type PickedBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

export type PickerResult = {
  bounds: PickedBounds;
  areaAcres: number;
  widthM: number;
  heightM: number;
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

  let rect: L.Rectangle | null = null;
  let start: L.LatLng | null = null;

  function boundsFromCorners(a: L.LatLng, b: L.LatLng): PickedBounds {
    return {
      west: Math.min(a.lng, b.lng),
      east: Math.max(a.lng, b.lng),
      south: Math.min(a.lat, b.lat),
      north: Math.max(a.lat, b.lat),
    };
  }

  map.on("mousedown", (e: L.LeafletMouseEvent) => {
    start = e.latlng;
    if (rect) {
      map.removeLayer(rect);
      rect = null;
    }
  });

  map.on("mousemove", (e: L.LeafletMouseEvent) => {
    if (!start) return;
    const b = boundsFromCorners(start, e.latlng);
    const llb = L.latLngBounds([b.south, b.west], [b.north, b.east]);
    if (!rect) {
      rect = L.rectangle(llb, { color: "#22c55e", weight: 2, fillOpacity: 0.15 }).addTo(map);
    } else {
      rect.setBounds(llb);
    }
  });

  map.on("mouseup", (e: L.LeafletMouseEvent) => {
    if (!start) return;
    const b = boundsFromCorners(start, e.latlng);
    start = null;

    const dx = b.east - b.west;
    const dy = b.north - b.south;
    if (dx < 1e-5 || dy < 1e-5) return;

    const center = { lng: (b.west + b.east) / 2, lat: (b.south + b.north) / 2 };
    const dims = boundsDimensionsM(b);
    onPick({
      bounds: b,
      areaAcres: boundsAreaAcres(b),
      widthM: dims.widthM,
      heightM: dims.heightM,
      center,
    });
  });

  return {
    map,
    destroy: () => map.remove(),
  };
}