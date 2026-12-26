// In place of src/projects/assets.js: a picture is read by the browser itself.
import { ASSET_LIMITS } from "../../../../src/projects/asset-refs.js";

export * from "../../../../src/projects/asset-refs.js";

const MIMES = [["image/png", [0x89, 0x50, 0x4e, 0x47]], ["image/jpeg", [0xff, 0xd8]], ["image/gif", [0x47, 0x49, 0x46]], ["image/webp", [0x52, 0x49, 0x46, 0x46]]];
const refuse = (code, message) => Object.assign(new Error(message), { code });

export async function prepareAsset(bytes) {
  if (!bytes?.length) throw refuse("asset-invalid", "image is empty");
  if (bytes.length > ASSET_LIMITS.bytes) throw refuse("asset-too-large", `image exceeds ${ASSET_LIMITS.bytes / 1024 / 1024} MB`);
  const mime = MIMES.find(([, starts]) => starts.every((b, i) => bytes[i] === b))?.[0];
  if (!mime) throw refuse("asset-unsupported", "use a PNG, JPEG, WebP or GIF image");
  const shown = await createImageBitmap(new Blob([bytes], { type: mime })).catch(() => { throw refuse("asset-invalid", "file is not a readable image"); });
  const { width, height } = shown;
  shown.close();
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { hash, mime, width, height, size: bytes.length, bytes: Buffer.from(bytes) };
}
