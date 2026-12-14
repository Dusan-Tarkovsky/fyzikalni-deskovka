import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  publicDir: "public",
  define: { __GAME_VERSION__: JSON.stringify(process.env.GAME_VERSION || "dev") },
  build: { outDir: "dist/client", emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: {
    port: 5173,
    host: true,
    proxy: {
      "/api": "http://localhost:3000",
      "/ws": { target: "ws://localhost:3000", ws: true },
    },
  },
});
