// Development runner: server (tsx watch) + Vite dev server with prefixed output. Ctrl+C stops both.
import { spawn, execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

/** Minimal .env parser: KEY=VALUE lines, # comments, optional quotes, `export ` prefix. Existing env wins. */
function loadEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    let value = m[2];
    const quoted = /^(["'])(.*)\1$/.exec(value);
    if (quoted) value = quoted[1] === '"' ? quoted[2].replace(/\\n/g, "\n") : quoted[2];
    else value = value.replace(/\s+#.*$/, "");
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}

loadEnv(".env");


const colors = { server: "\x1b[36m", vite: "\x1b[35m" };
const reset = "\x1b[0m";
const children = [];
let stopping = false;

function run(name, command) {
  // On Unix the child gets its own process group so the whole shell tree can be signalled at once.
  const child = spawn(command, { shell: true, env: process.env, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" });
  const prefix = `${colors[name]}[${name}]${reset} `;
  for (const stream of [child.stdout, child.stderr]) {
    let pending = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => {
      pending += chunk;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines) (stream === child.stderr ? process.stderr : process.stdout).write(prefix + line + "\n");
    });
    stream.on("end", () => {
      if (pending) process.stdout.write(prefix + pending + "\n");
    });
  }
  child.on("exit", (code) => {
    if (stopping) return;
    console.log(`${prefix}skončil s kódem ${code}; ukončuji vše`);
    stop(code ?? 1);
  });
  children.push(child);
}

function kill(child) {
  if (child.exitCode !== null || child.pid === undefined) return;
  try {
    // shell: true wraps the command in a shell; kill the whole tree.
    if (process.platform === "win32") execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: "ignore" });
    else process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) kill(child);
  setTimeout(() => process.exit(code), 300);
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
process.on("exit", () => {
  for (const child of children) kill(child);
});

run("server", "npx tsx watch src/server/main.ts");
run("vite", "npx vite");
