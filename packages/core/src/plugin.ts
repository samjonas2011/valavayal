import * as core from "./index.js";

export const PLUGIN_ID = "valavayal.engine";
export const PLUGIN_VERSION = "0.1.0";
export const API_VERSION = "1.0.0";

export const capabilities = [
  "field", "matrix", "water", "operations", "time", "path", "schedule", "ml", "events",
] as const;

export type Capability = (typeof capabilities)[number];

export type ValaVayalPlugin = {
  id: string;
  version: string;
  apiVersion: string;
  capabilities: readonly Capability[];
  core: typeof core;
};

export function createPlugin(): ValaVayalPlugin {
  return {
    id: PLUGIN_ID,
    version: PLUGIN_VERSION,
    apiVersion: API_VERSION,
    capabilities,
    core,
  };
}

export default createPlugin();