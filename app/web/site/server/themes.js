// In place of src/theme-loader.js: every theme, read when the site was built.
import { data } from "./data.js";

export const listThemeNames = async () => Object.keys((await data("themes")).documents);
export const listStyleNames = async () => [];
export const loadThemeDocument = async (name) => structuredClone((await data("themes")).documents[name]);
export const loadStyleDocument = async () => null;
