// One slide of every kind, in words that say what goes where: what "add a
// slide" offers, compiled in the deck's own theme. The specimens beside this
// are written to fill a slide for the checks; these are written to be typed
// over, so they are short and name their own place.
export const STARTER_GROUPS = [
  { id: "open", name: "Open and close" },
  { id: "points", name: "Points" },
  { id: "compare", name: "Compare" },
  { id: "numbers", name: "Numbers" },
  { id: "steps", name: "Steps and time" },
  { id: "diagrams", name: "Diagrams" },
  { id: "pictures", name: "Pictures" },
  { id: "words", name: "Quotes and notes" },
  { id: "sources", name: "Terms and sources" },
];

const PICTURE = "__placeholder__";
const about = "One line about it.";

const OPEN = {
  title: { headline: "Presentation title", standfirst: "One line that says what it is about" },
  section: { headline: "Next part", standfirst: "What this part answers" },
  chapter: { headline: "Chapter title", standfirst: "What this chapter covers, in a sentence." },
  closing: { headline: "Thank you", body: "The one thing to remember." },
  agenda: { headline: "What we will cover", items: [{ title: "First topic", desc: about }, { title: "Second topic", desc: about }, { title: "Third topic", desc: about }, { title: "Fourth topic", desc: about }] },
  "team-grid": { headline: "The team", members: [{ name: "First person", role: "Role" }, { name: "Second person", role: "Role" }, { name: "Third person", role: "Role" }, { name: "Fourth person", role: "Role" }] },
  contact: { headline: "Get in touch", items: [{ label: "Email", value: "name@example.com" }, { label: "Office", value: "Room and building" }, { label: "Web", value: "example.com" }] },
};

const POINTS = {
  bullets: { headline: "Slide title", bullets: ["First point, as a short sentence", "Second point, as a short sentence", "Third point, as a short sentence", "Fourth point, as a short sentence"] },
  "numbered-list": { headline: "In this order", items: ["What comes first", "What comes second", "What comes third", "What comes last"] },
  checklist: { headline: "Checklist", items: [{ text: "Something already done", checked: true }, { text: "Something else already done", checked: true }, { text: "Something still to do", checked: false }, { text: "The last thing to do", checked: false }] },
  cards: { headline: "Four parts of it", cards: [{ title: "First part", body: about }, { title: "Second part", body: about }, { title: "Third part", body: about }, { title: "Fourth part", body: about }] },
  "feature-grid": { headline: "What it can do", items: [{ icon: "⚡", title: "First feature", body: about }, { icon: "🔒", title: "Second feature", body: about }, { icon: "🎨", title: "Third feature", body: about }, { icon: "📊", title: "Fourth feature", body: about }] },
  "icon-list": { headline: "Points with a sign each", items: [{ icon: "✓", text: "First point, as a short sentence" }, { icon: "◇", text: "Second point, as a short sentence" }, { icon: "✎", text: "Third point, as a short sentence" }, { icon: "⛭", text: "Fourth point, as a short sentence" }] },
  "grid-items": { headline: "At a glance", items: [{ label: "First label", value: "Value" }, { label: "Second label", value: "Value" }, { label: "Third label", value: "Value" }, { label: "Fourth label", value: "Value" }, { label: "Fifth label", value: "Value" }, { label: "Sixth label", value: "Value" }] },
  "stacked-list": { headline: "One after another", items: [{ tag: "Part 1", title: "First item", body: about }, { tag: "Part 2", title: "Second item", body: about }, { tag: "Part 3", title: "Third item", body: about }, { tag: "Part 4", title: "Fourth item", body: about }] },
};

