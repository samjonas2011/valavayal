import type { DB } from "./db.js";

export type FieldRow = {
  id: number;
  name: string;
  crop: string;
  acres: number;
  widthM: number;
  heightM: number;
  gridRows: number;
  gridCols: number;
  lat: number;
  lon: number;
  rootDepthCm: number;
  fieldCapacity: number;
  wiltingPoint: number;
  createdAt: string;
};

export type NewField = {
  name: string;
  crop: string;
  acres: number;
  widthM: number;
  heightM: number;
  gridRows: number;
  gridCols: number;
  lat: number;
  lon: number;
  rootDepthCm?: number;
  fieldCapacity?: number;
  wiltingPoint?: number;
};

function rowToField(r: Record<string, unknown>): FieldRow {
  return {
    id: r.id as number,
    name: r.name as string,
    crop: r.crop as string,
    acres: r.acres as number,
    widthM: r.width_m as number,
    heightM: r.height_m as number,
    gridRows: r.grid_rows as number,
    gridCols: r.grid_cols as number,
    lat: r.lat as number,
    lon: r.lon as number,
    rootDepthCm: r.root_depth_cm as number,
    fieldCapacity: r.field_capacity as number,
    wiltingPoint: r.wilting_point as number,
    createdAt: r.created_at as string,
  };
}

export function createField(db: DB, f: NewField): FieldRow {
  const stmt = db.prepare(`
    INSERT INTO fields (name, crop, acres, width_m, height_m, grid_rows, grid_cols, lat, lon, root_depth_cm, field_capacity, wilting_point)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    f.name,
    f.crop,
    f.acres,
    f.widthM,
    f.heightM,
    f.gridRows,
    f.gridCols,
    f.lat,
    f.lon,
    f.rootDepthCm ?? 30,
    f.fieldCapacity ?? 0.35,
    f.wiltingPoint ?? 0.12,
  );
  return getField(db, Number(info.lastInsertRowid))!;
}

export function getField(db: DB, id: number): FieldRow | null {
  const row = db.prepare("SELECT * FROM fields WHERE id = ?").get(id);
  return row ? rowToField(row as Record<string, unknown>) : null;
}

export function listFields(db: DB): FieldRow[] {
  const rows = db.prepare("SELECT * FROM fields ORDER BY id DESC").all();
  return rows.map((r) => rowToField(r as Record<string, unknown>));
}

export function deleteField(db: DB, id: number): boolean {
  const info = db.prepare("DELETE FROM fields WHERE id = ?").run(id);
  return info.changes > 0;
}