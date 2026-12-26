// Forge's own theme, layout and project code, run inside the page. The few
// files of it that read a disk, a database or a browser of their own are
// exchanged here for ones that read what build.mjs prepared; everything else
// is the same source the server runs.
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..", "..");
const mine = (file) => path.join(here, "server", file);

const SWAPS = new Map(Object.entries({
  "src/theme-loader.js": "themes.js",
  "src/v2-plates.js": "plates.js",
  "src/slide-kinds.js": "kinds.js",
  "src/my-themes.js": "my-themes.js",
  "src/ai/identity.js": "identity.js",
  "src/projects/assets.js": "assets.js",
  "src/projects/backend.js": "store.js",
}).map(([from, to]) => [path.join(root, from), mine(to)]));
const SITE = "https://deepnar.github.io/presentation-forge/";
const OURS = ["src", "packages", path.join("app", "web", "site", "server")];
const NODE = { "node:crypto": "node/crypto.js", "node:fs/promises": "node/fs.js", "node:path": "node/path.js" };

export function swapPlugin() {
  return {
    name: "forge-in-the-page",
    enforce: "pre",
    resolveId(source, importer) {
      if (NODE[source]) return mine(NODE[source]);
      if (!importer || !source.startsWith(".")) return null;
      return SWAPS.get(path.resolve(path.dirname(importer.split("?")[0]), source)) ?? null;
    },
    transform(code, id) {
      const file = id.split("?")[0], ours = OURS.some((dir) => file.startsWith(path.join(root, dir) + path.sep));
      return ours && !file.endsWith("node/buffer.js") && /\bBuffer\./.test(code) ? { code: `import { Buffer } from ${JSON.stringify(mine("node/buffer.js"))};\n${code}`, map: null } : null;
    },
    // The same page as Forge's own, begun by the trial.
    transformIndexHtml: {
      order: "pre",
      // A link's preview is fetched by its full address.
      handler: (html) => html.replace("/src/main.jsx", "/site/main.jsx").replace('content="/og.png"', `content="${SITE}og.png"`),
    },
  };
}
