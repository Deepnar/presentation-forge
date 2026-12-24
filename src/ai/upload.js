
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { CONFIG } from "../paths.js";
import { convertOffice } from "./office.js";
import { documentPictures, readPictures, writePictures } from "./document-pictures.js";

export const UPLOAD_EXT = new Set(["md", "txt", "markdown", "docx", "pdf"]);
export const UPLOAD_MAX_BYTES = 25 * 1024 * 1024;
export const UPLOAD_MAX_WORDS = 60_000;

const STAGE_TTL_MS = 48 * 60 * 60 * 1000;

export function uploadStageDir() {
  return path.join(CONFIG, "uploads");
}

const picturesDir = (token) => path.join(uploadStageDir(), `${token}.d`);

function tokenFile(token) {
  if (!/^up-[a-z0-9-]{4,}$/.test(token)) return null;
  return path.join(uploadStageDir(), `${token}.json`);
}

function decodeText(buf) {
  if (buf.includes(0)) throw new Error("file looks binary — .md/.txt uploads must be plain text");
  const text = buf.toString("utf8").replace(/^\uFEFF/, "");
  let control = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 32 && c !== 9 && c !== 10 && c !== 13) control++;
  }
  if (control / Math.max(text.length, 1) > 0.05) {
    throw new Error("file does not read as text — is it really a markdown/txt file?");
  }
  return text;
}

const officeText = async (buf, ext) => (await convertOffice(buf, { ext, to: "txt:Text (encoded):UTF8", out: "txt" })).toString("utf8").replace(/^\uFEFF/, "");

export async function ingestUpload(buf, { name = "", ext = "" } = {}) {
  if (!buf?.length) throw new Error("the file is empty");
  if (buf.length > UPLOAD_MAX_BYTES) {
    throw new Error(`file too large — max ${Math.round(UPLOAD_MAX_BYTES / 1024 / 1024)} MB`);
  }
  const e = String(ext || path.extname(name) || "").replace(/^\./, "").toLowerCase();
  if (!UPLOAD_EXT.has(e)) {
    throw new Error("unsupported file type — upload a .md, .txt, .docx or .pdf");
  }

  const text = (e === "md" || e === "txt" || e === "markdown")
    ? decodeText(buf)
    : await officeText(buf, e);
  const trimmed = text.trim();
  if (!trimmed) throw new Error("the file produced no readable text");
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  if (words > UPLOAD_MAX_WORDS) {
    throw new Error(`the file is too long — ${words.toLocaleString()} words; max ${UPLOAD_MAX_WORDS.toLocaleString()}`);
  }
  return { text: trimmed, name: name || `upload.${e}`, ext: e, words };
}

const MIN_SOURCE_WORDS = 40;

// A document chosen as the only source has to hold one. A scan, a slide of
// pictures or a broken file reads as a word or two, and a deck written from
// that is invented from its title.
export function requireSource(ingested) {
  if (ingested.words >= MIN_SOURCE_WORDS) return ingested;
  const count = `${ingested.words} word${ingested.words === 1 ? "" : "s"}`;
  throw new Error(ingested.ext === "pdf"
    ? `only ${count} could be read from it. A scanned PDF has no text to read: use one whose text you can select, or a Word file`
    : `it holds only ${count}, too little to make a presentation from`);
}

export async function stageUpload({ text, name, ext, words }, { bytes = null } = {}) {
  await mkdir(uploadStageDir(), { recursive: true });
  await sweepStagedUploads();
  const token = `up-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  await writeFile(
    path.join(uploadStageDir(), `${token}.json`),
    JSON.stringify({ text, name, ext, words, at: new Date().toISOString() }),
    "utf8",
  );
  if (bytes) findPictures(token, bytes, ext);
  return { token, name, ext, words };
}

export async function readStagedUpload(token) {
  const file = tokenFile(token ?? "");
  if (!file) return null;
  try {
    const j = JSON.parse(await readFile(file, "utf8"));
    return { text: String(j.text ?? ""), name: String(j.name ?? "") };
  } catch {
    return null;
  }
}

// Finding a document's pictures takes seconds and nothing needs them until a
// deck is made, so the upload does not wait. One document at a time: twelve
// attached at once would otherwise be twelve times the work at once.
const looking = new Map();
let turn = Promise.resolve();
function findPictures(token, bytes, ext) {
  const found = turn = turn.then(async () => writePictures(picturesDir(token), await documentPictures(bytes, ext))).catch(() => {}).finally(() => looking.delete(token));
  looking.set(token, found);
}

/** The pictures of a staged document, once they have been looked for. */
export async function readStagedPictures(token) {
  if (!tokenFile(token ?? "")) return [];
  await looking.get(token);
  return readPictures(picturesDir(token));
}

export async function sweepStagedUploads() {
  let entries = [];
  try {
    entries = await readdir(uploadStageDir(), { withFileTypes: true });
  } catch { /* nothing staged yet */ }
  const now = Date.now();
  for (const e of entries) {
    if (!e.isFile() || !/^up-[a-z0-9-]+\.json$/.test(e.name)) continue;
    try {
      const s = await stat(path.join(uploadStageDir(), e.name));
      if (now - s.mtimeMs <= STAGE_TTL_MS) continue;
      await rm(path.join(uploadStageDir(), e.name), { force: true });
      await rm(picturesDir(e.name.slice(0, -".json".length)), { recursive: true, force: true });
    } catch { /* already gone */ }
  }
}
