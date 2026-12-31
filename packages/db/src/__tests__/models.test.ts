import { describe, expect, it } from "vitest";
import { openDb } from "../db.js";
import { activeModel, listModels, registerModel } from "../models.js";

describe("models registry", () => {
  it("register activates the latest by default", () => {
    const db = openDb();
    const m1 = registerModel(db, {
      name: "dry6h-rf",
      version: "1.0.0",
      onnxPath: "packages/ml/model.onnx",
      f1: 0.944,
      features: ["neighbor_theta", "theta_trend"],
      target: "will_be_dry_in_6h",
      rows: 1835,
    });
    expect(m1.isActive).toBe(true);

    const m2 = registerModel(db, {
      name: "dry6h-rf",
      version: "1.1.0",
      onnxPath: "packages/ml/model.onnx",
      f1: 0.95,
      features: ["neighbor_theta", "theta_trend"],
      target: "will_be_dry_in_6h",
      rows: 2000,
    });
    expect(m2.isActive).toBe(true);
    expect(activeModel(db)?.version).toBe("1.1.0");
    expect(listModels(db).length).toBe(2);
  });

  it("activate:false keeps previous active model", () => {
    const db = openDb();
    registerModel(db, {
      name: "dry6h-rf",
      version: "1.0.0",
      onnxPath: "p",
      f1: 0.9,
      features: [],
      target: "t",
      rows: 100,
    });
    registerModel(db, {
      name: "dry6h-rf",
      version: "1.1.0",
      onnxPath: "p",
      f1: 0.95,
      features: [],
      target: "t",
      rows: 100,
      activate: false,
    });
    expect(activeModel(db)?.version).toBe("1.0.0");
  });
});