import { createHash } from "node:crypto";
import sharp from "sharp";
import { ASSET_LIMITS } from "./asset-refs.js";

export * from "./asset-refs.js";

const FORMATS = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

function assetError(code, message) {
  return Object.assign(new Error(message), { code });
}

// The bytes are decoded, not trusted by extension or declared type: only a
// raster sharp can read is stored, so nothing scriptable (SVG, HTML) is ever
// served back from the asset route.
export async function prepareAsset(bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) throw assetError("asset-invalid", "image is empty");
  if (bytes.length > ASSET_LIMITS.bytes) throw assetError("asset-too-large", `image exceeds ${ASSET_LIMITS.bytes / 1024 / 1024} MB`);
  let meta;
  try {
    meta = await sharp(bytes, { failOn: "error" }).metadata();
  } catch {
    throw assetError("asset-invalid", "file is not a readable image");
  }
  const mime = FORMATS[meta.format];
  if (!mime) throw assetError("asset-unsupported", "use a PNG, JPEG, WebP or GIF image");
  const width = meta.width ?? 0, height = meta.pageHeight ?? meta.height ?? 0;
  if (!width || !height) throw assetError("asset-invalid", "image has no dimensions");
  if (width > ASSET_LIMITS.pixels || height > ASSET_LIMITS.pixels) {
    throw assetError("asset-too-large", `image exceeds ${ASSET_LIMITS.pixels} pixels on a side`);
  }
  const hash = createHash("sha256").update(bytes).digest("hex");
  return { hash, mime, width, height, size: bytes.length, bytes: Buffer.from(bytes) };
}
