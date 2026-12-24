// Light becomes dark and dark becomes light; a red stays red. Adding the same
// amount to all three channels turns the lightness round and leaves the hue,
// and doing it twice gives back the very same picture.
export function turnRound(px) {
  for (let i = 0; i < px.length; i += 4) {
    const by = 255 - Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]);
    px[i] += by; px[i + 1] += by; px[i + 2] += by;
  }
  return px;
}

/** The picture at `url` with its light and dark swapped, as a file to upload. */
export async function turnedPicture(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("the picture could not be read");
  const blob = await res.blob(), bitmap = await createImageBitmap(blob);
  const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  turnRound(data.data);
  ctx.putImageData(data, 0, 0);
  // A photograph stays a photograph: as a PNG it would be ten times the size.
  const photo = blob.type === "image/jpeg";
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("the picture could not be changed"))), photo ? "image/jpeg" : "image/png", 0.95));
}
