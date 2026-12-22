# Handoff — 2026-12-22

V2 was merged into `main` on 2026-12-22 (roadmap M1). Work on `main`; a large
job gets a short branch and a pull request. The `v2` branch is retired.
Work follows the **Finish line** at the top of
[ROADMAP.md](ROADMAP.md#finish-line). Earlier handoffs are in Git history.

## Where things stand

- **Decks.** Every slide type converts to the editor, and the text-fit task is
  finished (roadmap F5 has the numbers). On OpenRouter's Nemotron 3.5
  Lightning a topic becomes an editable deck in under three minutes, from
  sources that are about the topic. Real ones are in
  `out/openrouter/r9-decks` (11 people, a slide each, asked for in words) and
  `doc-decks` (3 people, from a document). Both were written before the last
  fact checks of the day, and reading them is what led to those: r9 has a
  guessed solar chart and invented references, doc slide 4 is made up.
- **Workspace.** Rebuilt on 2026-12-22 (roadmap F5/F6): every way to start,
  projects as slides, one menu each, one entry per project.
- **Identity.** It will be replaced, **last**. The owner finds the site looks
  like every other generated site; [the review](design/identity-review.md)
  agrees and proposes a direction, not yet approved. Until then build plain:
  square slide edges, small radii, hairlines, no pills, no card shadows,
  `variant="ink"`.

## Next, in the owner's order

**Internals, then the front end, then speed, then the release** (owner,
2026-12-22). The lists are in the roadmap under *Internals, the front end,
speed, then the release*. Do not restyle screens
until the internals are done.

Items 1 and 2 are done but for one more real report (roadmap R1, *Run 3*,
lists what is open). The next session:

1. **One whole deck and its report** on the current code (about 60 calls),
   read as pages: `out/openrouter/run.sh $PWD <decks> report <slug> --generate`.
   The outline for 11 people was made again on the final code and was right;
   no slides have been written on it yet.
2. Item 3, **one home for a deck**, on its own branch: it deletes the old deck
   page.

Finish 1 before starting 2: the owner asked for leftovers first. A small one
beside it: the project card preview that failed once in CI (roadmap,
*Internals*, 7).

Any team and any length now comes out even (roadmap R1, *Any team, any
length*). "10 slides" means ten topic slides; the title, section and ending
slides are extra (owner, 2026-12-22).

## Running the model

The OpenRouter key is in `.env` (free models, 1,000 calls a day, shared with
another project of the owner's: leave it about 100). The count is at
`GET https://openrouter.ai/api/v1/key`, `free_model_daily_requests`. A deck with
research is about 45 calls. Free hosts may keep prompts, so harmless topics only. Local inference needs the owner's
word that the GPU is free.

```bash
out/openrouter/run.sh <checkout> <decks dir> generate <slug>
node out/r1/sheet2.mjs <deck.yaml> <theme> <out.png>
node out/r1/deckls.mjs <deck.yaml>                    # every slide's words and sources
node out/r1/splits.mjs                                # slides per person, every team shape, no model
node out/r1/figs2.mjs <deckDir>...                    # figures the notes do not give, no model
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
