#!/usr/bin/env node
// Production build: client (Vite → dist/client) and server bundle (esbuild → dist/server/main.js), both stamped with
// one version "<commit> <build time UTC>". The commit comes from GAME_VERSION, RAILWAY_GIT_COMMIT_SHA, or git.
import { execSync } from "node:child_process";
import { build as esbuild } from "esbuild";
import { build as vite } from "vite";

function commit() {
  const fromEnv = (process.env.RAILWAY_GIT_COMMIT_SHA ?? "").trim();
  if (fromEnv) return fromEnv.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "local";
  } catch {
    return "local";
  }
}

const version = (process.env.GAME_VERSION ?? "").trim() || `${commit()} ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;
process.env.GAME_VERSION = version;
console.log(`[build] verze: ${version}`);

await vite();
await esbuild({
  entryPoints: ["src/server/main.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  packages: "external",
  outfile: "dist/server/main.js",
  define: { __GAME_VERSION__: JSON.stringify(version) },
  logLevel: "info",
});