const COMPARE = {
  compare: { headline: "Two options", left: { title: "Option A", body: about, points: ["A point for it", "Another point"] }, right: { title: "Option B", body: about, points: ["A point for it", "Another point"] }, verdict: "Which one to choose, and why." },
  "pros-cons": { headline: "For and against", pros: ["First point for", "Second point for", "Third point for"], cons: ["First point against", "Second point against", "Third point against"] },
  "before-after": { headline: "What changed", before: { title: "The old way", body: "How it was, in a sentence." }, after: { title: "The new way", body: "How it is now, in a sentence." } },
  vs: { headline: "One against the other", left: { title: "This one" }, right: { title: "That one" }, left_body: "What speaks for it, in a sentence.", right_body: "What speaks for it, in a sentence." },
  matrix: { headline: "Where each one falls", axes: { x: { label: "Effort", low: "Low effort", high: "High effort" }, y: { label: "Impact", low: "Low impact", high: "High impact" } }, quadrants: [{ title: "Do first", body: about }, { title: "Plan for", body: about }, { title: "Fit in", body: about }, { title: "Leave out", body: about }] },
  scorecard: { headline: "How they score", criteria: [{ label: "First criterion", weight: "40%" }, { label: "Second criterion", weight: "35%" }, { label: "Third criterion", weight: "25%" }], options: [{ name: "Option A", scores: [4, 5, 3] }, { name: "Option B", scores: [3, 3, 5] }, { name: "Option C", scores: [5, 4, 2] }] },
  "decision-matrix": { headline: "Making the choice", criteria: [{ label: "First criterion", weight: 3 }, { label: "Second criterion", weight: 2 }, { label: "Third criterion", weight: 1 }], options: [{ name: "Option A", scores: [4, 5, 3] }, { name: "Option B", scores: [3, 3, 5] }, { name: "Option C", scores: [5, 4, 2] }] },
};

const NUMBERS = {
  chart: { headline: "What the figures show", chart: { kind: "bar", categories: ["First", "Second", "Third", "Fourth", "Fifth"], series: [{ name: "Units", values: [3, 5, 4, 7, 9] }] } },
  table: { headline: "Table title", columns: ["Item", "Column A", "Column B"], rows: [["First row", "Text", "Text"], ["Second row", "Text", "Text"], ["Third row", "Text", "Text"]] },
  "data-table": { headline: "The figures", columns: [{ label: "Item" }, { label: "Year 1", align: "right" }, { label: "Year 2", align: "right" }], rows: [{ text: ["First row", "12", "18"] }, { text: ["Second row", "9", "11"] }, { text: ["Total", "21", "29"], highlight: true }] },
  "big-number": { headline: "One number that matters", value: "75%", label: "what the number counts", body: "Why it matters, in a sentence or two." },
  stats: { headline: "Three numbers", stats: [{ value: "12", label: "First figure", sub: "what it counts" }, { value: "48%", label: "Second figure", sub: "what it counts" }, { value: "3×", label: "Third figure", sub: "what it counts" }] },
  "kpi-dashboard": { headline: "Where things stand", kpis: [{ label: "First measure", value: "120", trend: "up", change: "+8%" }, { label: "Second measure", value: "64%", trend: "up", change: "+3%" }, { label: "Third measure", value: "9.2", trend: "down", change: "-1%" }, { label: "Fourth measure", value: "31", trend: "flat", change: "0" }] },
  "data-cards": { headline: "Figures, explained", cards: [{ value: "10×", label: "First figure", body: about }, { value: "99%", label: "Second figure", body: about }, { value: "300", label: "Third figure", body: about }] },
  "metric-comparison": { headline: "Then and now", left: { value: "40", label: "then" }, right: { value: "95", label: "now" }, delta: "+55", body: "What made the difference, in a sentence." },
  "progress-bars": { headline: "How far along", bars: [{ label: "First part", value: 90 }, { label: "Second part", value: 65 }, { label: "Third part", value: 40 }, { label: "Fourth part", value: 15 }] },
  "ranking-list": { headline: "In order", items: [{ rank: 1, label: "First place", detail: about, value: "9.4" }, { rank: 2, label: "Second place", detail: about, value: "8.1" }, { rank: 3, label: "Third place", detail: about, value: "7.7" }] },
  sparklines: { headline: "How each one moved", items: [{ label: "First measure", value: "42", values: [10, 20, 15, 40, 35, 42] }, { label: "Second measure", value: "68", values: [52, 55, 60, 58, 64, 68] }, { label: "Third measure", value: "71", values: [60, 62, 65, 68, 66, 71] }] },
};

