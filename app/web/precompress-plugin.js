import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

const TEXT = /\.(js|css|svg|json|html)$/, WORTH_IT = 1024;
const br = promisify(brotliCompress), gz = promisify(gzip);

// Squeezed once with the build at the strongest setting, so the server only
// hands files over and a small machine never spends a visit compressing.
export function precompressPlugin() {
  let out;
  return {
    name: "forge-precompress",
    apply: "build",
    configResolved(config) { out = path.resolve(config.root, config.build.outDir); },
    async writeBundle() {
      const files = (await readdir(out, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && TEXT.test(f.name));
      await Promise.all(files.map(async (f) => {
        const file = path.join(f.parentPath, f.name), raw = await readFile(file);
        if (raw.length < WORTH_IT) return;
        const [small, plain] = await Promise.all([br(raw, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }), gz(raw, { level: 9 })]);
        await Promise.all([writeFile(`${file}.br`, small), writeFile(`${file}.gz`, plain)]);
      }));
    },
  };
}
