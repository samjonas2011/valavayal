import type { DB } from "./db.js";

export type ModelRow = {
  id: number;
  name: string;
  version: string;
  onnxPath: string;
  f1: number;
  features: string[];
  target: string;
  rows: number;
  trainedAt: string;
  isActive: boolean;
};

export type NewModel = {
  name: string;
  version: string;
  onnxPath: string;
  f1: number;
  features: string[];
  target: string;
  rows: number;
  activate?: boolean;
};

function rowToModel(r: Record<string, unknown>): ModelRow {
  return {
    id: r.id as number,
    name: r.name as string,
    version: r.version as string,
    onnxPath: r.onnx_path as string,
    f1: r.f1 as number,
    features: JSON.parse(r.features_json as string) as string[],
    target: r.target as string,
    rows: r.rows as number,
    trainedAt: r.trained_at as string,
    isActive: (r.is_active as number) === 1,
  };
}

export function registerModel(db: DB, m: NewModel): ModelRow {
  const tx = db.transaction(() => {
    if (m.activate !== false) {
      db.prepare("UPDATE models SET is_active = 0").run();
    }
    const stmt = db.prepare(`
      INSERT INTO models (name, version, onnx_path, f1, features_json, target, rows, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(
      m.name,
      m.version,
      m.onnxPath,
      m.f1,
      JSON.stringify(m.features),
      m.target,
      m.rows,
      m.activate === false ? 0 : 1,
    );
    return Number(info.lastInsertRowid);
  });
  const id = tx();
  return getModel(db, id)!;
}

export function getModel(db: DB, id: number): ModelRow | null {
  const row = db.prepare("SELECT * FROM models WHERE id = ?").get(id);
  return row ? rowToModel(row as Record<string, unknown>) : null;
}

export function activeModel(db: DB): ModelRow | null {
  const row = db.prepare("SELECT * FROM models WHERE is_active = 1 LIMIT 1").get();
  return row ? rowToModel(row as Record<string, unknown>) : null;
}

export function listModels(db: DB): ModelRow[] {
  const rows = db.prepare("SELECT * FROM models ORDER BY id DESC").all();
  return rows.map((r) => rowToModel(r as Record<string, unknown>));
}