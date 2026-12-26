// How a piece of work is pitched: by what the people hearing it already know,
// and whether they came to learn or to decide. Named so that nobody is put in
// a school year. The person picks one or leaves the app's guess; every writing
// step is told what it means in the same words. `sample` is one subject, tides,
// told at each level: it shows the person picking what the difference is.

export const LEVELS = {
  curious: {
    label: "Young and curious",
    hint: "Small words, everyday comparisons, one idea at a time",
    sample: "The Moon pulls on the sea, and the water climbs up the beach.",
    who: "children or anyone who wants it told as simply as it can be",
    write: [
      "Use words a ten year old uses. A word they would not know is left out, or said once with what it means in plain words beside it.",
      "Sentences of at most 12 words, one idea each.",
      "Compare each new thing with something from home, school, food, games or animals.",
      "Few numbers, rounded, and set beside something they can picture.",
      "No study names, methods, statistics or policy talk. Never talk down and never use baby talk.",
    ],
    grade: 6,
    holds: 3,
    much: "Three or four points, each a whole short sentence with something to picture in it. Simple words, never an empty slide.",
    seek: {
      find: "pages written for children and families: museums, zoos, space agencies, children's encyclopedias, school pages. Add words such as 'for kids', 'fun facts' or 'explained simply'. Look for surprising true facts, animals, records and stories, never for studies",
      words: "facts for kids",
      serves: ["children", "beginners"],
      passes: ["specialists"],
    },
    shape: [
      "Open with something surprising they can picture, and the question it makes them ask.",
      "Then what happens, step by step, in the order it happens. Then one true story or record of it.",
      "End on what to look for or try themselves. No history of the subject, no kinds and classes for their own sake, no causes behind causes.",
    ],
  },
  new: {
    label: "New to it",
    hint: "No background needed, every term explained",
    sample: "Tides are the sea rising and falling. They come mostly from the Moon's gravity, its pull.",
    who: "adults or students hearing of this for the first time",
    write: [
      "Assume nothing about the subject. The first time a term is needed, say what it means in the same sentence.",
      "Start from why it matters to them, then what it is, then how it works.",
      "Short, plain sentences. One worked example is worth more than three facts.",
      "Give a figure only when it makes the point, and say what it means.",
    ],
    grade: 11,
    holds: 3,
    much: "Three or four points, each a whole short sentence: what it is, how it works, and an example of it.",
    seek: {
      find: "clear introductions for the general public: encyclopedias, public institutions, good explainers, and one well told example",
      words: "explained with example",
      serves: ["beginners"],
      passes: ["specialists"],
    },
    shape: [
      "Open with why it matters to them. Then what it is, how it works, and one example followed from start to end.",
      "End on what it means for them. Leave out what only somebody in the field would ask.",
    ],
  },
  basics: {
    label: "Knows the basics",
    hint: "Skips the definitions, explains how and why",
    sample: "Twice a month the Sun and Moon pull in line, and the tides run highest.",
    who: "people who have met the subject before",
    write: [
      "Do not define what anyone who has met the subject knows. Explain the less common terms once.",
      "Spend the time on how it works, why it is so, and what follows from it.",
      "Back each claim with a case or a figure, and say what it shows.",
    ],
    holds: 3,
    much: "Three or four points, each a whole sentence that says how or why, not a label.",
    seek: {
      find: "pages that go past the introduction: university pages, technical explainers, case studies, figures",
      words: "statistics evidence",
      serves: ["students"],
      passes: ["children"],
    },
    shape: [
      "Go to how it works and why within the first points, with no part that only introduces the subject.",
      "Then cases that show it, set against each other. End on what follows from it.",
    ],
  },
  deep: {
    label: "Knows it well",
    hint: "Methods, numbers, limits and trade-offs",
    sample: "Spring range peaks a day or two after syzygy, because the ocean's response lags the forcing.",
    who: "people who study or work in the field and will question it",
    write: [
      "Use the field's own terms without defining them. No introduction to the subject and nothing a textbook's first chapter says.",
      "Give the mechanism, the method, the conditions a result holds under, and the figures with their units.",
      "Set approaches against each other on named terms, and say what each one costs.",
      "State the limits and what is still open: they will ask.",
    ],
    holds: 4,
    much: "Four or five points, each a whole sentence with its mechanism, condition or figure. A slide with two lines on it looks unprepared to them.",
    seek: {
      find: "what people in the field read: journal articles, reviews, preprints, standards, official documentation, technical reports, case studies with measurements. Use the field's own terms in every query, with words such as 'review', 'model', 'measurement', 'limitations'. Never look for introductions",
      words: "review study results limitations",
      serves: ["specialists", "students"],
      passes: ["children", "beginners"],
      papers: true,
    },
    shape: [
      "Build it as people in the field do: the exact problem and what is not settled about it, the mechanism or method in detail, the evidence with its conditions, the approaches set against each other, the limits and open questions.",
      "No part says what the subject is or why it matters in general. The question the talk answers is one somebody in the field would argue over, not one a textbook answers.",
      "Named cases, models, methods and measured values carry the points. A comparison with everyday life carries none.",
    ],
  },
  decide: {
    label: "Here to decide",
    hint: "What it means, what it costs, what to do",
    sample: "Tides can be forecast years ahead, so their power is easy to plan for. Building for it is the costly part.",
    who: "managers, a panel, clients or investors who have to choose or approve something",
    write: [
      "Lead with what it means for them: what to do, what it brings, what it costs, what could go wrong.",
      "Every claim answers \"so what?\". Leave out how it works, except where the decision turns on it.",
      "Figures are money, time, risk, share or growth, each with what it is compared with. Never make one up.",
      "Plain business words, no slogans. End on the decision that is asked for and the next step.",
    ],
    holds: 3,
    much: "Three or four points: what it means, what it costs or brings, what to do. Each a short sentence with its figure where the notes give one.",
    seek: {
      find: "what a decision needs: costs, prices, returns, risks, rules that apply, how long it takes, and what happened to others who did it",
      words: "cost benefit risk case study",
      serves: ["deciders", "students", "specialists"],
      passes: ["children"],
    },
    shape: [
      "Build it as a case: what has to be decided and why now, the choices, what each costs and brings, what could go wrong, what others found, what to do and the next step.",
      "The answer is a recommendation and it comes early. How the thing works is at most one point.",
    ],
  },
};

