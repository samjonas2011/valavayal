/**
 * Field: agricultural field modeled as rows × cols management grid.
 * Grid size is derived from real crop spacing × field dimensions.
 * Coordinate geometry: cell (r,c) maps to world (x,z).
 */

export type CropSpec = {
  name: string;
  rowSpacingCm: number;
  plantSpacingCm: number;
  waterNeedMm: number;
  npkKgPerHa: [number, number, number];
};

export const CROPS: Record<string, CropSpec> = {
  Tomato: { name: "Tomato", rowSpacingCm: 75, plantSpacingCm: 45, waterNeedMm: 600, npkKgPerHa: [120, 80, 40] },
  "Small onion": { name: "Small onion", rowSpacingCm: 45, plantSpacingCm: 10, waterNeedMm: 450, npkKgPerHa: [90, 60, 30] },
  Chilli: { name: "Chilli", rowSpacingCm: 60, plantSpacingCm: 45, waterNeedMm: 650, npkKgPerHa: [120, 80, 40] },
  Maize: { name: "Maize", rowSpacingCm: 60, plantSpacingCm: 20, waterNeedMm: 550, npkKgPerHa: [120, 60, 40] },
  Paddy: { name: "Paddy", rowSpacingCm: 20, plantSpacingCm: 15, waterNeedMm: 1200, npkKgPerHa: [150, 75, 75] },
  Sugarcane: { name: "Sugarcane", rowSpacingCm: 90, plantSpacingCm: 60, waterNeedMm: 1800, npkKgPerHa: [250, 100, 100] },
  Cotton: { name: "Cotton", rowSpacingCm: 90, plantSpacingCm: 60, waterNeedMm: 700, npkKgPerHa: [120, 60, 60] },
  Groundnut: { name: "Groundnut", rowSpacingCm: 30, plantSpacingCm: 10, waterNeedMm: 500, npkKgPerHa: [25, 50, 75] },
  Banana: { name: "Banana", rowSpacingCm: 180, plantSpacingCm: 180, waterNeedMm: 1800, npkKgPerHa: [200, 100, 200] },
  Coconut: { name: "Coconut", rowSpacingCm: 750, plantSpacingCm: 750, waterNeedMm: 1500, npkKgPerHa: [500, 250, 500] },
};

export const SQ_M_PER_ACRE = 4046.86;
export const CM_PER_M = 100;

export type FieldConfig = {
  acres: number;
  crop: string;
  /** Real field dimensions in metres. If omitted, square from area. */
  widthM?: number;
  heightM?: number;
  /** Explicit grid override. If omitted, derived from crop spacing × dimensions. */
  gridRows?: number;
  gridCols?: number;
  rootDepthCm?: number;
  bulkDensityGPerCm3?: number;
  fieldCapacity?: number;
  wiltingPoint?: number;
  /** Latitude for ET₀ (degrees). Default Madurai. */
  lat?: number;
  /** Longitude for record. */
  lon?: number;
};

export type Field = {
  acres: number;
  areaM2: number;
  crop: CropSpec;
  widthM: number;
  heightM: number;
  gridRows: number;
  gridCols: number;
  cellWidthM: number;
  cellHeightM: number;
  rootDepthCm: number;
  bulkDensityGPerCm3: number;
  fieldCapacity: number;
  wiltingPoint: number;
  lat: number;
  lon: number;
  realPlantCount: number;
  realRows: number;
  realCols: number;
};

export function buildField(cfg: FieldConfig): Field {
  const crop = CROPS[cfg.crop];
  if (!crop) {
    throw new Error(`Unknown crop "${cfg.crop}". Known: ${Object.keys(CROPS).join(", ")}`);
  }
  const acres = cfg.acres;
  const areaM2 = acres * SQ_M_PER_ACRE;
  const side = Math.sqrt(areaM2);
  const widthM = cfg.widthM ?? side;
  const heightM = cfg.heightM ?? side;

  const rowM = crop.rowSpacingCm / CM_PER_M;
  const plantM = crop.plantSpacingCm / CM_PER_M;
  const realRows = Math.max(1, Math.floor(heightM / rowM));
  const realCols = Math.max(1, Math.floor(widthM / plantM));
  const realPlantCount = realRows * realCols;

  const gridRows = cfg.gridRows ?? realRows;
  const gridCols = cfg.gridCols ?? realCols;
  if (gridRows < 1 || gridCols < 1) {
    throw new Error("gridRows and gridCols must be >= 1");
  }

  return {
    acres,
    areaM2,
    crop,
    widthM,
    heightM,
    gridRows,
    gridCols,
    cellWidthM: widthM / gridCols,
    cellHeightM: heightM / gridRows,
    rootDepthCm: cfg.rootDepthCm ?? 30,
    bulkDensityGPerCm3: cfg.bulkDensityGPerCm3 ?? 1.4,
    fieldCapacity: cfg.fieldCapacity ?? 0.35,
    wiltingPoint: cfg.wiltingPoint ?? 0.12,
    lat: cfg.lat ?? 9.9252,
    lon: cfg.lon ?? 78.1198,
    realPlantCount,
    realRows,
    realCols,
  };
}

export function xOf(field: Field, c: number): number {
  return -field.widthM / 2 + (c + 0.5) * field.cellWidthM;
}

export function zOf(field: Field, r: number): number {
  return field.heightM / 2 - (r + 0.5) * field.cellHeightM;
}

export function cellAreaM2(field: Field): number {
  return field.cellWidthM * field.cellHeightM;
}