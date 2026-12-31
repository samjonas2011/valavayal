/**
 * Resolve the SQLite database path.
 * Default: per-OS app-data dir. Override: --db <path> or VALAVAYAL_DB env.
 */

import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export function resolveDbPath(args: string[]): string {
  const di = args.indexOf("--db");
  if (di >= 0 && args[di + 1]) return args[di + 1]!;
  if (process.env.VALAVAYAL_DB) return process.env.VALAVAYAL_DB;

  const appDir = appDataDir("valavayal");
  const path = join(appDir, "valavayal.db");
  mkdirSync(dirname(path), { recursive: true });
  return path;
}

function appDataDir(appName: string): string {
  if (process.platform === "win32") {
    const base = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
    return join(base, appName);
  }
  if (process.platform === "darwin") {
    return join(homedir(), "Library", "Application Support", appName);
  }
  const xdg = process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share");
  return join(xdg, appName);
}