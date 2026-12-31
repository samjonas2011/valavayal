import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  server: { port: 5173, open: true },
  optimizeDeps: { include: ["three", "leaflet", "geotiff"] },
  resolve: {
    alias: {
      "@valavayal/core": resolve(here, "../core/src/index.browser.ts"),
    },
  },
});