import type { DB } from "./db.js";

export type RunRow = {
  id: number;
  fieldId: number;
  threshold: number;
  weatherStart: string | null;
  weatherEnd: string | null;
  summary: Record<string, unknown>;
  createdAt: string;
};

export type NewRun = {
  fieldId: number;
  threshold?: number;
  weatherStart?: string | null;
  weatherEnd?: string | null;
  summary: Record<string, unknown>;
};

function rowToRun(r: Record<string, unknown>): RunRow {
  return {
    id: r.id as number,
    fieldId: r.field_id as number,
    threshold: r.threshold as number,
    weatherStart: (r.weather_start as string) ?? null,
    weatherEnd: (r.weather_end as string) ?? null,
    summary: JSON.parse(r.summary_json as string) as Record<string, unknown>,
    createdAt: r.created_at as string,
  };
}

export function saveRun(db: DB, r: NewRun): RunRow {
  const stmt = db.prepare(`
    INSERT INTO runs (field_id, threshold, weather_start, weather_end, summary_json)
    VALUES (?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    r.fieldId,
    r.threshold ?? 0.3,
    r.weatherStart ?? null,
    r.weatherEnd ?? null,
    JSON.stringify(r.summary),
  );
  return getRun(db, Number(info.lastInsertRowid))!;
}

export function getRun(db: DB, id: number): RunRow | null {
  const row = db.prepare("SELECT * FROM runs WHERE id = ?").get(id);
  return row ? rowToRun(row as Record<string, unknown>) : null;
}

export function listRuns(db: DB, fieldId?: number): RunRow[] {
  const rows = fieldId
    ? db.prepare("SELECT * FROM runs WHERE field_id = ? ORDER BY id DESC").all(fieldId)
    : db.prepare("SELECT * FROM runs ORDER BY id DESC").all();
  return rows.map((r) => rowToRun(r as Record<string, unknown>));
}