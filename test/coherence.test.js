import { test } from "node:test";
import assert from "node:assert/strict";
import { strayLines, coherenceReview, coherencePass, digestSlide, buildFixInstruction, nearDuplicateHeadlines, repetitionFindings, coherenceFindings, keepOutline, distinctDividers, sameSlide, timesRepeated, withoutEchoes, withoutSchemaWords } from "../src/ai/coherence.js";

const DECK = {
  title: "First Impressions and Networking Behaviour Among College Students",
  sections: ["Bias, Face & Blind Spots"],
  slides: [
    { type: "title", headline: "First Impressions and Networking" },
    {
      type: "chart",
      section: 0,
      headline: "The Young Flight Attendant Is a Stereotype the Data No Longer Supports",
      standfirst: "Nearly half of U.S. flight attendants are 45 or older.",
      chart: { kind: "bar", categories: ["16-24", "45+"], series: [{ name: "Share", values: [4.9, 21.4] }], unit: "%" },
    },
    {
      type: "bullets",
      section: 0,
      headline: "Stereotypes shape your first impression before you speak",
      bullets: ["Bias arrives before the handshake.", "What you expect changes how you read the other person.", "A warm read of a stranger is a skill.", "Stereotypes close the door before it opens."],
    },
  ],
};

/** A fake model: the review call flags slide 2 (index 1), the fix turn
 *  rewrites it to tie the stereotype data to first impressions. Distinguishes
 *  the review prompt (asks to review coherence) from the ops prompt (carries
 *  the current deck state). */
function fakeChat(round) {
  return async ({ schema, messages }) => {
    const joined = messages.map((m) => m.content).join("\n");
    if (joined.includes("Review the deck's coherence")) {
      return round === 0
        ? {
            data: {
              findings: [{
                index: 1,
                kind: "topic",
                detail: "flight attendant demographics do not serve a first-impressions deck",
                fix: "re-frame the stereotype data as how expectations bias a first impression",
              }],
            },
          }
        : { data: { findings: [] } };
    }
    // The fix turn — rewrite slide 2 (index 1) to serve the deck's topic.
    return {
      data: {
        ops: [{
          op: "replace_slide",
          index: 1,
          slide: {
            type: "chart",
            section: 0,
            headline: "A stereotype about age bends a first meeting",
            standfirst: "A stereotype is a shortcut the mind applies in the first seconds of contact.",
            chart: { kind: "bar", categories: ["16-24", "45+"], series: [{ name: "Share", values: [4.9, 21.4] }], unit: "%" },
            aside: ["Age skews older; expectation, not evidence, shapes the first read."],
          },
        }],
      },
    };
  };
}

test("digestSlide renders a compact per-slide digest", () => {
  const s = DECK.slides[1];
  const d = digestSlide(s, 1);
  assert.ok(d.includes('[1] chart "The Young Flight Attendant'));
});

test("coherenceReview returns findings for a topically drifting slide", async () => {
  const findings = await coherenceReview({ deck: DECK, sections: DECK.sections, model: "mock", chat: fakeChat(0) });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].index, 1);
  assert.equal(findings[0].kind, "topic");
});

test("buildFixInstruction names the slide and the required reframe", () => {
  const instr = buildFixInstruction([{ index: 1, kind: "topic", detail: "drift", fix: "tie it to first impressions" }], DECK.sections);
  assert.ok(instr.includes("Slide 2"));
  assert.ok(instr.includes("topically disconnected"));
  assert.ok(instr.includes("tie it to first impressions"));
});

test("coherencePass rewrites a flagged slide and converges on round two", async () => {
  const r = await coherencePass({ deck: DECK, sections: DECK.sections, model: "mock", chat: fakeChat(0) });
  assert.ok(r.findings.length >= 1, "found the drift");
  // The fix turn replaced slide 2's headline to serve the deck's topic.
  const fixed = r.deck.slides.find((s) => s.type === "chart");
  assert.ok(fixed.headline.includes("A stereotype about age"), "headline re-framed to the deck's topic");
  assert.equal(r.problems.length, 0);
});

test("coherencePass leaves a coherent deck untouched", async () => {
  const clean = { ...DECK, slides: [DECK.slides[0], DECK.slides[2]] };
  const chat = async ({ messages }) => {
    const isReview = messages[1]?.content?.includes("Review the deck's coherence");
    return isReview ? { data: { findings: [] } } : { data: { ops: [] } };
  };
  const r = await coherencePass({ deck: clean, sections: DECK.sections, model: "mock", chat });
  assert.equal(r.findings.length, 0);
  assert.equal(r.deck.slides.length, 2);
});

/* -------------------------------------------------- repetition, computed */