const STEPS = {
  flow: { headline: "How it works", steps: [{ title: "First step", body: about }, { title: "Second step", body: about }, { title: "Third step", body: about }, { title: "Last step", body: about }] },
  pipeline: { headline: "From start to finish", stages: [{ title: "First stage", body: about, gate: "check" }, { title: "Second stage", body: about, gate: "check" }, { title: "Third stage", body: about, gate: "check" }] },
  funnel: { headline: "Fewer at every stage", stages: [{ label: "First stage", value: "100%" }, { label: "Second stage", value: "60%" }, { label: "Third stage", value: "25%" }, { label: "Last stage", value: "10%" }] },
  "branching-flow": { headline: "One question, two ways", steps: [{ title: "Start" }, { title: "Look at it" }], decision: "Is it ready?", branches: [{ label: "Yes", steps: [{ title: "Go on" }] }, { label: "No", steps: [{ title: "Fix it" }] }] },
  timeline: { headline: "How it went", events: [{ when: "First date", what: "What happened then." }, { when: "Second date", what: "What happened then." }, { when: "Third date", what: "What happened then." }, { when: "Today", what: "Where it stands." }] },
  chronology: { headline: "Year by year", events: [{ year: "2022", text: "What happened that year." }, { year: "2023", text: "What happened that year." }, { year: "2024", text: "What happened that year." }, { year: "2025", text: "What happened that year." }] },
  milestone: { headline: "Milestones", milestones: [{ when: "First date", title: "First milestone", body: about }, { when: "Second date", title: "Second milestone", body: about }, { when: "Third date", title: "Third milestone", body: about }] },
  roadmap: { headline: "What comes next", time_labels: ["Now", "Next", "Later"], phases: [{ label: "First track", items: [{ title: "Something to do" }, { title: "Something else" }] }, { label: "Second track", items: [{ title: "Something to do" }, { title: "Something else" }] }, { label: "Third track", items: [{ title: "Something to do" }] }] },
  journey: { headline: "How it feels along the way", stages: [{ label: "First stage", body: about, sentiment: "positive" }, { label: "Second stage", body: about, sentiment: "negative" }, { label: "Third stage", body: about, sentiment: "neutral" }, { label: "Last stage", body: about, sentiment: "positive" }] },
};

const DIAGRAMS = {
  diagram: { headline: "How the parts connect", nodes: [{ id: "a", label: "Start", body: "what goes in" }, { id: "b", label: "Middle", body: "what happens" }, { id: "c", label: "End", body: "what comes out" }], edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }] },
  dependencies: { headline: "What depends on what", nodes: [{ title: "The base", body: "comes first" }, { title: "Built on it", body: "comes second", depends_on: [0] }, { title: "Also built on it", body: "comes second", depends_on: [0] }, { title: "The result", body: "needs both", depends_on: [1, 2] }] },
  framework: { headline: "What it is made of", concept: { title: "The idea", body: "in the middle" }, elements: [{ title: "First part" }, { title: "Second part" }, { title: "Third part" }, { title: "Fourth part" }] },
  "layered-architecture": { headline: "Layer by layer", layers: [{ label: "Top layer", body: "what people see", items: ["Part", "Part"] }, { label: "Middle layer", body: "what does the work", items: ["Part", "Part"] }, { label: "Bottom layer", body: "what it stands on", items: ["Part", "Part"] }] },
  pyramid: { headline: "From the base up", levels: [{ label: "The base", body: "what the rest stands on" }, { label: "The middle", body: "what comes next" }, { label: "The top", body: "what it leads to" }] },
  venn: { headline: "What they share", sets: [{ label: "First group", items: ["Item", "Item"] }, { label: "Second group", items: ["Item", "Item"] }, { label: "Third group", items: ["Item", "Item"] }] },
  hierarchy: { headline: "Who answers to whom", root: { label: "The top" }, children: [{ label: "First branch", children: [{ label: "Part" }, { label: "Part" }] }, { label: "Second branch", children: [{ label: "Part" }, { label: "Part" }] }, { label: "Third branch", children: [{ label: "Part" }] }] },
  equation: { headline: "The formula", formula: "a² + b² = c²", body: "What it says, in a sentence.", variables: [{ symbol: "a", meaning: "the first side" }, { symbol: "b", meaning: "the second side" }, { symbol: "c", meaning: "the longest side" }] },
};

