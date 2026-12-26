// The first slides of a person's projects, asked for once. The sidebar, the
// start of a chat and the projects page show the same ones, and coming back to
// any of them finds them drawn. They end with the sign-in they were read under.
import { createCoverLoader, createCoverPreparer } from "./projectCovers.js";
import { apiCover, projectSessionKey } from "./v2project.js";

const drawing = () => import("./drawing.js");
const prepare = createCoverPreparer({
  validate: async (scene) => (await drawing()).validateScene(scene),
  fonts: async (scenes) => (await drawing()).ensureDeckFonts(scenes),
  render: async (scene, how) => (await drawing()).sceneToSvg(scene, how),
});

let shared = null;

/** The covers for whoever is signed in. `onExpired` hears when that changes;
 *  `dispose` lets go of them without throwing them away. */
export function openCovers(onExpired = () => {}) {
  if (shared && !shared.loader.checkSession()) shared = null;
  if (!shared) {
    const listeners = new Set();
    const mine = { listeners, loader: createCoverLoader({
      request: apiCover, current: projectSessionKey, prepare, maxEntries: 60,
      onExpired: () => { if (shared === mine) shared = null; for (const tell of [...listeners]) tell(); },
    }) };
    shared = mine;
  }
  const { loader, listeners } = shared, tell = () => onExpired();
  listeners.add(tell);
  return { subscribe: loader.subscribe, checkSession: loader.checkSession, dispose: () => listeners.delete(tell) };
}
