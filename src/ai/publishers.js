// The companies whose own pages the research read. A seller's page is written
// about the seller, and a writer given one writes about it too: a report on
// batteries, pumped hydro and hydrogen came back as one on a battery maker.

const PUBLIC = /\.(?:edu|gov|org|int|mil)(?:\.[a-z]{2})?$|\.(?:ac|gov|gob|gouv|edu|org|nic)\.[a-z]{2,3}$/i;
const SHARED = new Set(["medium", "substack", "wordpress", "blogspot", "github", "youtube", "linkedin", "researchgate", "sciencedirect", "springer", "wiley", "mdpi", "frontiersin"]);
const escaped = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function siteName(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
  if (PUBLIC.test(host)) return null;
  const labels = host.split(".");
  const tail = labels.length > 2 && labels.at(-1).length === 2 && labels.at(-2).length <= 3 ? 2 : 1;
  const name = labels.at(-1 - tail);
  return name && name.replace(/[^a-z]/g, "").length >= 4 && !SHARED.has(name) ? name : null;
}

const spelled = (name, flags = "gi") => new RegExp(`(?<![\\p{L}\\d])${[...name].map((c) => (c === "-" ? "[\\s-]?" : escaped(c))).join("")}(?![\\p{L}\\d])`, `${flags}u`);

/** The names of companies read from, unless what was asked for names them. */
export function publisherNames(sources, research, asked) {
  const names = new Set((sources ?? []).map((s) => siteName(s?.url)).filter(Boolean));
  return [...names].filter((name) => {
    if (spelled(name, "i").test(asked)) return false;
    const seen = String(research ?? "").match(spelled(name)) ?? [];
    // A name is never written small; a site called after a plain word is.
    return seen.length > 0 && seen.every((w) => /^\p{Lu}/u.test(w));
  });
}

export const namesOneOf = (text, names) => names.find((n) => spelled(n, "i").test(String(text ?? ""))) ?? null;
