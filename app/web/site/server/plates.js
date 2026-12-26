// In place of src/v2-plates.js: the painted grounds, drawn when the site was built.
import { data } from "./data.js";

const drawn = new Map();
const picture = (file) => {
  if (!drawn.has(file)) {
    drawn.set(file, fetch(`./trial/plates/${file}`).then((r) => r.blob()).then((blob) => new Promise((done, failed) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.onerror = () => failed(reader.error);
      reader.readAsDataURL(blob);
    })).catch((err) => { drawn.delete(file); throw err; }));
  }
  return drawn.get(file);
};

export async function resolvePlateBackgrounds({ themeName }) {
  const plates = (await data("plates"))[themeName];
  if (!plates) return { hasPlate: false, assets: {} };
  const assets = await Promise.all(Object.entries(plates).map(async ([surface, { file, ...about }]) => [surface, { ...about, src: await picture(file) }]));
  return { hasPlate: true, assets: Object.fromEntries(assets) };
}
