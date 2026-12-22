# Handoff — 2026-12-22

Branch `v2`, pushed to `origin/v2`. Work follows the **Finish line** at the top
of [ROADMAP.md](ROADMAP.md#finish-line); the gated plan/review/evidence protocol
was removed today (see `AGENTS.md` → Development workflow).

## Where things stand

The V2 editor could not open a single real generated deck: the deck → project
converter refused academic identity, images, speaker notes, citations, decks
over today's length caps, and 24 of 74 slide types. F1 is making that converter
faithful, then landing every generation in the editor.

Done today (each with tests, pushed):

- **F0** process reset — protocol machinery, review records and 291 MB of
  committed test evidence removed; browser suites write to `out/evidence/`.
- **F1a** speaker notes — scene `notes`/`notesEdited`, `slide.setNotes` with
  undo, regeneration keeps human notes, native PPTX notes, notes panel under
  the editor canvas.
- **F1b** project assets — `v2_project_assets` (SQLite + Postgres), images
  referenced as `asset:<sha256>`, `POST /api/v2/projects/:id/assets` (bearer
  only), `GET /api/v2/assets/:hash` (owner-checked, cookie ok), inlined for
  export with real crop/letterbox; eight image slide types convert; captions draw.
- **F1c** academic identity — team/guide/course as editable title-slide text,
  banner and crest as locked chrome assets, presenter fallback restored,
  undeclared fields dropped and reported, length caps no longer refuse.
- **F1f** citations — deck `cites` become owner-private project sources and
  slide citations created atomically with the project.

2026-11-07: `flow` direction converts — a top-to-bottom flow compiles to a
numbered rail (`layoutHint.flowDirection: "down"`). Also fixed the editor's SVG
renderer placing middle/bottom-aligned text half a line high.

2026-11-08: content blocks carry an optional `icon` (emoji, drawn as text at
the top of its card); feature-grid icons convert. Unfilled `[image] …`
requests become empty image slots with the description as alt text; card
images (never drawn by the old layout) are dropped and reported. Card grids
now share height between rows instead of cards.

2026-11-09: `framework` converts to a radial hierarchy
(`layoutHint.arrangement: "radial"`): concept in a central ellipse, elements on
a ring with spokes, falling back to tiers if the ring would touch. `icon-list`
converts to icon-headed cards. Tiered hierarchy children share height by row.

2026-11-10: `layered-architecture` converts to a layered hierarchy
(`layoutHint.arrangement: "layers"`): full-width bands with accent edge, label,
text and aligned component pills. Across flows now size cards to their content
and centre a short row (they had each card at 1/n of the height).

2026-11-11: `diagram` converts to a graph hierarchy (slide `connections`,
`layoutHint.arrangement: "graph"`; radial diagrams use the radial
arrangement with authored links). `matrix` converts to card-grid
`quadrants` between slide `axes`; `roadmap` to card-grid `lanes` (block
`group` per phase, time labels as `axes.x.ticks`). Import refuses if an axis
label, lane name or link label is not drawn.

Later on 2026-11-11 (a long session): every slide type converts, and every
finished deck on disk imports (`npm run import-coverage -- --import`); over-long
text imports with `fitWarnings`. Context lines (section, standfirst, on-slide
note) no longer choose a slide's layout. Finished generations create their
editor project in `finalizeDeck` and the chat opens it. The editor can insert
pictures. The session cookie now covers `/api` and v2 project routes accept it
for reads only. **F1 is done** apart from F1g (show fit warnings, dense
content) and F1h (re-import a changed deck keeping edits).

## Checking the app in a browser

Use the `forge-sandbox` launch (`.claude/launch.json`): API 5374 / UI 5373
against `out/sandbox` — its own config, database and decks, so nothing touches
the real install. Create the owner account through `POST /api/auth/register`
and keep the generated credentials in `out/sandbox/credentials.txt`
(gitignored). Copy a deck into `out/sandbox/decks/<slug>` with `meta.owner`
set to that account and import it with
`POST /api/decks/<slug>/v2-project {"requestId":"browser-editor-v1"}`.

## Next

The owner set the order on 2026-11-11: **core before the front end** (see the
roadmap's finish-line decisions). No visual redesign until the core items are
done; editing behaviour that feels broken counts as core.

Landed 2026-11-14 (all pushed, each with tests and checked in the sandbox):

- **F4b** rotated elements drag, resize and snap in their own frame; text
  boxes and lines are selectable anywhere (Delete works). Left, small:
  lines in groups, equal-spacing guides.
- **F4c** Save as layout (slide menu) → **+ Slide ▾ → Your layouts**
  (`v2_project_layouts`, `layoutFromSlide`/`slideFromLayout`).
- **F8** files as project material the Assistant reads; a chart's data
  panel fills from a project CSV or pasted spreadsheet cells
  (`packages/editor/chart-table.js`). Left: a PPTX's look as a visual
  reference, the real-model check.
- **F3** **Layout ▾** in the toolbar: a compiled slide's other
  arrangements as thumbnails, applied as one undo; the Assistant's
  `change_layout` does the same through an approved `replace_slide`. The
  choice is kept on the scene (`layoutChoice`) and survives theme changes
  (`src/projects/slide-layouts.js`, `packages/compiler/layout-choice.js`).
  Left: several slides per proposal, the real-model check.

Also 2026-11-14: drag-to-select starts in the stage margin and outlines
what it will take; PRODUCTION.md §0 maps hosted (BYOK, provided model
"coming"), plugins (one MCP endpoint for ChatGPT, Claude, Gemini CLI,
local clients) and self-hosting. **F7 started**: the project report
backend (`src/projects/report.js`, generate/list/download/remove routes).

2026-11-16: the editor's Report section and Speaker notes → Write for all
slides landed (F7). Do not press either in the sandbox: it is local mode,
so they would start local model inference.

F7 is done in code (deck from report: Sections to slides…). From
2026-11-16 commits follow the owner's global `git-workflow` skill
(`~/.claude/skills`, linked from `~/.agents/skills`): `type: subject`,
bullet body, `Validated:` line, no AI attribution — AGENTS.md already
forbade the Co-Authored-By trailers earlier commits carried.

Also 2026-11-16: AGENTS.md is now the one guide (CLAUDE.md imports it);
ARCHITECTURE has a finish-line section; README's editor section is current.
F9 started: the image now ships `packages/` (it did not — V2 could not have
run in Docker); the image itself has not been built.

Later on 2026-11-16: F9b–F9d landed — hosted compose on Postgres with
`npm run projects:to-postgres`, projects proven to outlive their deck
directories, DEPLOY.md for V2 with the three setups. Postgres testing used a
throwaway `postgres:15-alpine` container on 127.0.0.1:55439, removed after;
the machine's other Postgres containers belong to other projects — leave
them alone.

Also 2026-11-16: F3's run-of-slides proposal (`followedBy`) and F4b's lines
in groups landed, with a fix for pasting any group. Checking the editor
through the pane: the slide thumbnails reuse element ids, so scope queries
to `[role=application]` or they hit the rail.

Later still: equal-spacing snaps (F4b done) and Theme → Use a PowerPoint's
look (F8 done in code). The pane's screenshots sometimes come back at the
wrong scale or stale; read the canvas DOM (`[role=application]`) when they
do.

Also: a text box that hugs its text now shrinks back when widened again
(owner's defect); F5 gained hideable notes, a bottom slide rail and
dragging an object onto another slide's thumbnail. `.dockerignore` is a
whitelist and lacked `packages/` — fixed, and the image test checks it.

F9 is done: the V2 image (`presentation-forge:v2-check`, kept locally)
builds with `DOCKER_BUILDKIT=0` (no buildx here) and runs import, layouts,
export, the look and a plate theme inside it.

Text basics, engine side, landed 2026-11-16: `element.setTextStyle` styles
multi-run paragraphs, takes family/underline/align and a character range;
`GET /api/fonts`. 2026-11-18: the SVG renderer draws each run in its own
style; the editor's SVG is now well-formed XML (bare `data-hit` attributes
broke rasterisers). 2026-11-19: `measureText`
measures every run (bold counted, per-paragraph pitch) and shrink-to-fit
handles styled paragraphs. 2026-11-21: rich text edits in place and keeps its
styled words. The text basics' engine side is complete; mapping a
selection to a range goes with the toolbar in F5. 2026-11-22: History restore brings back
a revision's theme and PowerPoint look (the look now lives in the theme
record); the store export-parity contract was broken by F9b's copy
helper and is fixed. 2026-11-23: a re-imported regenerated deck is drawn in the
project's look. 2026-11-24: the lab-server setup ran end to end (mail
flows, admin) and fixed `FORGE_PUBLIC_URL` not reaching the container in
either compose. 2026-11-25: F5 started — `docs/design/editor-study.md`
covers all seven tools (finished 2026-11-28 with Gamma, Pitch, Figma),
and `docs/design/before-audit.md` measures and describes Forge's own pages
(screenshots in `out/evidence/f5-before/`, not committed). The owner asked
for a brand identity of our own and is open to changing the whole look.
2026-11-28: the brand is **Ember** (roadmap F5 → "The direction is Ember"):
the mark (now the owner's folded-page F, 2026-11-29), favicons and wordmarks are in `app/web/public/`,
and the shell tokens and fonts are warm with ember reserved for the primary
action and work in progress. The pages themselves are not rebuilt yet.
A local sheet of the three directions and the marks is at
`out/design/brand-directions.html` (not committed).

Later on 2026-11-28, after the owner's "it looks brown" note:
- the dot field is gone;
- light mode is one paper ground with white cards;
- primary buttons are ember.

2026-11-29: the landing is rebuilt as scroll-driven scenes (hero, plan,
cast, re-theme, close) on Lenis and GSAP ScrollTrigger. Its slides are real
compiled scenes (`npm run landing:scenes`). Roadmap F5 → "The landing,
rebuilt" lists what is left there.

Later on 2026-11-29: the landing gained the editor and export scenes and
the hero tilt. The mark became the folded-page F, with an Anton lockup in
the header and sidebar. The footer is the forge floor.

Later still: the closing holds before the footer, the mark's rim fades to
the right, and the public pages (legal, docs, usage, theme tour) are in the
brand.

2026-11-29, later:
- **Neutral dark mode:** the ground is #191919.
- **The mark:** a tileless, fully molten F.
- **Help and legal pages:** rewritten (Guide, Usage meters, Privacy,
  Terms, Contact), and the footer regrouped.
- **Waiting on the owner:** the account-deletion gap (roadmap F5).

Still later on 2026-11-29:
- **Account deletion** removes the account's work.
- **Sign-in and sign-up** redesigned, and browser autofill fixed.
- **The account panel** redesigned.
- **The theme page** is a live gallery.

Not yet checked:
- the hosted sign-in screen in a hosted install; the sandbox is local
  mode, so the modal was mounted with a stubbed config;
- the Google button with a real client id.

2026-11-30:
- **The GPU is free.** R1 (the end-to-end run on a real local model)
  started and was paused when the laptop came off the charger.
- **R1 setup:** the model choice and the speed table are in roadmap R1.
  `out/sandbox/config/models.yaml` was copied from `config/` (a dev
  sandbox needs it; Docker seeds it). The run's log is `out/r1/new.log`.
- **Restart R1 on the charger** with:
  `S=$PWD/out/sandbox; FORGE_CONFIG_DIR=$S/config FORGE_DB_PATH=$S/forge.db
  FORGE_DECKS_DIR=$S/decks npm run forge -- new "<topic>" --research
  --max-slides 8`, then `generate`. Then the editor flow, through the
  sandbox UI.
- **CLI projects are ownerless.** Check whether the signed-in sandbox
  workspace lists them before relying on that path.
- **Neutral theme specimen:** not started. The finding about
  `app/gallery/<theme>.png` is recorded in roadmap F5.

2026-11-30, later:
- **The gateway is gone:** there is no hosted model, and the product is
  judged on local models (AGENTS.md).
- **R1 run 2 on Nemotron:** paused off the charger after all 11 slides
  were written. The timings, four fixes and open findings are in roadmap
  R1, with how to resume.
- **Caps:** started; the deck title is raised, and the method and next
  steps are in roadmap F5 → "Raise the caps".
- **Sandbox config:** `out/sandbox/config/models.yaml` points every role
  at Nemotron and the utility role at `qwen3:4b-instruct-bg`.

2026-11-30, last:
- **Generation done:** the run finished and the deck is in the sandbox
  editor as project `p-f0033fa39bcf63dfae257289`, under the sandbox
  account. Its `meta.yaml` owner was set so it could be imported for that
  account.
- **Fixed:** slide-type labels and word icons.
- **Caps:** the small caps are the legacy renderer's measurements;
  roadmap F5 has the order to raise them (V2 fit checks first).
- **R1's remaining steps** (Assistant, theme, report and script, exports)
  are listed in roadmap R1.

2026-12-04 (GPU busy, no model work):
- **Headline overlap fixed:** three measuring mismatches between the
  fitter and the renderers (roadmap F5, TRAPS).
- **Neutral specimen done:** every theme picture, thumbnail and the
  sign-in panel are drawn from `decks/_public/specimen`.
- **Two older test failures** are recorded in roadmap F5. They are not
  from today.

2026-12-05, start of a 2–3 week stretch at one or two commits a day on
**one task**: generation measures fit with the V2 compiler, then the caps
rise (roadmap F5, ten numbered steps).
- **Step 1 done:** `npm run v2fit -- --deck <path>` (`src/v2-fit.js`). 14 of
  the 18 decks in `decks/` lose text in V2 somewhere; diagrams and
  dependency slides move every node body to the notes.
- **Step 2 done (2026-12-06):** every finding names its deck fields
  (`slides[3].bullets[1]`, with length); `npm run v2fit` prints them.
- **Steps 3 and 4 done (2026-12-22):** the field-length pass and the trim
  read the V2 audit. The owner now wants this finished quickly, so more
  than one step a session is fine.
- **The whole text-fit task is done** (steps 5 to 10): roadmap F5 has the
  numbers. Commit `9a4892ff` also carries the layout work its message does
  not mention: type size per slide, titles of one to three lines, subtitles,
  chart colours, chart kinds, garbled-dash repair.
- **Model runs go through OpenRouter.** The key is in `.env`. Run
  `out/openrouter/run.sh <checkout> <decks dir> generate <slug>`: its config
  puts every role on Nemotron 3.5 Lightning, thinking off, with the local
  pipeline's budgets. GLM and Gemma were refused as busy.
- **Next, in the owner's short list:** R1, starting with the content
  faults listed in the roadmap (the field-length rewrite that fails, then
  progress bars of invented percentages), then the Assistant, report, script
  and exports on a real model; then the signed-in screens (F5/F6),
  workspace first. My themes (F6b) is a new entry.
- Scratch for this task lives in `out/r1/` (`stretched2.yaml`, a deck
  pushed past the caps; `v2look.mjs <deck> <theme> <slide…>` renders
  slides to PNG for looking).

The task above comes first. After it, in order (roadmap F5 → "Next, once
the public pages are done"):
1. **Small public pieces:** a FAQ, an accessibility statement and a
   "What's new" page, each with a footer link.
2. **The app itself, screen by screen, fully accessible:** the
   workspace, chat and creation, the project and its sidebars, the
   editor, settings; then admin.
2. The rest of **F5**: the editor. The add-slide menu's discoverability and
   the owner's layout notes are recorded there. Everything content-quality is blocked on a model: the gateway is
down and local inference is off-limits while the owner's other work runs.

Sandbox projects for checking: `p-304801890f356c9f861dac99` (imported
PPTX, all slides detached) and `p-33ddd3f460e2f54f4087a3b1` (generated,
has a stored intent — use it for Layout ▾).

Testing note: the linkedom harness stubs the slide's on-screen size on the
`<svg>`, and every commit redraws it, so a second gesture in one test needs
the stub again (or a fresh rig) — it is not an editor bug.

The sandbox's slide 1 carries a "Test picture" rectangle from a picture-insert
check; it is sandbox data, not part of any real deck.

## The owner's notes of 2026-11-12 (in the roadmap)

- Editor scope: a small, deliberate set of editing features, each working
  without glitches, rather than everything PowerPoint has. First: the
  glitchy drag of a vertical text box on a recently opened project (F4b).
- A way to make and save a slide layout of your own (F4c).
- Inspector, layers, and grouped insert tools (Shapes / Text / Media /
  Charts popovers) in the F5 pass.
- Slides that fit but do not get their message across — a new content
  quality entry beside "Measuring content quality".
- (2026-11-14) Delete removes the selected object — in the editor's small
  set; it works now that text boxes are clickable anywhere.
- (2026-11-14) F5 starts with a real study of Canva, Excalidraw,
  PowerPoint, Gamma, Google Slides, Pitch, Figma: take what makes them
  natural and accessible, adopt closely related features only, with the
  Claude Design skill.

## Machine etiquette

The owner runs other GPU/CPU work here (opencode with many headless Chrome
processes). Do not start local model inference or the full test suite without
asking. Run focused suites with an explicit file list and
`--test-concurrency=1` under `nice` — a glob that matches nothing makes
`node --test` run everything.

The TCET gateway answered `/v1/models` but returned HTTP 500 on chat today.
