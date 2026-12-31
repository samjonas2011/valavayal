import { describe, expect, it } from "vitest";
import { openDb } from "../db.js";
import { createField, deleteField, getField, listFields } from "../fields.js";

describe("fields repo", () => {
  it("create → get → list → delete", () => {
    const db = openDb();
    const f = createField(db, {
      name: "North plot",
      crop: "Tomato",
      acres: 1.5,
      widthM: 80,
      heightM: 75,
      gridRows: 100,
      gridCols: 160,
      lat: 9.9252,
      lon: 78.1198,
    });
    expect(f.id).toBeGreaterThan(0);
    expect(f.name).toBe("North plot");
    expect(f.gridRows).toBe(100);
    expect(getField(db, f.id)?.crop).toBe("Tomato");
    expect(listFields(db).length).toBe(1);
    expect(deleteField(db, f.id)).toBe(true);
    expect(getField(db, f.id)).toBeNull();
  });
});