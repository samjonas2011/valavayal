import { describe, expect, it } from "vitest";
import { EventSchema, parseEvent } from "../events.js";

describe("events schema", () => {
  it("accepts a cell_irrigated event", () => {
    const e = parseEvent({ event: "cell_irrigated", r: 2, c: 3, liters: 12.5, total: 30 });
    expect(e.event).toBe("cell_irrigated");
  });

  it("rejects a cell_irrigated missing liters", () => {
    expect(() => parseEvent({ event: "cell_irrigated", r: 2, c: 3, total: 30 })).toThrow();
  });

  it("rejects unknown event name", () => {
    expect(() => parseEvent({ event: "cell_danced", r: 0, c: 0 })).toThrow();
  });

  it("validates phase enum", () => {
    expect(parseEvent({ event: "phase", phase: "PLOW" }).event).toBe("phase");
    expect(() => parseEvent({ event: "phase", phase: "NOPE" })).toThrow();
  });

  it("schema parses complete event", () => {
    const e = EventSchema.parse({ event: "complete", water_l: 100, blanket_l: 200, saved_pct: 50 });
    expect(e.event).toBe("complete");
  });
});