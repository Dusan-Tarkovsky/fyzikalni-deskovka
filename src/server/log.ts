export function log(msg: string): void {
  if (process.env.VITEST) return;
  console.log(`${new Date().toISOString().slice(11, 19)} ${msg}`);
}
