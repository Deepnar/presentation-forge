import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

export const run = promisify(execFile);

export async function which(bin) {
  try {
    await run("which", [bin]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Work in a folder nobody else has. Two people's files converted at once in
 * a shared one overwrote each other: one came back with the other's text.
 */
export async function inOwnFolder(work) {
  const dir = await mkdtemp(path.join(tmpdir(), "forge-read-"));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** A document converted by LibreOffice: `to` is its filter, `out` the extension that gives. */
export async function convertOffice(bytes, { ext, to, out }) {
  if (!(await which("soffice"))) throw new Error("LibreOffice (soffice) not found — needed to read .docx/.pdf uploads");
  return inOwnFolder(async (dir) => {
    const src = path.join(dir, `src.${ext}`);
    await writeFile(src, bytes);
    await run("soffice", [
      `-env:UserInstallation=file://${path.join(dir, "profile")}`,
      "--headless", "--norestore", "--invisible", "--convert-to", to, "--outdir", dir, src,
    ], { timeout: 120_000 });
    return readFile(path.join(dir, `src.${out}`));
  });
}
