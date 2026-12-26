import { cp, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { sceneValidatorPlugin } from "../scene-validator-plugin.js";
import { swapPlugin } from "./swap-plugin.js";

const here = path.dirname(fileURLToPath(import.meta.url)), prepared = path.join(here, "public"), out = path.join(here, "dist");

// What build.mjs prepared, beside the app's own public files.
const TYPES = { ".json": "application/json", ".jpg": "image/jpeg", ".webp": "image/webp" };
const preparedFiles = () => ({
  name: "forge-trial-files",
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const file = path.join(prepared, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!file.startsWith(path.join(prepared, "trial") + path.sep)) return next();
      try { res.setHeader("Content-Type", TYPES[path.extname(file)] ?? "application/octet-stream"); res.end(await readFile(file)); } catch { res.statusCode = 404; res.end(); }
    });
  },
  closeBundle: () => cp(prepared, out, { recursive: true }),
});

// The public page: the landing and the whole app as a trial, with no server
// behind it. `npm run site` prepares its data and builds it here.
export default defineConfig({
  root: path.join(here, ".."),
  // It is served from a folder of github.io, and every address is a hash.
  base: "./",
  plugins: [swapPlugin(), sceneValidatorPlugin(), react(), tailwind(), preparedFiles()],
  build: { outDir: out, emptyOutDir: true, rollupOptions: { input: path.join(here, "..", "index.html") } },
  server: { port: 5175, fs: { allow: [path.join(here, "..", "..", "..")] } },
  preview: { port: 5175 },
});
