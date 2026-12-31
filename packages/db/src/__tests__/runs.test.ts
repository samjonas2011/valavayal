import { describe, expect, it } from "vitest";
import { openDb } from "../db.js";
import { createField } from "../fields.js";
import { listRuns, saveRun } from "../runs.js";

describe("runs repo", () => {
  it("save → list by field", () => {
    const db = openDb();
    const f = createField(db, {
      name: "P1",
      crop: "Tomato",
      acres: 1,
      widthM: 63,
      heightM: 63,
      gridRows: 84,
      gridCols: 141,
      lat: 9.9252,
      lon: 78.1198,
    });
    const r = saveRun(db, {
      fieldId: f.id,
      threshold: 0.3,
      summary: { waterSavedPct: 63, irrigated: 3777 },
    });
    expect(r.fieldId).toBe(f.id);
    expect(r.summary.waterSavedPct).toBe(63);
    expect(listRuns(db, f.id).length).toBe(1);
    expect(listRuns(db).length).toBe(1);
  });

  it("deleting a field cascades runs", () => {
    const db = openDb();
    const f = createField(db, {
      name: "P2",
      crop: "Tomato",
      acres: 1,
      widthM: 63,
      heightM: 63,
      gridRows: 10,
      gridCols: 10,
      lat: 9.9252,
      lon: 78.1198,
    });
    saveRun(db, { fieldId: f.id, summary: { ok: true } });
    db.prepare("DELETE FROM fields WHERE id = ?").run(f.id);
    expect(listRuns(db, f.id).length).toBe(0);
  });
});