/**
 * The coherence pass asked a model about topical drift and about data with no
 * point, and never about repetition — so three slides of the V2G deck each
 * saying a version of "Scaling V2G Requires Cross-Sector Collaboration" went
 * through untouched.
 *
 * It is also the one of the three a reviewer model is worst at: deciding
 * whether slide 21 restates slide 18 means holding the whole deck in view, and
 * the reviewer sees a digest. So it is computed.
 */

const slide = (type, headline) => ({ type, headline });

test("a content slide restating its own section divider is caught", async () => {
  // The real case: slide 18 is the section, slide 21 repeats it verbatim.
  const deck = { slides: [
    slide("title", "Vehicle-to-Grid"),
    slide("section", "Scaling V2G Requires Cross-Sector Collaboration"),
    slide("flow", "Scale Isolated Tests Into A Nationwide Network"),
    slide("framework", "Scaling V2G Requires Cross-Sector Collaboration"),
  ] };
  const found = repetitionFindings(deck);
  assert.equal(found.length, 1);
  assert.equal(found[0].index, 3, "the CONTENT slide is the one at fault");
  assert.equal(found[0].kind, "repetition");
  assert.match(found[0].detail, /repeats slide 2/);
});

test("structure is compared but never rewritten", async () => {
  // A section and a chapter card echoing the part's name is them doing their
  // job. Excluding dividers from the comparison entirely would have hidden the
  // test above, so they are compared and then filtered out of the findings.
  const deck = { slides: [
    slide("section", "Scaling And Collaboration"),
    slide("chapter", "Scaling And Collaboration"),
    slide("closing", "Scaling And Collaboration"),
  ] };
  assert.deepEqual(repetitionFindings(deck), []);
});

test("it matches what two headlines say, not how they spell it", async () => {
  // Raw tokens share three of seven here — under any threshold worth setting.
  const deck = { slides: [
    slide("bullets", "Scaling V2G Requires Cross-Sector Collaboration"),
    slide("bullets", "Cross-Sector Collaboration Is Required To Scale V2G"),
  ] };
  assert.equal(repetitionFindings(deck).length, 1);
});

test("slides making different points are left alone", async () => {
  const deck = { slides: [
    slide("bullets", "Depot Revenue Is Measurable Today"),
    slide("chart", "Tariff Design Decides The Spread"),
    slide("bullets", "Battery Degradation Stays Inside Warranty"),
    slide("callout", "Commissioning Took Eleven Weeks"),
  ] };
  assert.deepEqual(nearDuplicateHeadlines(deck.slides), []);
});

test("the deck's own title is not a duplicate of its parts", async () => {
  const deck = { slides: [
    slide("title", "Vehicle-to-Grid Integration"),
    slide("agenda", "Vehicle-to-Grid Integration"),
    slide("bullets", "Vehicle-to-Grid Integration In Practice"),
  ] };
  assert.deepEqual(repetitionFindings(deck), []);
});

test("only the first of a run survives; the rest are rewritten", async () => {
  const deck = { slides: [
    slide("bullets", "Scaling Requires Cross-Sector Collaboration"),
    slide("bullets", "Cross-Sector Collaboration Is Required For Scaling"),
    slide("bullets", "Scaling Requires Collaboration Across Sectors"),
  ] };
  const found = repetitionFindings(deck);
  assert.deepEqual(found.map((f) => f.index), [1, 2], "the first states the point and stays");
});

test("the fix instruction tells a repeat to make a different point", async () => {
  const msg = buildFixInstruction(
    [{ index: 4, kind: "repetition", detail: "x repeats slide 2", fix: "Advance the argument." }],
    [],
  );
  assert.match(msg, /Slide 5/);
  assert.match(msg, /repeats another slide/);
  assert.match(msg, /DIFFERENT point, not the same one/);
});

test("computed repetition does not double up on a slide the reviewer flagged", async () => {
  // One instruction per slide, or the rewrite is told two different things
  // about the same slide in the same breath.
  const deck = { slides: [
    slide("bullets", "Scaling Requires Cross-Sector Collaboration"),
    slide("bullets", "Cross-Sector Collaboration Enables Scaling"),
  ] };
  const chat = async () => ({ data: { findings: [{ index: 1, kind: "topic", detail: "off topic" }] } });
  const found = await coherenceFindings({ deck, chat });
  assert.equal(found.filter((f) => f.index === 1).length, 1);
  assert.equal(found[0].kind, "topic", "the reviewer's own finding wins");
});

