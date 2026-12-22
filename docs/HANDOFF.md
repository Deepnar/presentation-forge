# Handoff — 2026-12-22

Branch `v2`, pushed to `origin/v2`; never merged to `main` without the owner.
Work follows the **Finish line** at the top of
[ROADMAP.md](ROADMAP.md#finish-line). Earlier handoffs are in Git history.

## Where things stand

- **Decks.** Every slide type converts to the editor, and the text-fit task is
  finished (roadmap F5 has the numbers). On OpenRouter's Nemotron 3.5
  Lightning a topic becomes an editable deck in under three minutes, from
  sources that are about the topic. The best real one is in
  `out/openrouter/r1-decks`.
- **Workspace.** Rebuilt on 2026-12-22 (roadmap F5/F6): every way to start,
  projects as slides, one menu each, one entry per project.
- **Identity.** It will be replaced, **last**. The owner finds the site looks
  like every other generated site; [the review](design/identity-review.md)
  agrees and proposes a direction, not yet approved. Until then build plain:
  square slide edges, small radii, hairlines, no pills, no card shadows,
  `variant="ink"`.

## Next, in the owner's order

**Internals first, the front end after** (owner, 2026-12-22). Both lists are
in the roadmap under *Internals, then the front end*. Do not restyle screens
until the internals are done.

Items 1 and 2 are done but for one more real report (roadmap R1, *Run 3*,
lists what is open). The next session:

1. **If the owner says merge:** the three checks in roadmap **M1** (full test
   run in a quiet window, Docker image build, click-through), then a
   fast-forward of `main`. Offer this first; it is best done before item 3.
2. One whole real run on the current code: outline, deck, then its report
   (about 45 calls), read as pages. No deck has been written from the new
   outlines yet, and the bridges project keeps invented sources from before
   the citation fix. `out/openrouter/r3-decks` holds research to start from.
3. Item 3, **one home for a deck**.

## Running the model

The OpenRouter key is in `.env` (free models, 1,000 calls a day; the owner is
fine with about 100 calls a day on free models, past the sandbox account's
180,000-token limit too). Free hosts may keep prompts, so harmless topics only. Local inference needs the owner's
word that the GPU is free.

```bash
out/openrouter/run.sh <checkout> <decks dir> generate <slug>
node out/r1/sheet2.mjs <deck.yaml> <theme> <out.png>
# With FORGE_CONFIG_DIR, FORGE_DB_PATH and FORGE_DECKS_DIR set to out/sandbox:
node out/r1/psheet.mjs <projectId> <out.png>          # a project's slides
node out/r1/pexp.mjs <projectId> <out.pptx>           # its export
node --env-file=.env out/r1/rep.mjs <projectId>       # its report, each section judged
node --env-file=.env out/r1/plan.mjs <deckDir> 16     # an outline from kept research, 1-2 calls
node out/r1/scriptdoc.mjs <projectId> <dir>           # its script as Word, no model
```

## Working here

- The owner runs other heavy work on this machine: explicit file lists,
  `nice`, browser suites one at a time.
- The owner wants this finished quickly, several steps a session.
- When a value only the owner has is needed (SMTP, domain, a key), open the
  page in the browser pane and walk them through it.
- Sandbox projects: `p-c0c8aedd54b83b200504c327` (bridges, 24 slides, the one
  used for R1), `p-304801890f356c9f861dac99` (imported, slides detached)
  and `p-33ddd3f460e2f54f4087a3b1` (generated, has an intent).
- The linkedom harness stubs a slide's on-screen size on the `<svg>`, and
  every commit redraws it: a second gesture needs the stub again.
