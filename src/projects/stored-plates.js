import { prepareAsset, assetRef } from "./assets.js";

// Theme plates arrive as one data URI per slide; stored once as an asset and
// referenced, a 24-slide plated deck stays well inside the document limit.
export async function storePlates(scenes) {
  const assets = new Map();
  for (const scene of scenes) {
    const src = scene.background?.image?.src;
    const match = typeof src === "string" ? /^data:image\/[a-z+.-]+;base64,(.*)$/is.exec(src) : null;
    if (!match) continue;
    const asset = await prepareAsset(new Uint8Array(Buffer.from(match[1], "base64")));
    assets.set(asset.hash, asset);
    scene.background.image.src = assetRef(asset.hash);
  }
  return [...assets.values()];
}
