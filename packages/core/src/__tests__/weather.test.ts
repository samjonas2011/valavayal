import { describe, expect, it } from "vitest";
import { parsePowerResponse } from "../weather.js";

describe("weather parser", () => {
  it("parses a NASA POWER daily response", () => {
    const fixture = {
      properties: {
        parameter: {
          T2M_MIN: { "20240601": 24.1, "20240602": 23.8 },
          T2M_MAX: { "20240601": 34.2, "20240602": 33.9 },
          PRECTOTCORR: { "20240601": 0, "20240602": 12.5 },
        },
      },
    };
    const days = parsePowerResponse(fixture);
    expect(days.length).toBe(2);
    expect(days[0]).toEqual({ date: "2024-06-01", tMinC: 24.1, tMaxC: 34.2, rainMm: 0 });
    expect(days[1]!.rainMm).toBe(12.5);
  });

  it("throws on malformed response", () => {
    expect(() => parsePowerResponse({})).toThrow();
  });

  it("filters out NASA POWER -999 fill values", () => {
    const fixture = {
      properties: {
        parameter: {
          T2M_MIN: { "20240601": 24.1, "20240602": -999 },
          T2M_MAX: { "20240601": 34.2, "20240602": -999 },
          PRECTOTCORR: { "20240601": 0, "20240602": -999 },
        },
      },
    };
    const days = parsePowerResponse(fixture);
    expect(days.length).toBe(1);
    expect(days[0]!.date).toBe("2024-06-01");
  });
});