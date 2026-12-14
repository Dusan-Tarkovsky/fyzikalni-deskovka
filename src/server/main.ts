// Server entry: reads the environment, starts HTTP + WebSocket, shuts down cleanly on SIGTERM (Railway redeploys).
import { existsSync, mkdirSync } from "node:fs";
import { log } from "./log";
import { startServer } from "./server";

if (existsSync(".env")) process.loadEnvFile(".env");

const production = process.env.NODE_ENV === "production";
const dataDir = process.env.DATA_DIR || "data";
mkdirSync(dataDir, { recursive: true });

const server = await startServer({
  port: Number(process.env.PORT || 3000),
  dataDir,
  staticDir: process.env.STATIC_DIR || "dist/client",
  sessionSecret: process.env.SESSION_SECRET || undefined,
  signupCode: process.env.SIGNUP_CODE || undefined,
  secureCookies: production,
  trustProxy: process.env.TRUST_PROXY ? process.env.TRUST_PROXY === "1" : production,
});
log(`server běží na portu ${server.port} (data: ${dataDir})`);

let stopping = false;
async function stop(): Promise<void> {
  if (stopping) return;
  stopping = true;
  log("ukončuji…");
  setTimeout(() => process.exit(1), 8000).unref();
  await server.close();
  process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
