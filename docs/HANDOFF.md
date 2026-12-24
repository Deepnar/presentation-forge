# Handoff — 2026-12-23

V2 was merged into `main` on 2026-12-22 (roadmap M1). Work on `main`; a large
job gets a short branch and a pull request. The `v2` branch is retired.
Work follows the **Finish line** at the top of
[ROADMAP.md](ROADMAP.md#finish-line). Earlier handoffs are in Git history.

## Where things stand

- **Decks.** Every slide type converts to the editor and text fits. On
  OpenRouter's Nemotron 3.5 Lightning a topic becomes an editable deck in a few
  minutes. The latest real ones are named below; the last report from a real
  model is in `out/openrouter/r12-decks`.
- **One home.** A deck's address opens the editor and the old deck page is
  gone (roadmap, *Internals*, 3).
- **Running out.** A deck stopped by a limit, spent credit or a refused key
  says so, can be opened as it is, and is finished later from the same slide
  (roadmap, *Internals*, 4). Checked against a made-up provider, not a real
  one that ran out.
- **One AI connection.** An account connects one service with its own key, any
  provider by name or by address, picks from all the key's models, and
  everything runs on it (ARCHITECTURE, *The AI connection*). Only OpenRouter
  was tried for real.
- **Chat and Assistant.** A message about a finished deck opens the editor and
  becomes a proposal there. The Assistant can work on named slides or the whole
  presentation; how well, and where the free model is weak, is in the roadmap
  under F10.
- **My themes.** A person saves their own colours and fonts, by hand or from a
  PowerPoint, and chooses them for any deck; saved slide layouts work in every
  project (ARCHITECTURE, *My themes*). One real deck was made
  in a made-up PowerPoint's look, from the command line
  (`out/openrouter/r15-look`); a real college template was not tried.
- **Workspace.** Rebuilt on 2026-12-22 (roadmap F5/F6): every way to start,
  projects as slides, one menu each, one entry per project.
- **Identity.** It will be replaced, **last**. The owner finds the site looks
  like every other generated site; [the review](history/identity-review.md)
  agrees and proposes a direction, not yet approved. Until then build plain:
  hairlines, no card shadows, `variant="ink"`. Corners are the soft ones of the
  older screens (owner, 2026-12-23); the projects page and the editor still
  have sharp ones and change with the front end.

## Next, in the owner's order

**Internals, then the front end, then speed, then the release** (owner,
2026-12-22). The lists are in the roadmap under *Internals, the front end,
speed, then the release*. Do not restyle screens
until the internals are done.

**Tell the owner when the front end is about to start**; they have changes to
add to it (2026-12-23).

**F11** removed the old deck page's routes, the old chat turn and what nothing
used, and an audit of the 18 decks on this machine fixed what the app had done
to them (roadmap, item 12).

**One talk, not a pile of slides** (roadmap, *Internals*, 8) is
merged (pull request 10): the talk is thought through once, before the outline, and
deck, report and script are made from it. ARCHITECTURE, *The talk: thought
through once*, says how. Real decks made with it are in `out/openrouter`:
`s2-decks` (first impressions, researched, score 96), `s3-decks` (the same
brief, 79: the last review's rewrites copied each other, which is now refused)
and `g2-decks` (a made-up project report). **No deck was made with a real model
after that last fix**; make the first-impressions one again and read it. A report and a script were **not** made with a real
model on the new plan, only in tests.

**The chat that reads first** (roadmap, *Front end*, item 3) has its core, on
the branch `one-start`: ARCHITECTURE, *What was asked for, read once*. No screen
uses it yet and **no real model has read a message with it**; all AI testing was
put off to 2026-12-24 by the owner.

Pictures are lifted out of an uploaded document and offered in the frame that
asks for them (8b, same branch). The internals are then done, but for 8c (what
the drawn deck still shows): the repeated title, the false "before/after",
the small text on empty slides and the crowded points are fixed; card height
and where a short list stands are not. **The front end is next, and does not start before the owner has
been asked for their changes.**

The very last addition, after the release work, is a light and a dark version
of every theme (owner, 2026-12-23; roadmap, same section).

Work that had dropped out of sight is listed under *Release* in the same
roadmap section (2026-12-23), to be done before the release.

`v2-live-chrome-4f` failed once in CI because Chrome closed in the middle of a
test; the cause is not known. If it comes back, have `tools/chrome-shot.mjs`
report how Chrome exited. Two test servers can also pick the same port when
many suites run at once (`EADDRINUSE`, once on 2026-12-23); the test passes
alone.

Any team and any length now comes out even (roadmap R1, *Any team, any
length*). "10 slides" means ten topic slides; the title, section and ending
slides are extra (owner, 2026-12-22).

## Running the model

The OpenRouter key is in `.env` (free models, 1,000 calls a day, shared with
another project of the owner's: leave it 200). The count is at
`GET https://openrouter.ai/api/v1/key`, `free_model_daily_requests`. A deck with
research is 60 to 100 calls. Free hosts may keep prompts, so harmless topics only. Local inference needs the owner's
word that the GPU is free.

```bash
out/openrouter/both.sh <decks dir> "<topic>" --research --mode solo   # plans, then writes
node --env-file=.env out/openrouter/left.mjs           # free calls left today
node out/r1/redraw.mjs <deckDir> <theme> <out.png> [n,n]
node out/r1/sheet2.mjs <deck.yaml> <theme> <out.png>
node out/r1/deckls.mjs <deck.yaml>                    # every slide's words and sources
node out/r1/splits.mjs                                # slides per person, every team shape, no model
node out/r1/figs2.mjs <deckDir>...                    # figures the notes do not give, no model
node out/r1/oldaudit.mjs [decks dir]                  # every deck: fit, refusals, score; reads only
node out/r1/readdeck.mjs <deckDir> full               # a deck as its audience hears it
# With FORGE_CONFIG_DIR, FORGE_DB_PATH and FORGE_DECKS_DIR set to out/sandbox:
node out/r1/psheet.mjs <projectId> <out.png>          # a project's slides
node out/r1/pexp.mjs <projectId> <out.pptx>           # its export
node --env-file=.env out/r1/rep.mjs <projectId>       # its report, each section judged
node --env-file=.env out/r1/plan.mjs <deckDir> 16     # an outline from kept research, 1-2 calls
node out/r1/scriptdoc.mjs <projectId> <dir>           # its script as Word, no model
out/r1/deckturn.sh <log> <title part> deck "<request>"  # the Assistant on a copy of the sandbox, 1-3 calls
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
