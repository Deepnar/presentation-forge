import { DIVIDER_TYPES } from "./team.js";

/** The slide budget when nobody chose one. */
export const AUTO_SLIDES = 24;

export const UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const N = `(\\d{1,2}|a single|single|${UNITS.slice(1).join("|")})`;
const WHO = "(?:people|ppl|persons?|members?|students?|presenters?|speakers?|classmates|friends)";
const EACH = `(?:each|a head|(?:per|for each|for every|by each)\\s+(?:${WHO}|one|head))`;
const RANGE = `${N}(?:\\s*(?:-|\\u2013|to|or|max|and)\\s*${N})?`;
const re = (source) => new RegExp(source, "i");

const PER_PERSON = [
  re(`\\b${RANGE}\\s+(?:content\\s+)?slides?\\s+(?:is\\s+)?${EACH}\\b`),
  re(`\\b${EACH}\\s+(?:${WHO}\\s+)?(?:of (?:us|them)\\s+)?(?:(?:has to|have to|will|should|must|can|gets?|takes?|presents?|presenting|explains?|does|do|covers?|on|with|about|exactly|only|a|to)\\s+){0,5}${RANGE}\\s+slides?\\b`),
];
const PEOPLE = [
  re(`\\b(?:group|team|batch)\\s+of\\s+${N}\\b`),
  re(`\\b${N}[-\\s]+${WHO}\\s+(?:group|team|batch)\\b`),
  re(`\\b(?:we are|we r|we're|there are|there will be|we have|us)\\s+(?:a (?:group|team) of\\s+)?${N}\\s+(?:${WHO}|of us)\\b`),
  re(`\\bfor\\s+(?:us\\s+)?${N}\\s+${WHO}\\b`),
  re(`\\b${N}\\s+(?:presenters|speakers|of us)\\b`),
  // "3 people, 10 slides": said of the talk, since nothing else is said.
  re(`(?:^|[.!?;:,(\\n]\\s*)${N}\\s+${WHO}\\s*(?:,|and|with|&|\\u2013|-)?\\s*(?:about\\s+)?${N}[-\\s]+slides?\\b`),
  re(`\\b${N}[-\\s]+slides?\\s*(?:,|and|&|\\u2013|-)?\\s*${N}\\s+${WHO}\\s*(?:$|[.!?;,)\\n])`),
];
const ALONE = /\b(?:solo (?:presentation|presenter|talk|deck|ppt)|single (?:person|presenter)\b(?! (?:per|each))|(?:i am|i'm|as|by|for) (?:a|one|1|only one) (?:person|presenter)\b|present(?:ing)? (?:it )?(?:alone|solo|by myself)|by myself|on my own|just me|only me)\b/i;
const LENGTH = re(`\\b${N}[-\\s]+(?:content\\s+)?(?:slides?|slide (?:ppt|deck|presentation))\\b`);
const TALK = /\b(?:slides?|ppt|pptx|power ?point|presentation|deck|present(?:ing|ers?)?)\b/i;

const number = (word) => (/^\d+$/.test(word) ? Number(word) : /single/i.test(word) ? 1 : UNITS.indexOf(word.toLowerCase()));

/**
 * What a brief says in passing about who presents and how long it is: "we are
 * 11 people, one slide each". Read only from phrases that can mean nothing
 * else, and only in a brief that speaks of slides, so "12 people were
 * rescued" stays the subject. A range takes its lower end.
 */
export function askedShape(brief) {
  const text = String(brief ?? "");
  if (!TALK.test(text)) return {};
  const out = {};
  let rest = text;
  for (const pattern of PER_PERSON) {
    const m = pattern.exec(rest);
    if (!m) continue;
    out.slidesPerMember = Math.min(...m.slice(1).filter(Boolean).map(number));
    rest = rest.replace(m[0], " ");
    break;
  }
  for (const pattern of PEOPLE) {
    const m = pattern.exec(text);
    // Written the other way round, the people come second.
    if (m) { out.people = number(/slide/i.test(m[0]) && /^\W*\S+(?:\s+\S+)?[-\s]+slides?\b/i.test(m[0]) ? m[2] : m[1]); break; }
  }
  const length = LENGTH.exec(rest);
  if (length) out.maxSlides = number(length[1]);
  if (out.people === 1 || (!out.people && !out.slidesPerMember && ALONE.test(text))) {
    delete out.people;
    out.solo = true;
  }
  if (out.maxSlides < 1) delete out.maxSlides;
  if (out.slidesPerMember < 1) delete out.slidesPerMember;
  return out;
}

const SHAPE_WORDS = new Set(["about", "content", "deck", "each", "every", "exactly", "group", "have", "make", "maximum", "member", "members", "need", "only", "people", "person", "persons", "please", "powerpoint", "present", "presentation", "presenter", "presenters", "presenting", "presents", "should", "single", "slide", "slides", "speaker", "speakers", "student", "students", "take", "takes", "talk", "team", "there", "want", "will", "with", "would", "explain", "explains", "myself", "alone", "solo", ...UNITS]);

/** The brief without the sentences that only say who presents and how long it is: they are not something to research. */
export function withoutShape(brief) {
  const text = String(brief ?? "");
  const kept = text.split(/(?<=[.!?\n])\s*/).filter((s) => {
    if (!Object.keys(askedShape(`${s} slides`)).length) return true;
    return (s.toLowerCase().match(/[a-z]{4,}/g) ?? []).some((w) => !SHAPE_WORDS.has(w));
  });
  return kept.join(" ").trim() || text;
}

/** How many content slides a talk gets, and whether somebody chose the number. */
export function talkLength({ maxSlides = AUTO_SLIDES, slidesPerMember = null, people = 0 } = {}) {
  const chosen = Number(maxSlides) > 0 && Number(maxSlides) !== AUTO_SLIDES;
  const cap = Number(maxSlides) > 0 ? Number(maxSlides) : AUTO_SLIDES;
  if (people && slidesPerMember) {
    const all = people * slidesPerMember;
    return { total: Math.max(people, chosen ? Math.min(cap, all) : all), exact: true };
  }
  // Nobody stands up with nothing to show, whatever the number was.
  return { total: Math.max(cap, people), exact: chosen };
}

/** Counts brought to a total, taking from the fullest and giving to the emptiest. */
function settle(counts, total, most = Infinity) {
  const out = counts.map((n) => Math.max(1, Math.min(n, most)));
  let sum = out.reduce((a, b) => a + b, 0);
  while (sum > total && Math.max(...out) > 1) { out[out.lastIndexOf(Math.max(...out))]--; sum--; }
  while (sum < total) { out[out.indexOf(Math.min(...out))]++; sum++; }
  return out;
}

/**
 * How many slides each part gets. People who own parts get the same number
 * each, whatever the model gave them; with nobody to be fair to, the model's
 * own weighting stands as long as no part takes over the talk.
 */
export function partShares(have, { total, owners = null }) {
  if (!have.length) return [];
  const people = owners?.length === have.length && owners.every(Boolean) ? [...new Set(owners)] : null;
  if (!people) return settle(have, Math.max(total, have.length), Math.max(2, Math.ceil((2 * total) / have.length)));
  const out = new Array(have.length).fill(0);
  people.forEach((name, i) => {
    const mine = owners.map((o, part) => (o === name ? part : -1)).filter((part) => part >= 0);
    const share = Math.floor(total / people.length) + (i < total % people.length ? 1 : 0);
    settle(mine.map((part) => have[part]), Math.max(share, mine.length)).forEach((n, k) => { out[mine[k]] = n; });
  });
  return out;
}

const partOf = (slide, last) => (Number.isInteger(slide.section) ? Math.min(Math.max(slide.section, 0), last) : 0);

/** How many content slides an outline gives each fixed part. */
export function slidesPerPart(slides, parts) {
  const have = new Array(parts).fill(0);
  for (const s of slides) if (!DIVIDER_TYPES.has(s.type)) have[partOf(s, parts - 1)]++;
  return have;
}

// Each names the talk's subject: "give a real example of the Architecture part"
// brought back a slide on microkernels, which the document never mentions. The
// person reads these too, on the outline, so they are written for both.
const ANGLES = [
  ["bullets", "What there is to know first about"],
  ["cards", "Two or three details the research gives on"],
  ["stacked-list", "Step by step, as the research describes it:"],
  ["takeaway", "What follows, and why it matters, from"],
];

function added(title, given, nth, subject) {
  // The split is made before the research, so a figure in it is a guess.
  const focus = /\d/.test(given ?? "") ? "" : given;
  const [type, does] = ANGLES[nth % ANGLES.length];
  return { type, purpose: `${does} ${title}${subject && !title.toLowerCase().includes(subject.toLowerCase()) ? ` in “${subject}”` : ""}${nth === 0 && focus ? `: ${focus}` : ", not yet said on its other slides"}.` };
}

/**
 * An outline whose parts have exactly the slides they are due: what is over
 * goes, plain lists first, and what is missing is asked for as a new slide.
 */
export function shareSlides(slides, { sections, focuses = [], shares, subject = "" }) {
  const last = sections.length - 1;
  const content = slides.filter((s) => !DIVIDER_TYPES.has(s.type));
  const out = [];
  sections.forEach((title, part) => {
    const mine = content.filter((s) => partOf(s, last) === part).map((s) => ({ ...s, section: part }));
    while (mine.length > shares[part]) {
      const list = mine.findLastIndex((s) => s.type === "bullets");
      mine.splice(list > 0 ? list : mine.length - 1, 1);
    }
    while (mine.length < shares[part]) mine.push({ section: part, ...added(title, focuses[part], mine.length, subject) });
    out.push(...mine);
  });
  const title = slides.find((s) => s.type === "title");
  const closing = slides.find((s) => s.type === "closing");
  return [...(title ? [{ ...title, section: 0 }] : []), ...out, ...(closing ? [{ ...closing, section: last }] : [])];
}

/**
 * An outline shorter than the length somebody chose, brought up to it: new
 * slides go to the parts with the fewest, before the talk closes.
 */
export function fillTo(slides, { sections, total, subject = "" }) {
  const have = slidesPerPart(slides, sections.length);
  if (!sections.length || have.reduce((a, b) => a + b, 0) >= total) return slides;
  const out = [...slides];
  settle(have, total).forEach((due, part) => {
    for (let n = have[part]; n < due; n++) {
      const after = out.findLastIndex((s) => s.type !== "closing" && partOf(s, sections.length - 1) === part);
      out.splice(after < 0 ? out.length : after + 1, 0, { section: part, ...added(sections[part], "", n, subject) });
    }
  });
  return out;
}

/** Whether parts are long enough to be opened by a slide of their own. */
export const earnDividers = (contentSlides, parts) => parts > 1 && contentSlides >= parts * 3;
