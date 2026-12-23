// The themes a person saves to their account: their own colours and fonts
// under a name, over one of the product's themes, which decides everything
// else (layout, type sizes, tone). Chosen anywhere a theme is, by reference:
// "my:<id>". The reference is resolved to { theme, look } before anything is
// drawn or written, so a deck and the model only ever see the base theme's
// name, and whatever was drawn keeps its own copy of the look.
import { randomBytes } from "node:crypto";
import { getDb } from "./db.js";
import { currentUserId } from "./account.js";
import { installedFamilies } from "./fonts.js";
import { listThemeNames } from "./theme-loader.js";
import { loadTheme } from "./theme.js";
import { READABLE, colourTokens, colourWarnings, contrast, fontTokens, hex, readDeckLook, writeDeckLook } from "./projects/look.js";

export const MY_THEME_LIMITS = Object.freeze({ perAccount: 50, nameChars: 60 });
const DEFAULT_BASE = "warm-humanist";
const PREFIX = "my:";
const refuse = (code, message) => Object.assign(new Error(message), { code });

export const myThemeRef = (id) => `${PREFIX}${id}`;
export const isMyTheme = (ref) => typeof ref === "string" && ref.startsWith(PREFIX);

// What a person picks, against what a PowerPoint calls the same colour.
const COLOURS = { background: "lt1", text: "dk1", title: "dk2", accent: "accent1", accent2: "accent2" };

function cleanName(name) {
  const text = String(name ?? "").replace(/\s+/g, " ").trim();
  if (!text) throw refuse("invalid-theme", "give the theme a name");
  if (text.length > MY_THEME_LIMITS.nameChars) throw refuse("invalid-theme", `keep the name under ${MY_THEME_LIMITS.nameChars} characters`);
  return text;
}
async function cleanBase(base) {
  const name = base || DEFAULT_BASE;
  if (!(await listThemeNames()).includes(name)) throw refuse("invalid-theme", "choose one of the built-in themes to build on");
  return name;
}

// The look for colours and fonts picked by hand. Either may be left to the
// base theme, not both.
async function lookOf({ name, colours, fonts }) {
  const scheme = {}, look = { source: name, scheme, fonts: { heading: null, body: null }, tokens: {}, notes: [] };
  if (colours) {
    for (const [key, slot] of Object.entries(COLOURS)) {
      const value = colours[key];
      if (value === undefined || value === null || value === "") continue;
      if (!hex(value)) throw refuse("invalid-theme", "colours are written like #1A2B3C");
      scheme[slot] = hex(value);
    }
    if (!(scheme.lt1 && scheme.dk1 && scheme.accent1)) throw refuse("invalid-theme", "choose a background, a text and a main colour");
    if (contrast(scheme.dk1, scheme.lt1) < READABLE) throw refuse("unreadable", "the text and background colours are too close to read; make one darker or the other lighter");
    look.tokens = colourTokens(scheme).tokens;
    look.notes.push(...colourWarnings(scheme));
  }
  const installed = await installedFamilies();
  for (const which of ["heading", "body"]) {
    const family = fonts?.[which];
    if (!family) continue;
    if (!installed.includes(family)) throw refuse("invalid-theme", `${String(family).slice(0, 60)} is not one of the available fonts`);
    look.fonts[which] = family;
  }
  const { type } = fontTokens(look.fonts, installed);
  if (Object.keys(type).length) look.tokens.type = type;
  if (!look.tokens.palette && !look.tokens.type) throw refuse("invalid-theme", "choose some colours or a font first");
  return look;
}

const fromRow = (row) => ({ id: row.id, name: row.name, base: row.base, look: JSON.parse(row.look), createdAt: row.created_at, updatedAt: row.updated_at });
const find = (userId, id) => {
  const row = userId == null ? null : getDb().prepare("SELECT * FROM user_themes WHERE user_id=? AND id=?").get(userId, id);
  return row ? fromRow(row) : null;
};

export function listMyThemes(userId) {
  return getDb().prepare("SELECT * FROM user_themes WHERE user_id=? ORDER BY created_at DESC, id").all(userId).map(fromRow);
}

function insert(userId, { name, base, look }) {
  const db = getDb(), id = randomBytes(8).toString("hex"), now = new Date().toISOString();
  // One statement, so two tabs saving at once cannot both pass the limit.
  const { changes } = db.prepare(`INSERT INTO user_themes (id,user_id,name,base,look,created_at,updated_at)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM user_themes WHERE user_id=?) < ?`)
    .run(id, userId, name, base, JSON.stringify(look), now, now, userId, MY_THEME_LIMITS.perAccount);
  if (!changes) throw refuse("theme-quota", `you can keep at most ${MY_THEME_LIMITS.perAccount} themes; remove one first`);
  return find(userId, id);
}

export async function createMyTheme(userId, { name, base, colours, fonts } = {}) {
  const clean = cleanName(name);
  return insert(userId, { name: clean, base: await cleanBase(base), look: await lookOf({ name: clean, colours, fonts }) });
}