test("a source-map slide is never a coherence finding, even when flagged", async () => {
  const deck = { slides: [
    slide("bullets", "Scaling Requires Cross-Sector Collaboration"),
    { type: "references", headline: "References", items: ["A source (example.com) — used on slide 1"] },
  ] };
  const chat = async () => ({ data: { findings: [{ index: 1, kind: "topic", detail: "data without a point" }] } });
  const found = await coherenceFindings({ deck, chat });
  assert.ok(!found.some((f) => f.index === 1), "the source map survives review verbatim");
});

test("the review rewords what it flagged and never removes, moves or touches the rest", () => {
  const before = { title: "D", slides: [{ type: "section", headline: "Part", section: 0 }, { type: "bullets", headline: "Off topic", section: 1 }, { type: "bullets", headline: "Fine", section: 1 }] };
  const flagged = new Set([1]);
  const reworded = { title: "Renamed", slides: [before.slides[0], { type: "bullets", headline: "On topic", section: 4, presenter: "Dr. Nobody" }, { ...before.slides[2], headline: "Also changed" }] };
  const kept = keepOutline(before, reworded, flagged);
  assert.deepEqual(kept.slides.map((s) => s.headline), ["Part", "On topic", "Fine"]);
  assert.equal(kept.slides[1].section, 1);
  assert.equal(kept.title, "D");
  assert.equal("presenter" in kept.slides[1], false, "a rewrite names nobody");
  assert.deepEqual(keepOutline(before, { slides: [before.slides[0], { type: "cards", headline: "On topic" }, before.slides[2]] }, flagged).slides, before.slides, "a rewrite of another type is not used");
  assert.equal(keepOutline(before, { slides: before.slides.slice(1) }, flagged), null, "a slide was deleted");
  assert.equal(keepOutline(before, { slides: [before.slides[1], before.slides[0], before.slides[2]] }, flagged), null, "two slides swapped");
});

test("a new headline over the old text is used only when it suits that text", () => {
  const points = ["Higher temperatures raise air-conditioning demand.", "More demand strains electricity grids."];
  const before = { slides: [{ type: "bullets", headline: "Rising temperatures strain the grid through air-conditioning demand", bullets: points }] };
  const after = (headline, bullets = points) => ({ slides: [{ type: "bullets", headline, bullets }] });
  const said = (a) => keepOutline(before, a, new Set([0])).slides[0].headline;
  assert.match(said(after("Urban heat drives preventable mortality")), /^Rising/);
  assert.match(said(after("Air-conditioning demand in higher temperatures strains electricity grids")), /^Air-con/);
  assert.match(said(after("Urban heat drives preventable mortality", ["Heat deaths rose by a third."])), /^Urban/, "with text of its own it stands");
});

test("a rewrite that says another slide again is not used", () => {
  const constrained = { type: "bullets", headline: "Pumped hydro is mature but tied to its geography", bullets: ["Eight years pass before a site opens.", "Flooded valleys harm river ecosystems.", "Turbines answer within minutes."] };
  const costs = { type: "bullets", headline: "Building one costs a great deal", bullets: ["Dams and tunnels need heavy civil works.", "Investors wait a decade for returns."] };
  const before = { slides: [constrained, costs] };
  const used = (next) => keepOutline(before, { slides: [constrained, next] }, new Set([1])).slides[1];
  assert.equal(used({ ...constrained }), costs, "the other slide written out again");
  assert.equal(used({ ...constrained, headline: "What building one costs" }), costs, "its text under another headline");
  const own = { type: "bullets", headline: "Money goes in long before power comes out", bullets: ["Tunnels and dams are paid for first.", "Returns follow over fifty years."] };
  assert.deepEqual(used(own), own);
  assert.equal(sameSlide({ type: "closing", headline: "Pumped hydro is mature but tied to its geography" }, constrained), false, "a closing may say it again");
});

test("a line under the title and a card that an earlier slide showed are not shown again", async () => {
  const listed = { title: "Know who will be there", body: "Most event pages list speakers, companies and panelists." };
  const same = "The survey found that most students feel intimidated at employer events.";
  const cards = (headline, list) => ({ type: "cards", section: 0, headline, standfirst: same, cards: list });
  const deck = { title: "Networking for students", theme: "warm-humanist", sections: ["Events"], slides: [
    { type: "title", headline: "Networking for students" },
    cards("Research the guests before you go", [listed, { title: "Pick three names", body: "Three is as many as one evening has room for." }]),
    cards("A goal keeps an evening short", [{ title: "Write one sentence", body: "It says what would make the evening worth it." }, listed, { title: "Leave when it is met", body: "Staying longer rarely adds a contact." }]),
    cards("Follow up while they remember you", [{ title: "Write the next day", body: "A name is still a face after one night." }, listed]),
  ] };
  const [, first, second, third] = (await withoutEchoes(deck)).slides;
  assert.equal(first.standfirst, same);
  assert.equal(second.standfirst, undefined);
  assert.deepEqual(second.cards.map((c) => c.title), ["Write one sentence", "Leave when it is met"]);
  assert.equal(third.cards.length, 2, "two cards are the fewest a slide can have");
});

