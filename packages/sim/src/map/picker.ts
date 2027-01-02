import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { makePolygon, type LngLat, type Polygon } from "../polygon.js";

export type PickerHandle = { map: L.Map; destroy: () => void; show: () => void; hide: () => void };

export function createPicker(
  container: HTMLElement,
  initial: { lng: number; lat: number; zoom: number } = { lng: 78.1198, lat: 9.9252, zoom: 16 },
  onPick: (poly: Polygon) => void,
): PickerHandle {
  const map = L.map(container, {
    zoomControl: true,
    attributionControl: false,
    doubleClickZoom: false,
    preferCanvas: true,
  }).setView([initial.lat, initial.lng], initial.zoom);

  // agricultural satellite
  L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 20, attribution: "" },
  ).addTo(map);
  // subtle labels + roads on top
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    opacity: 0.25,
  }).addTo(map);

  container.style.position = "relative";

  // ── hint ──
  const hint = document.createElement("div");
  hint.className = "pk-hint";
  hint.textContent = "Click to add points (≥3) · click first point / double-click / Enter to finalise";
  container.appendChild(hint);

  // ── live readout ──
  const readout = document.createElement("div");
  readout.className = "pk-readout";
  readout.textContent = "0 points";
  container.appendChild(readout);

  // ── finalise button ──
  const finishBtn = document.createElement("button");
  finishBtn.className = "pk-finish";
  finishBtn.textContent = "✓ Finalise land";
  finishBtn.disabled = true;
  container.appendChild(finishBtn);

  const pts: L.LatLng[] = [];
  let layer: L.LayerGroup | null = null;
  let preview: L.Polyline | null = null;

  function redraw() {
    if (layer) map.removeLayer(layer);
    layer = L.layerGroup().addTo(map);
    pts.forEach((p, i) => {
      L.circleMarker(p, {
        radius: 6,
        color: i === 0 ? "#f97316" : "#22c55e",
        fillColor: i === 0 ? "#f97316" : "#22c55e",
        fillOpacity: 1,
        weight: 2,
      }).addTo(layer);
    });
    if (pts.length >= 3) {
      L.polygon(pts, {
        color: "#22c55e",
        weight: 2,
        fillOpacity: 0.18,
        dashArray: "6 4",
      }).addTo(layer);
    }
    if (preview) {
      map.removeLayer(preview);
      preview = null;
    }
    finishBtn.disabled = pts.length < 3;
    readout.textContent =
      pts.length >= 3
        ? `${pts.length} points · ~${makePolygon(pts.map((p) => ({ lng: p.lng, lat: p.lat }))).areaAcres.toFixed(2)} ac`
        : `${pts.length} point${pts.length === 1 ? "" : "s"}`;
  }

  function finalise() {
    if (pts.length < 3) return;
    const points: LngLat[] = pts.map((p) => ({ lng: p.lng, lat: p.lat }));
    const poly = makePolygon(points);
    onPick(poly);
    pts.length = 0;
    redraw();
    if (layer) {
      L.polygon(points, { color: "#22c55e", weight: 2, fillOpacity: 0.18 }).addTo(layer);
    }
    hide();
  }

  map.on("click", (e: L.LeafletMouseEvent) => {
    if (pts.length >= 3) {
      const a = map.latLngToContainerPoint(pts[0]!);
      const b = map.latLngToContainerPoint(e.latlng);
      if (a.distanceTo(b) < 14) {
        finalise();
        return;
      }
    }
    pts.push(e.latlng);
    redraw();
  });

  map.on("mousemove", (e: L.LeafletMouseEvent) => {
    if (pts.length === 0) return;
    if (preview) map.removeLayer(preview);
    preview = L.polyline([...pts, e.latlng], {
      color: "#86efac",
      weight: 1.5,
      dashArray: "4 5",
    }).addTo(map);
  });

  map.on("dblclick", (e: L.LeafletMouseEvent) => {
    L.DomEvent.preventDefault(e.originalEvent);
    finalise();
  });

  finishBtn.addEventListener("click", finalise);

  function onKey(e: KeyboardEvent) {
    if (e.key === "Enter") finalise();
    if (e.key === "Escape") {
      pts.length = 0;
      redraw();
    }
  }
  window.addEventListener("keydown", onKey);

  function hide() {
    container.style.display = "none";
  }
  function show() {
    container.style.display = "block";
    setTimeout(() => map.invalidateSize(), 60);
  }

  return {
    map,
    destroy: () => {
      window.removeEventListener("keydown", onKey);
      hint.remove();
      readout.remove();
      finishBtn.remove();
      map.remove();
    },
    show,
    hide,
  };
}