/**
 * Soil: volume math and permeability.
 * V_soil per cell = cell area × root depth.
 */

import { type Field, cellAreaM2 } from "./field.js";

export type PermeabilityClass = "very rapid" | "rapid" | "moderate" | "slow" | "very slow";

/** Drainage coefficient per day for each permeability class. */
export const DRAINAGE_COEFF: Record<PermeabilityClass, number> = {
  "very rapid": 0.25,
  rapid: 0.18,
  moderate: 0.1,
  slow: 0.05,
  "very slow": 0.02,
};

/** Soil volume per cell in m³ (cell area × root depth in m). */
export function soilVolumePerCellM3(field: Field): number {
  const depthM = field.rootDepthCm / 100;
  return cellAreaM2(field) * depthM;
}

/** Soil mass per cell in kg (volume m³ × bulk density g/cm³ × 1000). */
export function soilMassPerCellKg(field: Field): number {
  const vol = soilVolumePerCellM3(field);
  return vol * field.bulkDensityGPerCm3 * 1000;
}

/** Daily drainage loss (m³) for a cell given current θ and permeability. */
export function drainageLossM3(
  soilVolumeM3: number,
  theta: number,
  permeability: PermeabilityClass,
): number {
  const coeff = DRAINAGE_COEFF[permeability];
  return Math.max(0, theta * coeff * soilVolumeM3);
}