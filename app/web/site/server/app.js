import { placeAssets } from "../../../../packages/editor/scene-svg.js";
import { store } from "./store.js";
import { routes as deck } from "./deck.js";
import { routes as projects } from "./projects.js";
import { routes as assistant } from "./assistant.js";
import { routes as settings } from "./settings.js";

placeAssets(store.addressOf);

export const routes = [...deck, ...projects, ...assistant, ...settings];