const PICTURES = {
  image: { headline: "What the picture shows", image: PICTURE, caption: "What it is and where it is from" },
  "image-text": { headline: "A picture and a point", image: PICTURE, body: ["What to see in it, in a sentence.", "Why it matters, in another."], caption: "Where it is from" },
  "illustrated-points": { headline: "Points beside a picture", image: PICTURE, points: ["First point, as a short sentence", "Second point, as a short sentence", "Third point, as a short sentence"], caption: "Where it is from" },
  "image-grid": { headline: "Four pictures", images: [{ src: PICTURE, caption: "First picture" }, { src: PICTURE, caption: "Second picture" }, { src: PICTURE, caption: "Third picture" }, { src: PICTURE, caption: "Fourth picture" }] },
  "hero-image": { headline: "One picture, one line", subtitle: "What it says about the topic", image: PICTURE },
  "side-by-side": { headline: "Two pictures, side by side", left: { image: PICTURE, title: "First picture", body: about }, right: { image: PICTURE, title: "Second picture", body: about } },
  "split-screen": { headline: "Two halves", left: PICTURE, right: PICTURE, left_caption: "On the left", right_caption: "On the right" },
};

const WORDS = {
  quote: { quote: "The words you want to quote, exactly as they were said.", attribution: "Who said it" },
  "pull-quote": { headline: "Worth repeating", quote: "The one line to remember.", attribution: "Where it is from" },
  testimonial: { headline: "In their words", quote: "What they said about it, exactly as they said it.", name: "Their name", role: "Who they are" },
  epigraph: { quote: "A short line to open with.", attribution: "Who wrote it", source: "Where" },
  takeaway: { headline: "What to remember", label: "Takeaway", body: "The whole talk in one sentence.", points: ["First reason", "Second reason", "Third reason"] },
  callout: { headline: "Worth a closer look", label: "Note", body: "The thing to notice, in a sentence or two." },
  emphasis: { headline: "The main idea", label: "Main idea", body: "One idea, said as plainly as you can." },
  warning: { headline: "Watch out for this", label: "Careful", body: "What goes wrong, and how to avoid it." },
  tip: { headline: "A useful tip", label: "Tip", body: "Something that makes it easier." },
};

const SOURCES = {
  definition: { headline: "What the word means", term: "The term", definition: "What it means, in plain words.", example: "An example of it." },
  glossary: { headline: "Words to know", entries: [{ term: "First term", definition: "What it means." }, { term: "Second term", definition: "What it means." }, { term: "Third term", definition: "What it means." }, { term: "Fourth term", definition: "What it means." }] },
  faq: { headline: "Questions people ask", items: [{ question: "First question?", answer: "A short answer." }, { question: "Second question?", answer: "A short answer." }, { question: "Third question?", answer: "A short answer." }] },
  references: { headline: "References", items: ["Author, title, year.", "Author, title, year.", "Author, title, year."] },
  bibliography: { headline: "What to read", entries: [{ citation: "Author (year). Title.", annotation: "What it is good for." }, { citation: "Author (year). Title.", annotation: "What it is good for." }, { citation: "Author (year). Title.", annotation: "What it is good for." }] },
  "data-source": { headline: "Where the numbers come from", sources: [{ name: "First source", url: "example.com/first", description: "What it was used for." }, { name: "Second source", url: "example.com/second", description: "What it was used for." }] },
  attribution: { headline: "Thanks to", items: [{ name: "First person", contribution: "What they did" }, { name: "Second person", contribution: "What they did" }, { name: "Third person", contribution: "What they did" }] },
};

const BY_GROUP = { open: OPEN, points: POINTS, compare: COMPARE, numbers: NUMBERS, steps: STEPS, diagrams: DIAGRAMS, pictures: PICTURES, words: WORDS, sources: SOURCES };

export const STARTERS = Object.entries(BY_GROUP).flatMap(([group, kinds]) => Object.entries(kinds).map(([type, slide]) => ({ type, group, slide: { type, ...slide } })));
