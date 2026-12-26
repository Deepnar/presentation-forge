import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { precompressPlugin } from "./precompress-plugin.js";
import { sceneValidatorPlugin } from "./scene-validator-plugin.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // Vite resolves `root` against the cwd, not the config file, and we run it
  // from the project root so the CLI and API share one node_modules.
  root: here,
  plugins: [sceneValidatorPlugin(), react(), tailwind(), precompressPlugin()],
  build: {
    // Second entry for the read-only V2 scene viewer. Same build,
    // same static serving, no framework migration: scenes.html is a
    // standalone page beside the SPA, not a competing app.
    rollupOptions: {
      input: {
        main: path.join(here, "index.html"),
        scenes: path.join(here, "scenes.html"),
      },
    },
  },
  server: {
    port: 5173,
    // A file read while it is still being saved comes back empty, and the
    // server keeps that empty copy: the page then fails until a restart.
    watch: { awaitWriteFinish: { stabilityThreshold: 120, pollInterval: 20 } },
    // The API runs as a separate process so the CLI and the UI share one
    // implementation; proxying keeps the browser on a single origin.
    proxy: {
      "/api": { target: `http://localhost:${process.env.FORGE_API_PORT || 5174}`, changeOrigin: true },
      "/oauth": { target: `http://localhost:${process.env.FORGE_API_PORT || 5174}`, changeOrigin: true },
      "/.well-known": { target: `http://localhost:${process.env.FORGE_API_PORT || 5174}`, changeOrigin: true },
      "/mcp": { target: `http://localhost:${process.env.FORGE_API_PORT || 5174}`, changeOrigin: true },
    },
    // The V2 scene viewer imports the shared renderer from
    // packages/editor (outside the web root): monorepo packages must
    // be servable. Dev-only; production serves the built bundle.
    fs: {
      allow: [path.join(here, "..", "..")],
    },
  },
});
