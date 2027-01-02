import type { Polygon } from "./polygon.js";
import { polygonFromSquare, polygonFromRect } from "./land.js";

export type LandResult = { kind: "square" | "rect" | "dynamic"; polygon?: Polygon };

export type DockHandlers = {
  onLand: (res: LandResult) => void;
  onDynamic: () => void;
  onFastForward?: () => void;
  onTogglePause?: () => void;
};

export function createDock(handlers: DockHandlers): { dispose: () => void } {
  const root = document.createElement("div");
  root.id = "dock-root";
  root.innerHTML = `
    <div class="dock" id="dock-main">
      <button class="dock-btn" id="choose-land">🌾 Choose land</button>
      <button class="dock-btn" id="day-ff">⏩ Next day</button>
      <button class="dock-btn" id="day-pause">⏸ Pause</button>
    </div>

    <div class="dock" id="dock-types" style="display:none">
      <button class="dock-btn" data-type="square">◼ Square</button>
      <button class="dock-btn" data-type="rect">▭ Rectangle</button>
      <button class="dock-btn" data-type="dynamic">✎ Dynamic size</button>
      <button class="dock-btn ghost" data-back>‹ Back</button>
    </div>

    <div class="shape-panel" id="shape-panel" style="display:none">
      <div class="sp-visual" id="sp-visual"></div>
      <div class="sp-fields" id="sp-fields"></div>
      <div class="sp-actions">
        <button class="dock-btn primary" id="sp-apply">✓ Use this land</button>
        <button class="dock-btn ghost" data-back>‹ Back</button>
      </div>
    </div>
  `;
  document.body.appendChild(root);

  const mainDock = root.querySelector("#dock-main") as HTMLElement;
  const typeDock = root.querySelector("#dock-types") as HTMLElement;
  const shapePanel = root.querySelector("#shape-panel") as HTMLElement;

  let current: "square" | "rect" | null = null;

  const show = (el: HTMLElement) => {
    [mainDock, typeDock, shapePanel].forEach((x) => (x.style.display = x === el ? "flex" : "none"));
  };

  function renderShape(kind: "square" | "rect") {
    const visual = shapePanel.querySelector("#sp-visual") as HTMLElement;
    const fields = shapePanel.querySelector("#sp-fields") as HTMLElement;

    if (kind === "square") {
      visual.innerHTML = `
        <svg viewBox="0 0 140 140" width="140" height="140">
          <rect x="25" y="20" width="90" height="90" rx="3"
            fill="rgba(34,197,94,.14)" stroke="#22c55e" stroke-width="2"/>
          <line x1="25" y1="122" x2="115" y2="122" stroke="#f97316" stroke-width="2"/>
          <text x="70" y="136" fill="#fdba74" font-size="11" text-anchor="middle"
            font-family="JetBrains Mono, monospace">side</text>
        </svg>`;
      fields.innerHTML = `
        <label class="sp-label">Side length (m)</label>
        <input class="sp-input" id="sp-side" type="number" min="1" step="1" value="30" />
        <div class="sp-area" id="sp-area"></div>`;
      const input = fields.querySelector("#sp-side") as HTMLInputElement;
      const area = fields.querySelector("#sp-area") as HTMLElement;
      const upd = () => {
        const s = Math.max(1, Number(input.value) || 0);
        area.textContent = `≈ ${((s * s) / 4046.86).toFixed(3)} ac · ${s}×${s} m`;
      };
      input.addEventListener("input", upd);
      input.addEventListener("keydown", (e) => e.key === "Enter" && apply());
      upd();
    } else {
      visual.innerHTML = `
        <svg viewBox="0 0 150 140" width="150" height="140">
          <rect x="15" y="35" width="120" height="65" rx="3"
            fill="rgba(34,197,94,.14)" stroke="#22c55e" stroke-width="2"/>
          <line x1="15" y1="115" x2="135" y2="115" stroke="#f97316" stroke-width="2"/>
          <text x="75" y="130" fill="#fdba74" font-size="11" text-anchor="middle"
            font-family="JetBrains Mono, monospace">length</text>
          <line x1="142" y1="35" x2="142" y2="100" stroke="#f97316" stroke-width="2"/>
          <text x="132" y="70" fill="#fdba74" font-size="11" text-anchor="end"
            transform="rotate(-90 132 70)" font-family="JetBrains Mono, monospace">breadth</text>
        </svg>`;
      fields.innerHTML = `
        <label class="sp-label">Length (m)</label>
        <input class="sp-input" id="sp-len" type="number" min="1" step="1" value="40" />
        <label class="sp-label">Breadth (m)</label>
        <input class="sp-input" id="sp-brd" type="number" min="1" step="1" value="25" />
        <div class="sp-area" id="sp-area"></div>`;
      const len = fields.querySelector("#sp-len") as HTMLInputElement;
      const brd = fields.querySelector("#sp-brd") as HTMLInputElement;
      const area = fields.querySelector("#sp-area") as HTMLElement;
      const upd = () => {
        const l = Math.max(1, Number(len.value) || 0);
        const b = Math.max(1, Number(brd.value) || 0);
        area.textContent = `≈ ${((l * b) / 4046.86).toFixed(3)} ac · ${l}×${b} m`;
      };
      [len, brd].forEach((el) => {
        el.addEventListener("input", upd);
        el.addEventListener("keydown", (e) => e.key === "Enter" && apply());
      });
      upd();
    }
  }

  function apply() {
    if (!current) return;
    let polygon: Polygon;
    if (current === "square") {
      const s = Math.max(1, Number((shapePanel.querySelector("#sp-side") as HTMLInputElement).value) || 0);
      polygon = polygonFromSquare({ sideM: s });
    } else {
      const l = Math.max(1, Number((shapePanel.querySelector("#sp-len") as HTMLInputElement).value) || 0);
      const b = Math.max(1, Number((shapePanel.querySelector("#sp-brd") as HTMLInputElement).value) || 0);
      polygon = polygonFromRect({ lengthM: l, breadthM: b });
    }
    handlers.onLand({ kind: current, polygon });
    show(mainDock);
  }

  root.querySelector("#choose-land")?.addEventListener("click", () => show(typeDock));
  root.querySelectorAll("[data-type]").forEach((b) => {
    b.addEventListener("click", () => {
      const t = (b as HTMLElement).dataset.type as "square" | "rect" | "dynamic";
      if (t === "dynamic") {
        show(mainDock);
        handlers.onDynamic();
      } else {
        current = t;
        renderShape(t);
        show(shapePanel);
      }
    });
  });
  root.querySelectorAll("[data-back]").forEach((b) =>
    b.addEventListener("click", () => show(mainDock)),
  );
  root.querySelector("#sp-apply")?.addEventListener("click", apply);

  // ── day controls ──
  root.querySelector("#day-ff")?.addEventListener("click", () => handlers.onFastForward?.());
  root.querySelector("#day-pause")?.addEventListener("click", (e) => {
    handlers.onTogglePause?.();
    const b = e.currentTarget as HTMLButtonElement;
    b.textContent = b.textContent?.includes("Pause") ? "▶ Resume" : "⏸ Pause";
  });

  return {
    dispose: () => root.remove(),
  };
}