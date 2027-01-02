/**
 * VAZIRE plan card — DOM overlay. Sections: Land / Weather / Crop ranking /
 * Arrangement / Routes / Irrigation / Savings. Accept / Override callbacks.
 */

import type { Plan } from "./advisor.js";

export type PlanCardHandlers = {
  onAccept: (plan: Plan) => void;
  onOverride: (crop: string) => void;
  onClose: () => void;
};

export function showPlanCard(plan: Plan, handlers: PlanCardHandlers): () => void {
  const el = document.createElement("div");
  el.id = "plan-card";
  el.innerHTML = `
    <div class="pc-head">
      <div class="pc-title">VAZIRE · FARM PLAN</div>
      <button class="pc-close" title="close">✕</button>
    </div>
    <div class="pc-body">
      <div class="pc-sec"><span class="pc-k">Land</span><span class="pc-v">${plan.land.areaAcres.toFixed(2)} ac · ${plan.arrangement.gridRows}×${plan.arrangement.gridCols} grid · ${plan.land.lat.toFixed(4)}, ${plan.land.lon.toFixed(4)}</span></div>
      <div class="pc-sec"><span class="pc-k">Weather (${plan.weather.days}d)</span><span class="pc-v">ET₀ ${plan.weather.et0SumMm.toFixed(0)}mm · rain ${plan.weather.rainSumMm.toFixed(0)}mm</span></div>

      <div class="pc-sec"><span class="pc-k">Crop</span></div>
      <div class="pc-crops">
        ${plan.cropRanking
          .map(
            (c, i) => `
          <button class="pc-crop ${c.crop === plan.chosenCrop ? "on" : ""}" data-crop="${c.crop}">
            <b>${i === 0 ? "★ " : ""}${c.crop}</b>
            <em>${c.verdict}</em>
            <small>${(c.seasonalWaterL / 1e6).toFixed(2)}M L · ${c.reason}</small>
          </button>`,
          )
          .join("")}
      </div>

      <div class="pc-sec"><span class="pc-k">Arrangement</span><span class="pc-v">${plan.arrangement.buffers} buffers · ${plan.arrangement.pestZoneCells} pest-zone cells</span></div>
      <div class="pc-sec"><span class="pc-k">Routes</span><span class="pc-v">plough ${plan.routes.plough.smartDistance} (−${(plan.routes.plough.savedPct * 100).toFixed(1)}%) · irrigate ${plan.routes.irrigate.smartDistance} · pesticide ${plan.routes.pesticide.smartDistance}</span></div>
      <div class="pc-sec"><span class="pc-k">Irrigation</span><span class="pc-v">${plan.irrigation.dryCells} dry cells · ${(plan.irrigation.litres / 1e6).toFixed(2)}M L</span></div>
      <div class="pc-sec"><span class="pc-k">Savings</span><span class="pc-v">water −${plan.savings.waterPct.toFixed(0)}% · pesticide −${plan.savings.pesticidePct.toFixed(0)}% · fert −${plan.savings.fertPct.toFixed(0)}% · plough −${plan.savings.ploughPct.toFixed(0)}%</span></div>
    </div>
    <div class="pc-foot">
      <button class="pc-btn primary" data-act="accept">✓ ACCEPT PLAN</button>
      <button class="pc-btn" data-act="override">✎ OVERRIDE</button>
    </div>
  `;
  document.body.appendChild(el);

  const close = () => {
    el.remove();
    handlers.onClose();
  };

  el.querySelector(".pc-close")?.addEventListener("click", close);
  el.querySelector("[data-act='accept']")?.addEventListener("click", () => {
    handlers.onAccept(plan);
    close();
  });
  el.querySelector("[data-act='override']")?.addEventListener("click", () => {
    // cycle to next crop for quick override
    const idx = plan.cropRanking.findIndex((c) => c.crop === plan.chosenCrop);
    const next = plan.cropRanking[(idx + 1) % plan.cropRanking.length]!;
    handlers.onOverride(next.crop);
    close();
  });
  el.querySelectorAll(".pc-crop").forEach((btn) => {
    btn.addEventListener("click", () => {
      const crop = (btn as HTMLElement).dataset.crop!;
      handlers.onOverride(crop);
      close();
    });
  });

  return close;
}