import { describe, expect, it } from "vitest";
import { cpmSchedule, type Task } from "../schedule.js";

describe("cpm", () => {
  it("computes makespan and critical path on a simple chain", () => {
    const tasks: Task[] = [
      { name: "PLOW", duration: 10, dependsOn: [] },
      { name: "SEED", duration: 20, dependsOn: ["PLOW"] },
      { name: "IRRIGATE", duration: 15, dependsOn: ["SEED"] },
    ];
    const res = cpmSchedule(tasks);
    expect(res.makespan).toBe(45);
    expect(res.criticalPath).toEqual(["PLOW", "SEED", "IRRIGATE"]);
    expect(res.tasks.every((t) => t.slack === 0)).toBe(true);
  });

  it("parallel branches give slack to the shorter one", () => {
    const tasks: Task[] = [
      { name: "SEED", duration: 10, dependsOn: [] },
      { name: "IRRIGATE", duration: 30, dependsOn: ["SEED"] },
      { name: "FERTILIZE", duration: 10, dependsOn: ["SEED"] },
    ];
    const res = cpmSchedule(tasks);
    expect(res.makespan).toBe(40);
    const fert = res.tasks.find((t) => t.name === "FERTILIZE")!;
    expect(fert.slack).toBe(20);
    expect(fert.critical).toBe(false);
  });

  it("the field-operation DAG (PLOW → SEED → IRRIGATE/FERTILIZE, PLOW → PESTICIDE) works", () => {
    const tasks: Task[] = [
      { name: "PLOW", duration: 10, dependsOn: [] },
      { name: "SEED", duration: 20, dependsOn: ["PLOW"] },
      { name: "IRRIGATE", duration: 15, dependsOn: ["SEED"] },
      { name: "FERTILIZE", duration: 12, dependsOn: ["SEED"] },
      { name: "PESTICIDE", duration: 8, dependsOn: ["PLOW"] },
    ];
    const res = cpmSchedule(tasks);
    expect(res.makespan).toBe(45);
    expect(res.criticalPath).toEqual(["PLOW", "SEED", "IRRIGATE"]);
    const pest = res.tasks.find((t) => t.name === "PESTICIDE")!;
    expect(pest.slack).toBeGreaterThan(0);
  });
});