test("a divider that repeats the slide after it gives its part's name instead", () => {
  const deck = { sections: ["Causes", "Health"], slides: [
    { type: "section", section: 0, headline: "Root Causes of Urban Heat" }, { type: "bullets", section: 0, headline: "Root causes of urban heat" },
    { type: "section", section: 1, headline: "Heat harms the old first" }, { type: "bullets", section: 1, headline: "Hospitals fill in May" },
  ] };
  assert.deepEqual(distinctDividers(deck).slides.map((s) => s.headline), ["Causes", "Root causes of urban heat", "Heat harms the old first", "Hospitals fill in May"]);
});

test("rewrites that settle on the same lines are not both used", async () => {
  const slides = [
    { type: "bullets", section: 0, headline: "Open questions start a conversation", bullets: ["People enjoy speaking about their work", "A yes or no answer ends the exchange", "Curiosity is remembered longer than a pitch"] },
    { type: "bullets", section: 0, headline: "Listening keeps it going", bullets: ["Repeating a detail proves attention", "Silence gives the other person room", "Phones on the table cut talks short"] },
  ];
  const deck = { ...DECK, sections: DECK.sections, slides };
  const same = ["Ask what project they are working on right now", "Ask how they first got started in this field", "Ask what impact they are hoping to make"];
  let round = 0;
  const chat = async ({ messages }) => {
    const text = messages.map((m) => m.content).join("\n");
    if (text.includes("Review the deck's coherence")) return { data: { findings: round++ ? [] : [0, 1].map((index) => ({ index, kind: "break", detail: `slide ${index} does not follow`, fix: "lead on from the slide before" })) } };
    return { data: { ops: [0, 1].map((index) => ({ op: "replace_slide", index, slide: { ...slides[index], bullets: same } })) } };
  };
  const out = await coherencePass({ deck, sections: DECK.sections, model: "mock", chat });
  assert.ok(timesRepeated(out.deck.slides) <= timesRepeated(slides), "the deck repeats itself no more than before");
  assert.deepEqual(out.deck.slides.map((s) => s.bullets[0] === same[0]), [true, false], "the first of the two is used");
});

test("the words that describe a field never reach the slide", async () => {
  const out = await withoutSchemaWords({ type: "bullets", headline: "Pitch", meta: { title: "Pitch" }, notes: "Pause here.\n\nSpeaker notes; never rendered on the slide",
    speaker_note: "A note rendered on the slide itself, in a thin bar above the chrome footer. For speaker instructions the audience may read. Only drawn on standard content-box slides." });
  assert.deepEqual(out, { type: "bullets", headline: "Pitch", notes: "Pause here." });
});

test("a sentence under the headline that is another slide's headline goes", async () => {
  const slide = (headline, standfirst, bullets) => ({ type: "bullets", section: 0, headline, ...(standfirst ? { standfirst } : {}), bullets });
  const deck = { ...DECK, slides: [slide("Shift the focus to the other person early", "", ["Ask one question", "Then wait", "Listen fully"]), slide("Common ground builds trust", "Shift the focus to the other person early on", ["Shared courses", "Shared friends", "Shared events"])] };
  const out = await withoutEchoes(deck);
  assert.equal(out.slides[1].standfirst, undefined);
});

test("orders to the writer and a line said twice are not shown", async () => {
  const betz = { type: "bullets", headline: "The Betz limit", bullets: ["At most 59 percent of the energy can be taken.", "A turbine in open water takes less.", "Include speaker note field for each bullet.", "Include speaker note field for each bullet."] };
  assert.deepEqual(strayLines(betz), ["Include speaker note field for each bullet."]);
  const { slides: [kept] } = await withoutEchoes({ title: "Tides", slides: [betz] });
  assert.deepEqual(kept.bullets, betz.bullets.slice(0, 2));
  assert.deepEqual(strayLines({ type: "bullets", headline: "Good slides", bullets: ["Keep bullets short.", "Rehearse with your speaker notes."] }), []);
});

test("a list that only repeats the sentences above it is not shown under them", async () => {
  const points = ["Heat waves cause more deaths each year than floods or tornadoes combined.", "People with asthma face a higher risk of severe attacks."];
  const { slides: [slide] } = await withoutEchoes({ title: "Heat", slides: [{ type: "takeaway", headline: "Heat kills quietly", body: points.join(" "), points }] });
  assert.equal(slide.points, undefined);
  assert.equal(slide.body, points.join(" "));
});
