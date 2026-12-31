/**
 * Ratios & proportions:
 *   - Soil moisture ratio θ = V_water / V_soil
 *   - NPK fractions 3:2:1 → N=3/6, P=2/6, K=1/6
 */

export const NPK_FRACTIONS = { N: 3 / 6, P: 2 / 6, K: 1 / 6 } as const;

/** Soil moisture ratio θ = V_water / V_soil. */
export function soilMoistureRatio(waterVolumeM3: number, soilVolumeM3: number): number {
  if (soilVolumeM3 <= 0) throw new Error("soilVolumeM3 must be > 0");
  return waterVolumeM3 / soilVolumeM3;
}

/** Available water capacity = field capacity − wilting point. */
export function availableWaterCapacity(fieldCapacity: number, wiltingPoint: number): number {
  if (fieldCapacity < wiltingPoint) {
    throw new Error("fieldCapacity must be >= wiltingPoint");
  }
  return fieldCapacity - wiltingPoint;
}

/**
 * Water volume (m³) needed to bring soil from current θ to target θ.
 * V = (θ_target − θ_current) × V_soil, clamped at 0.
 */
export function deficitWaterM3(
  thetaCurrent: number,
  thetaTarget: number,
  soilVolumeM3: number,
): number {
  if (soilVolumeM3 <= 0) throw new Error("soilVolumeM3 must be > 0");
  const d = thetaTarget - thetaCurrent;
  return Math.max(0, d * soilVolumeM3);
}

/** NPK split of a total dose using the 3:2:1 fractions. */
export function npkSplit(totalKgPerHa: number): { N: number; P: number; K: number } {
  if (totalKgPerHa < 0) throw new Error("totalKgPerHa must be >= 0");
  return {
    N: totalKgPerHa * NPK_FRACTIONS.N,
    P: totalKgPerHa * NPK_FRACTIONS.P,
    K: totalKgPerHa * NPK_FRACTIONS.K,
  };
}

/**
 * Per-plant NPK in grams from a per-hectare dose and planting density.
 * density = plants per m²; 1 ha = 10,000 m².
 */
export function npkPerPlantGrams(
  doseKgPerHa: number,
  plantsPerM2: number,
): { N: number; P: number; K: number } {
  if (plantsPerM2 <= 0) throw new Error("plantsPerM2 must be > 0");
  const totalGramsPerHa = doseKgPerHa * 1000;
  const gramsPerPlant = totalGramsPerHa / (10_000 * plantsPerM2);
  return npkSplit(gramsPerPlant);
}