export const LEVEL_KEYS = Object.keys(LEVELS);
export const isLevel = (v) => Object.hasOwn(LEVELS, v ?? "");

/** The level as a writing step is told it, or nothing when none was chosen. */
export function levelNote(level, { about = "It" } = {}) {
  const l = isLevel(level) ? LEVELS[level] : null;
  if (!l) return "";
  return [`WHO IT IS PITCHED AT: ${l.who}. ${about} is written for them, whatever else is said about style:`, ...l.write.map((w) => `- ${w}`)].join("\n");
}

/** The order a talk for this level is built in, which a plan follows before any general rule of order. */
export const shapeNote = (level) => (isLevel(level) ? ["HOW A TALK FOR THEM IS BUILT. This comes before any other rule about order:", ...LEVELS[level].shape.map((s) => `- ${s}`)].join("\n") : "");

/** What a search for this level looks for, as the one who writes the queries is told it. */
export const seekNote = (level) => (isLevel(level) ? `The talk is for ${LEVELS[level].who}. Search for ${LEVELS[level].seek.find}.` : "");
export const seekWords = (level) => (isLevel(level) ? LEVELS[level].seek.words : "statistics evidence");
export const wantsPapers = (level) => Boolean(LEVELS[level]?.seek.papers);

export const WRITTEN_FOR = { children: "children, families or primary school", beginners: "newcomers, school pupils or the general public", students: "university students or people who know the basics", specialists: "people who work or research in the field", deciders: "managers, buyers or officials who decide" };
const FEWEST_PAGES = 4;

/**
 * Pages set down by whom they were written for: those that serve this level
 * first, and those written for quite other people left out, unless hardly
 * anything would remain. `of` gives a page's readers, or nothing if unknown.
 */
export function pagesForLevel(pages, level, of) {
  if (!isLevel(level)) return { kept: pages, aside: [] };
  const { serves, passes } = LEVELS[level].seek, rank = (p) => { const at = serves.indexOf(of(p)); return at < 0 ? serves.length : at; };
  const fit = pages.filter((p) => !passes.includes(of(p))).sort((a, b) => rank(a) - rank(b)), rest = pages.filter((p) => passes.includes(of(p))).sort((a, b) => passes.indexOf(of(b)) - passes.indexOf(of(a)));
  const spare = Math.max(0, Math.min(rest.length, FEWEST_PAGES - fit.length));
  return { kept: [...fit, ...rest.slice(0, spare)], aside: rest.slice(spare) };
}

/** How many facts a point is to be proved by for this level. */
export const factsWanted = (level) => LEVELS[level]?.holds ?? 3;

/** How much one slide is to say, as its writer is told it. */
export const amountNote = (level) => `HOW MUCH THIS SLIDE SAYS: ${isLevel(level) ? LEVELS[level].much : "Three or four points, each a whole sentence."} Only what the facts bear out: never pad it to reach the number.`;