// A look taken from a PowerPoint (pptx-look.js), kept under a name. A font
// this install does not have is dropped: the look says so in its notes.
export async function saveLookAsTheme(userId, { name, base, look }) {
  if (!look?.tokens?.palette && !look?.tokens?.type) throw refuse("invalid-theme", "there is no look to save");
  const clean = cleanName(name ?? String(look.source ?? "").replace(/\.[a-z0-9]+$/i, "").slice(0, MY_THEME_LIMITS.nameChars));
  const installed = await installedFamilies(), own = (f) => (installed.includes(f) ? f : null);
  return insert(userId, {
    name: clean, base: await cleanBase(base),
    look: {
      source: clean,
      // Colours the look did not use are not offered back as if it had.
      scheme: look.tokens.palette ? Object.fromEntries(Object.values(COLOURS).filter((slot) => hex(look.scheme?.[slot])).map((slot) => [slot, hex(look.scheme[slot])])) : {},
      fonts: { heading: own(look.fonts?.heading), body: own(look.fonts?.body) },
      tokens: look.tokens, notes: look.notes ?? [],
    },
  });
}

export async function updateMyTheme(userId, id, { name, base, colours, fonts } = {}) {
  const current = find(userId, id);
  if (!current) throw refuse("not-found", "this theme no longer exists");
  const clean = cleanName(name ?? current.name);
  // A rename alone keeps the look exactly as it was taken.
  const look = colours === undefined && fonts === undefined
    ? { ...current.look, source: clean }
    : await lookOf({ name: clean, colours: colours === undefined ? coloursOf(current.look) : colours, fonts: fonts === undefined ? current.look.fonts : fonts });
  const { changes } = getDb().prepare("UPDATE user_themes SET name=?, base=?, look=?, updated_at=? WHERE user_id=? AND id=?")
    .run(clean, await cleanBase(base ?? current.base), JSON.stringify(look), new Date().toISOString(), userId, id);
  if (!changes) throw refuse("not-found", "this theme no longer exists");
  return find(userId, id);
}

export function deleteMyTheme(userId, id) {
  return getDb().prepare("DELETE FROM user_themes WHERE user_id=? AND id=?").run(userId, id).changes === 1;
}

const coloursOf = (look) => (look.scheme?.lt1 && look.scheme?.dk1 && look.scheme?.accent1
  ? Object.fromEntries(Object.entries(COLOURS).map(([key, slot]) => [key, look.scheme[slot] ? `#${look.scheme[slot]}` : null])) : null);

// The look as it goes into a deck or project, naming the theme it is from.
const lookFrom = (mine) => ({ ...mine.look, id: `${PREFIX}${mine.id}`, updatedAt: mine.updatedAt });

// A saved theme as the pickers show one: the shape of /api/themes, plus what
// the form needs to open it again.
export async function describeMyTheme(mine) {
  const t = await loadTheme(mine.base, { look: mine.look });
  return {
    name: `${PREFIX}${mine.id}`, id: mine.id, mine: true, label: mine.name, summary: `Built on ${t.label ?? mine.base}`,
    base: mine.base, baseLabel: t.label ?? mine.base, colours: coloursOf(mine.look), ownFonts: mine.look.fonts, notes: mine.look.notes ?? [],
    palette: t.palette, surfaces: t.surfaces,
    fonts: { heading: t.type.heading?.family, body: t.type.body?.family },
    voice: t.voice, plate: t.plate?.enabled === true, updatedAt: mine.updatedAt,
  };
}

// A theme choice as { theme, look }. A built-in name passes through.
export async function resolveTheme(ref, { userId = currentUserId() } = {}) {
  if (!isMyTheme(ref)) return { theme: ref, look: null };
  const mine = find(userId, ref.slice(PREFIX.length));
  if (!mine) throw refuse("no-my-theme", "The saved theme chosen for this deck no longer exists. Pick another theme.");
  return { theme: mine.base, look: lookFrom(mine) };
}

// The choice made for a deck folder: its look is written beside the deck and
// the base theme's name returned. Choosing nothing leaves the deck as it is.
// A theme deleted since the deck was drawn in it is still on the deck, so
// going on with that deck does not need it.
export async function takeDeckTheme(ref, dir) {
  if (!ref) return null;
  const kept = await readDeckLook(dir);
  let chosen;
  try { chosen = await resolveTheme(ref); } catch (err) {
    if (err.code !== "no-my-theme" || kept?.id !== ref || !kept.base) throw err;
    chosen = { theme: kept.base, look: kept };
  }
  await writeDeckLook(dir, chosen.look ? { ...chosen.look, base: chosen.theme } : null);
  return chosen.theme;
}

// No topic, as in the specimen deck the built-in themes are shown with.
const SAMPLE = {
  title: "Title of the presentation", slides: [
    { type: "title", standfirst: "A short subtitle that sets up the talk" },
    // A chart, because that is where both accent colours are used.
    { type: "chart", headline: "Two results compared", chart: { kind: "bar", categories: ["First", "Second", "Third"], series: [{ name: "Before", values: [42, 55, 61] }, { name: "After", values: [58, 71, 84] }], unit: "%" } },
  ],
};

// Two compiled slides in a theme before it is saved, and what to know about it.
export async function previewMyTheme({ base, colours, fonts }) {
  const theme = await cleanBase(base), look = await lookOf({ name: "Preview", colours, fonts });
  const [{ compileSceneDeck }, { convertGeneratedDeck }] = await Promise.all([import("./v2-compile.js"), import("./projects/legacy-conversion.js")]);
  const { scenes } = await compileSceneDeck({ intent: (await convertGeneratedDeck(SAMPLE)).intent, theme, look });
  return { scenes, notes: look.notes };
}
