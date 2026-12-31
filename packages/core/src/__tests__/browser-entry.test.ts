import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("browser entry guard", () => {
  it("index.browser.ts does not export Node-only modules", () => {
    const path = fileURLToPath(new URL("../index.browser.ts", import.meta.url));
    const content = readFileSync(path, "utf8");
    expect(content).not.toContain('from "./weather.js"');
    expect(content).not.toContain('from "./ml.js"');
  });
});