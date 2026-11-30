// A deck title the model had to shorten never trails off on a word that
// only leads into what was cut ("…Why They Matter for").
import { test } from "node:test";
import assert from "node:assert/strict";
import { tidyTitle, planDeck } from "../src/ai/generate.js";

test("a title ending on a dangling word stops cleanly instead", () => {
  assert.equal(tidyTitle("How Solid‑State Batteries Work & Why They Matter for"), "How Solid‑State Batteries Work & Why They Matter");
  assert.equal(tidyTitle("Green hydrogen and the cost of"), "Green hydrogen and the cost");
  assert.equal(tidyTitle("Batteries: chemistry, cost and"), "Batteries: chemistry, cost");
  assert.equal(tidyTitle("Grid storage —"), "Grid storage");
});

test("a complete title is left as it is", () => {
  assert.equal(tidyTitle("Why solid-state batteries matter"), "Why solid-state batteries matter");
  assert.equal(tidyTitle("Made for"), "Made", "a two-word title still loses its dangling word");
  assert.equal(tidyTitle("For"), "For", "but a one-word title is never emptied");
  assert.equal(tidyTitle(""), "");
});

test("planDeck applies it to the plan the model returned", async () => {
  const chat = async () => ({
    model: "stub",
    evalCount: 1,
    data: {
      title: "How Solid‑State Batteries Work & Why They Matter for",
      subtitle: "Electric Vehicles",
      sections: ["One"],
      slides: [
        { type: "title", purpose: "Open the deck.", section: 0 },
        { type: "bullets", purpose: "Explain the mechanism.", section: 0 },
        { type: "bullets", purpose: "Explain the safety gain.", section: 0 },
        { type: "closing", purpose: "Close.", section: 0 },
      ],
    },
  });
  const { plan } = await planDeck({ brief: "How solid-state batteries work", theme: "warm-humanist", maxSlides: 3, chat });
  assert.equal(plan.title, "How Solid‑State Batteries Work & Why They Matter");
  assert.equal(plan.subtitle, "Electric Vehicles");
});