const CHILD = /\b(?:kids?|child(?:ren)?|toddlers?|kindergarten|pre-?school|primary school|elementary|(?:grade|class|std\.?|standard)\s*(?:[1-7]|one|two|three|four|five|six|seven|i{1,3}|iv|vi{0,2})\b|(?:[1-7](?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh)[\s-]*(?:graders?|grade|standard|class)|(?:[4-9]|1[0-2])[\s-]*(?:year|yr)s?[\s-]*olds?)\b/i;
const DECIDER = /\b(?:board|investors?|clients?|customers?|stakeholders?|managers?|management|executives?|leadership|c-?suite|ceo|cto|cfo|directors?|pitch(?:ing)?|sponsors?|company|proposal)\b/i;
const EXPERT = /\b(?:final[\s-]year|capstone|dissertation|thesis|viva|m\.?\s?tech|ph\.?\s?d|post-?graduates?|masters?|researchers?|research (?:group|scholars?)|conference|examiners?|professors?|faculty|experts?|specialists?|engineers|doctors|[78]th sem(?:ester)?|(?:be|b\.?\s?tech) project)\b/i;
const NOVICE = /\b(?:beginners?|newcomers?|general (?:public|audience)|non-?(?:technical|experts?)|laym[ae]n|laypeople|parents|villagers|awareness|(?:for|to) (?:everyone|anyone)|never heard|(?:8|9|10|11|12)th(?:[\s-]*(?:graders?|grade|standard|class))?|high school|secondary school|teenagers?|introduction to)\b/i;

/** What a person's words say of the level, when they say it plainly. */
export function levelSaid(words) {
  const text = String(words ?? "");
  if (CHILD.test(text)) return "curious";
  if (NOVICE.test(text)) return "new";
  if (EXPERT.test(text)) return "deep";
  if (DECIDER.test(text)) return "decide";
  return null;
}

const syllables = (word) => {
  const w = word.toLowerCase().replace(/[^a-z]/g, "").replace(/(?:[^laeiouy]es|[^laeiouyt]ed|[^laeiouy]e)$/, (m) => m[0]).replace(/^y/, "");
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) ?? []).length);
};

/** The school year a text reads at (Flesch and Kincaid), or null when it is too short to tell. */
export function readingGrade(texts) {
  const lines = [texts].flat().map((t) => String(t ?? "").trim()).filter(Boolean);
  const sentences = lines.flatMap((l) => l.split(/[.!?]+(?:\s|$)|;\s/)).map((s) => s.match(/[A-Za-z][A-Za-z'’-]*/g) ?? []).filter((w) => w.length);
  const words = sentences.flat();
  if (words.length < 12) return null;
  return 0.39 * (words.length / sentences.length) + 11.8 * (words.reduce((n, w) => n + syllables(w), 0) / words.length) - 15.59;
}

const HARD_SYLLABLES = 4;
const EVERYDAY = new Set(["electricity", "refrigerator", "refrigerators", "university", "imagination", "hippopotamus"]);

/**
 * Whether a text reads harder than its level bears: what to tell its writer,
 * or null. `subject` holds the words that cannot be avoided. A little over is
 * let pass: the measure is rough on short lines.
 */
export function tooHard(texts, level, subject = "") {
  const cap = LEVELS[level]?.grade;
  if (!cap) return null;
  const known = new Set((String(subject).toLowerCase().match(/[a-z]+/g) ?? []));
  const own = [texts].flat().map((t) => String(t ?? "").replace(/[A-Za-z]+/g, (w) => (known.has(w.toLowerCase()) ? "thing" : w)));
  const grade = readingGrade(own), long = [...new Set(own.join(" ").toLowerCase().match(/[a-z]{4,}/g) ?? [])].filter((w) => syllables(w) >= HARD_SYLLABLES);
  // One term of art is enough to lose a child, however short the lines around it.
  const term = level === "curious" && long.some((w) => syllables(w) > HARD_SYLLABLES && !EVERYDAY.has(w));
  // Nor does an easy slide make up for one line nobody in the room can follow.
  const line = own.find((t) => (t.match(/[A-Za-z]+/g) ?? []).length >= 12 && readingGrade(t) > cap + 4);
  if (!term && !line && (grade === null || grade <= cap + 2)) return null;
  const words = long.sort((a, b) => syllables(b) - syllables(a)).slice(0, 6);
  return `it is too hard for ${LEVELS[level].who}: use shorter sentences and everyday words${words.length ? `, and say these another way: ${words.join(", ")}` : ""}`;
}
