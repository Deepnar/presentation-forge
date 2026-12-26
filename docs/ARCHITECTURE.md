# Architecture

## The problem this shape solves

The obvious design — "ask the model to write pptxgenjs code" — fails with a
12–26B local model. Slide layout is coordinate arithmetic, text metrics and
overflow handling, which is precisely what small models are worst at. Worse, it
is unstable: every regeneration reshuffles the geometry, so iterating on content
destroys the design and iterating on design destroys the content.

The fix is to make layout something the model cannot touch.

```
                       ┌──────────────────────────────┐
   brief + sources ───►│  subtopics (knowledge-only    │───► sections + owners
                       │  LLM, no research in prompt) │
                       └──────────────┬───────────────┘
                                      │ one research pass per part
                       ┌──────────────▼───────────────┐
                       │  research  (tool-calling LLM) │───► notes.md, sources.json, pages.json
                       └──────────────────────────────┘
                                     │
                       ┌──────────────────────────────┐
                       │  outline   (reasoning LLM,    │───► outline.yaml
                       │  parts fixed — fills, never   │
                       │  renames)                     │
                       └──────────────────────────────┘
                                     │
                              ┌──────▼──────┐
                              │ HUMAN GATE  │  approve / edit / reorder
                              └──────┬──────┘
                                     │
                       ┌──────────────────────────────┐
                       │  content   (reasoning LLM)    │───► deck.yaml
                       └──────────────────────────────┘
                                     │
                              ┌──────▼──────┐
                              │  validate   │  schema/deck.schema.json
                              └──────┬──────┘   errors ──► back to model
                                     │
     themes/*.yaml ────────────┐     │
                               ▼     ▼
                       ┌──────────────────────────────┐
                       │  render    (deterministic)    │───► deck.pptx
                       │  layouts + fit + chrome       │
                       └──────────────────────────────┘
                                     │
                       ┌──────────────────────────────┐
                       │  preview   (LibreOffice)      │───► slide PNGs
                       └──────────────────────────────┘
                                     │
                       ┌──────────────────────────────┐
                       │  critique  (vision LLM)       │───► fix list
                       └──────────────────────────────┘
                                     └──── loop back to content
```

## The three layers

`src/render.js` consumes the stable public registry in `src/layouts.js`.
Implementations live under `src/layouts/` in core, lists/data, process/diagram
and special families; `helpers.js` owns shared geometry, fitting and drawing
primitives. Existing callers still receive the same `layouts` map and `content`
export.

Everything follows from this separation.

### chrome — locked
`src/chrome.js`. Department banner on the title slide, crest top-right on
content slides, presenter, slide number. Applied as a pass *after* the theme has
drawn, on every slide.

Why a separate pass: these marks are the only part of a deck that is actually
graded. Making them a theme responsibility means a buggy theme can drop them.
Making them a post-pass means no theme can.

The crest variant is chosen by the luminance of the background the layout
painted — not by the palette — because section dividers and title slides
deliberately break out of the standard page.

The content-slide footer's presenter is per-slide: `slide.presenter` (free text,
declared in the schema so the model's ops know it too) overrides whoever the
identity marks `presenting`, which only falls back to the team label. This is
content, not layout — the chrome reads the string, it never decides it.

### theme — free
`themes/*.yaml`, two disjoint halves:

- **`tokens`** — exact machine values. Read *only* by the renderer. Hex colours,
  point sizes, inch offsets. No adjectives, no "or similar"; every value must be
  directly usable without interpretation.
- **`voice`** — tone, density, what to prefer and avoid. Read *only* by the
  model. No hex, no geometry.

The disjointness is load-bearing. If the model can see hex values it starts
inventing them; if the renderer can see adjectives it starts guessing.

A theme also owns its **composition**, not only its colour. `tokens.layout`
(`src/composition.js`) is a small vocabulary of enums — where the content box
sits, what mark opens a slide, how a divider is composed, whether type is
flush or centred, which marker a list carries, whether a definition takes a
drop cap. Every axis defaults to the behaviour that preceded it, so a theme
declaring no `layout` block renders the file it always did; an unrecognised
axis or value throws rather than falling through, because a theme silently
losing its design is worse than a loud failure.

The axes are applied in three shared places — the opening mark, the heading
block and the content frame — which 67 of the 74 layouts already went through,
so one flag restyles all 73 slide types rather than needing per-type work. The
`sidebar` frame is the exception that proves the rule: it halves the measure,
and slide types whose body is a row of four or more peers keep the full canvas
under it, because four cards in two thirds of a slide break their words in the
middle and the fitter cannot see that — every fragment fits.

This replaced two ad-hoc flags (`tokens.editorial`, `tokens.bauhaus`) that had
proved per-theme layout works and were never generalised. Before it, the
themes were one composition in as many colourways, and the gallery contact
sheet is the evidence either way.

A theme is either **native** (pptxgenjs shapes and text only) or **plated**: it
declares `tokens.plate.enabled: true` plus a `plate.html` template (and optional
`plate.surfaces.title/section/content` variants) that interpolates its own
tokens as `{{tokens.palette.bg}}` — the renderer rasterises the template
through headless Chrome and uses it as the slide background, so a theme can
express effects OOXML cannot (backdrop blur, dual shadows, mesh gradients) while
all text stays native. Plate templates also receive `{{box.*}}` — the content
region in CSS pixels — so a theme can panel exactly the area the native content
draws, and native panels can be made translucent through `shape.card_fill` so
they layer over the plate instead of covering it.

Native themes can also carry a **background layer**: `tokens.background.decor`
is a list of native shapes (ellipse/rect/roundRect/triangle) drawn behind the
content box — a corner halo, an edge bar, a hairline grid. pptxgenjs has no
gradient fills (a gradient option is silently dropped), so any theme that wants
a true mesh or wash uses the plate path instead; the decor layer is for
treatments expressible as plain translucent shapes. `drawBackground()` in
`render.js` reads it and nothing in deck.yaml can reach it — same three-layer
boundary as the palette.

The gallery sits at **68 themes: 34 designs, each in light and in dark**. The
second version is a file of its own that says `extends: <theme>` and holds only
colours (`tokens`), with an optional `swap` that replaces words inside the
inherited strings, plate templates included; type, grid, layout and voice come
from the first (`loadThemeDocument`, `src/theme-loader.js`). `themePairs()`
gives each theme its other version, `/api/themes` lists the two together, and
the editor's Light / Dark moves a deck from one to the other. The older `dark:`
block and a project's `variant: "dark"` still work, for saved decks and
people's own themes. `themematrix` measures the 34, because a partner has the
same type and boxes; `test/themes.test.js` checks the colours of all 68.

The designs are: the native reference (warm-humanist), a
broad native family (Swiss grid, editorial magazine, Muji, neubrutalism,
brutalist paper, Bauhaus, Memphis, Art Deco, Linear, Material You, newsprint,
editorial serif, Notion, Alegria, corporate blue, nature organic, blueprint,
high-contrast mono, mono terminal, risograph, letterpress, paper pastel,
chalkboard, sci-fi HUD) and plated ones (glassmorphism, claymorphism,
neumorphism, aurora-mesh, soft glass, sunset, gradient mesh dark, isometric
dark, retro CRT). It sat at 38 until four were culled as duplicates of a
survivor rather than designs of their own — a theme earns its place by being a
different design, and palette alone is not one: a second palette is a version
of a theme, never a new theme. Theme cards are REAL renders — two surfaces
side by side, a title and a body slide, produced by `npm run landing:scenes` from the
neutral specimen deck with institutional branding off, so the card shows the
design and never an institution. That branding is why they were once switched
off, leaving every card a flat block of the title colour: two themes with
similar title grounds became indistinguishable, and type, which is most of what
separates these designs, was not shown at all. The images are committed —
without them the picker falls back to a token synthesis that cannot show a
plate background, and drawing them all is work for a build, not for a
container's first boot. The
specimen slides are neutral the same way (`src/specimens.js`
carries hand-written payloads rather than reaching into demo decks, which is
what broke when those decks were pruned).

Layout-LEVEL distinctness is carried by per-theme flags the layouts read
(`tokens.editorial`, `tokens.bauhaus`) and falls back to the default when
absent. There are only two such flags, and that is the honest limit of the
current gallery: the plate themes differ in what their background *is*, and the
thirty native themes are one composition in thirty colourways. Palette and
typeface are not enough to make a design feel like its own. The themes rely on the fitter's family
table — its per-family advance estimates are what keep a one-line title on one
line — and on their section-surface luminance, which the chrome's
crest/footer variant derives from. A theme-contract test loads every theme and
machine-checks the split, including the background-decor shapes.

**Styles layer over themes.** `styles/*.yaml` are cross-cutting token
overrides — deep-merged over a theme's tokens at load time, with voice merged
the same way — so a deck renders as *theme × style* without theme copies. A
style never declares a whole theme; it adjusts density, type scale or margins
on top of whichever theme is chosen. `loadTheme(name, { style })` is the single
place this happens.

### content — the model's job
`schema/deck.schema.json`. Semantic slide data: type, headline, bullets, card
bodies, chart series. No coordinates, colours, fonts or sizes anywhere.

The model chooses *what to say* and which of 15 types fits each beat, freely.
It cannot choose where anything sits.

The vocabulary is now the full 75-type enum: the sixteen original types, the
six Tier-1 additions, and the rest of the plan's families (Foundation closers,
List & Grid, Data & Stats, Comparison, Process & Flow, Timeline & Quote,
Callout, Image & Visual, Table & Matrix, Diagram-ish, Definitions, Team and
Special) plus `freeform` as the escape hatch. Each type is a conditional schema
block declaring data only, a native layout in `src/layouts.js`, and an editor
descriptor. The chart kind enum covers `scatter`, `radar` and `stacked-bar`
alongside the originals, and a cross-cutting `speaker_note` field draws a note
bar above the chrome footer on standard content slides.

The layout discipline for the new types follows the Tier-1 lessons: every
stacked element is fit-scaled or reserves its rendered line count, stat values
use `fitOneLine` (width-based, pessimistic) because the height-based fitter is
optimistic for wide digits, and the algorithmic diagram types (framework,
dependencies, diagram, hierarchy, venn) place nodes purely
from angles, radii and topological depth — never from content. A node's text
zone never sits under another shape: the framework ring is checked for card-vs-
ellipse and card-vs-card clearance at the largest size the box allows and falls
back to a stacked panel + grid when a ring cannot fit; the diagram sizes nodes
from the layer spacing (auto-routing a thin chain horizontally) and draws edges
before nodes, from a node's edge rather than its centre. When the layout
genuinely cannot hold a body line at the floor, it drops the body (label-only)
instead of shipping a tiny font. The fitter itself is em-aware (advance ×
size/72, with a weight factor for Black faces) and every text role has a
readable floor — the fitter clamps at the floor and reports "would need Xpt"
into the render problems rather than shrinking below it. Stacked zones size to
the content's real line count, so long card titles keep their lines instead of
being shrunk to ~8pt.

## Why not LangChain / LangGraph

The pipeline is a fixed sequence with LLM calls at known stations, not
open-ended agentic exploration. A framework would add indirection without adding
capability. With small local models every prompt token matters and needs to be
directly visible and editable — frameworks hide exactly that. Plain Node over
Ollama's HTTP API is less code and far easier to debug.

## Model backends

`src/ai/ollama.js` is a role-addressed client, not an Ollama-only client. Each
role in `config/models.yaml` resolves to a backend:

- **`ollama`** (default) — native `/api/chat`, with `format` compiled to a
  decoding grammar. This is the constrained-decoding path the whole pipeline
  is built around.
- **`openai-compatible`** (opt-in, per role via `provider:`) — `/chat/completions`,
  `response_format: json_object` instead of a grammar. Streaming and image
  parts work the same; a cloud role simply relies on a strong model obeying
  JSON rather than a decoder forcing it. A `model` override naming one of a
  provider's `models:` list routes that request to the provider — the picker's
  cloud group — while keys resolve env-first then from the gitignored
  `config/local.yaml` store (`src/cloud.js`).

Everything downstream (`chat`/`chatJSON`, generate, turn, pipeline, CLI, API)
is backend-agnostic — only the role's provider changes. The default stays
local; nothing calls a cloud endpoint unless a role opts in.

### The Auto gateway, as its operator describes it

> The gateway is gone (2026-11-30). This is kept for an operator who puts a
> shared model of their own behind the same route.

Auto is the TCET CoE gateway, per the CoE AI Gateway Student Developer Guide
v1.0 (Aug 2026) — worth knowing before tuning anything against it:

- **Qwen3.6-35B-A3B**, a mixture-of-experts model with 3B active parameters,
  4-bit NVFP4 with multi-token prediction, on an NVIDIA DGX Spark on campus.
- **The `model` field is required and its value ignored** (§3): one model is
  served and any string is accepted, so `qwen3.6` is a label for our pickers
  and logs, not something callers must match.
- **It reads images** (§5) — diagrams, screenshots, charts, handwriting; not
  video. Hence `tcet-auto` declares `vision_models`.
- **Thinking is off by default and taken per request** (§6) via
  `chat_template_kwargs.enable_thinking` and an optional `reasoning_effort`
  (`low` / `medium` / `xhigh`). Author and critic opt in at medium; research
  and utility stay off (`supports_thinking` in `config/models.yaml`).
- **Shared by roughly fifteen students** (§12): speed depends on who else is on
  it, which is the reason not to default every role to `xhigh`.
- Errors: 401 bad key, 400 malformed, **502 model server unavailable**, plus
  timeouts when busy. The 524s seen in practice are Cloudflare in front of it.

It fails looking healthy: `/v1/models` answers in under a second while
`/v1/chat/completions` times out behind Cloudflare. `docs/LOCAL-MODEL.md`
records serving the same weights locally under vLLM — abandoned on a 24 GB
laptop GPU (PRODUCTION §5).

**`FORGE_DEV_LOCAL_FALLBACK=1`** (`src/devfallback.js`) drops an unreachable
gateway to local Ollama mid-request, because the failure is at request time
and there is nothing to probe beforehand. Env only, never `config/`, so it
takes shell access and cannot be flipped on a deployed box; off by default.
It fires only on a real unreachability (timeout, 502/503/504/52x) — a 401 or
400 still fails, since falling back on those hides a bad key. Armed, it warns
at boot and per role, sets `devLocalFallback` on the response and says so in
`roleAudit()`. A fallback run exercises the pipeline and says nothing about
quality.

### Per-transport capability split

A role's sampling, output and context settings are written for the LOCAL
backend — the caps a small-model pipeline survives on. A role may declare
`transports.cloud` (and optionally `transports.local`) overrides in
`config/models.yaml`; `applyTransport` merges the block for whichever backend
the role resolves to, replacing nested blocks wholesale. This is how the cloud
path escapes limits that only exist because the local model cannot handle more:

- the author's `num_predict` (12000 local / 24000 cloud) and research
  `excerpt_chars` (80000 / 240000) are per-transport;
- the research role's `research:` block sets the depth budget per transport —
  a cloud research role searches and reads far deeper;
- a completion cut at `done_reason=length` retries with the cap doubled up to
  `defaults.num_predict_bump_ceiling`, so a legitimate large output is not
  failed by a cap that was sized for a smaller model.

**A BYOK cap guards the run, never kills it mid-deck.** The per-call
reservation (`reserveByokCall` in `src/byok-budget.js`) throws 429 the moment
one call would cross the daily budget — correct for a chat turn, fatal for a
twenty-slide write. Generation requests (plan, write, finalize, report) run
inside `withByokRun`: one reservation for the segment's whole estimate, taken
upfront so an unaffordable run fails fast with numbers before burning
anything, then per-call actuals accumulate into the run (`currentByokRun`, an
`AsyncLocalStorage` like the account and the meter) and settle once at the
end. Over the cap with no explicit `allowOverrun`, the UI asks (`LimitDialog`):
raise the limit from a list, or go past it once. Every event records what it
was for (`byok_events.kind`), which the account panel adds up.

**A reason to stop is not a bad slide.** `src/ai/stops.js` names the errors
that will meet every later call too: `limit`, `credit`, `allowance`, `key`, and
`unreachable`. The writing loop stops on them (on the second unanswered call in
a row for the last) and keeps the reason in `.run.json`, so the deck is resumed
from that slide. Such a deck can also be opened as it is (`partial: true` on
the import) and finished from the editor: the later import places the new
slides around whatever the person added. Local stays unmetered; Auto keeps hard
caps — that is operator money, and nothing here touches `src/limits.js`.

Prompts are per-transport too: `authorTransport()` tells prompt-builders which
backend the author will run on, so the cloud writer gets a full-strength
synthesis note (claim-first prose, real hooks, figures from the notes) while
the local writer keeps the conservative instructions that small models survive
on.

### Reasoning depth is per role, and sent in both directions

`thinking` and `reasoning_effort` are role settings, and they reach two very
different backends. The `openai-compatible` path sends the gateway's
`chat_template_kwargs.enable_thinking` alongside a `reasoning_effort`, and only
where the provider declares `supports_thinking` — an unknown top-level key being
ignored is a convention, not a contract someone's BYOK endpoint owes us.

The Ollama path sends `think`, and asks the model what it can do rather than
trusting the name: `/api/show` reports `thinking` among its capabilities, the
same probe `roleCanSeeImages` uses for vision, and sending `think` to a model
without it is an error rather than a no-op. `reasoning_effort` is written in the
gateway's vocabulary, so `xhigh` maps to Ollama's top level instead of being
passed through and rejected.

**The flag is sent in BOTH directions, and that is the part worth knowing.** A
thinking-capable model reasons by DEFAULT, so omitting the flag never meant
"off" — it meant "whatever the template does". Measured: the `research` role,
which declares no thinking anywhere, was returning ~17,000 characters of
reasoning on every call. A config consulted only when it says yes is not a
config. Sending `think: false` explicitly took that same call from 27 seconds to
3, on a role that runs many times per deck.

The result carries `thinking` back, on both the streamed and non-streamed paths,
for the same reason it carries `fellBack` and `transport`: a run that cannot say
whether it reasoned cannot be compared with one that did. It is never streamed
onward to a caller's `onToken` — the user is being shown an answer, not a
deliberation.

### Hosted vs local — single repo, one switch

`FORGE_HOSTED` is the only fork. `isHosted()` (`src/cloud.js:15`) checks `config/hosted.json` (admin runtime toggle, file wins) then `process.env.FORGE_HOSTED`/`FORGE_DISABLE_LOCAL`, so the same image runs both ways:

- `FORGE_HOSTED=1` (hosted): there is no Ollama. An account runs on its own connection (*The AI connection*, below). A shared model exists only where the operator set `FORGE_AUTO_API_KEY` (or the legacy `FORGE_TCET_API_KEY`); without it the app never mentions one, an account's connection is used whatever its saved route says, and an account with none is stopped with the code `connect` and a sentence that says what to do.
- unset / `0` (local clone): `autoProvider()` falls back to `localhost:11434` Ollama, `modelChoices()` lists installed models, and the author route falls back to the local default. `docker-compose.app.yml` wires `FORGE_HOSTED` + provider keys into the container; `config/models.yaml` header documents the switch.

The admin UI (`#/admin` → System) and `Settings → Deployment mode` both call `POST /api/admin/hosted` (`src/cloud.js:setHosted`) which writes `config/hosted.json` and reloads the frontend (`forge:hostedChanged` + `window.location.reload()`). No fork, no second branch — one repo, one image, one env var.

### Local Docker bundle vs hosted deployment

The two modes deliberately use different Compose entry points. The root
[`compose.yaml`](../compose.yaml) is the private self-hosted product: it binds
Forge to `127.0.0.1:8090`, sets `FORGE_HOSTED=0`, keeps decks/accounts/BYOK keys
in the `forge_local_data` volume, starts an unexposed SearXNG companion, and
generates a random `/data/config/local-key-pepper` on first boot if the user did
not supply one. A fresh volume exposes one setup registration: that account is
created verified as an administrator, receives a session immediately, and
closes registration behind it. Existing volumes keep all of their accounts and
go directly to login. Local mode omits Google sign-in, address confirmation and
mail recovery rather than presenting flows that cannot work without SMTP;
`FORGE_LOCAL_MULTI_USER=1` is the explicit compatibility escape hatch for a
trusted shared-machine install. Retention sweeps are disabled because a
personal install must not surprise its owner by deleting work.

Ollama is intentionally outside that bundle. `FORGE_OLLAMA_HOST` overrides the
normal `models.yaml` host at the transport seam, so a container can reach
`host.docker.internal` (Docker Desktop, or Linux's explicit host-gateway
mapping) without copying or rewriting the user’s model configuration. A trusted
LAN endpoint can be supplied with the same variable. The AI connection is still
available, so BYOK works in a downloaded local install as well as in hosted
mode.

[`docker/docker-compose.app.yml`](../docker/docker-compose.app.yml) is the
separate internet-facing deployment: hosted mode, explicit `FORGE_KEY_PEPPER`,
projects in its PostgreSQL service (accounts stay in SQLite on the volume;
`npm run projects:to-postgres` moves an existing install's projects across),
TLS/Caddy profile, mail and retention/operator controls. The private
`compose.yaml` stays on SQLite and localhost; `FORGE_BIND`,
`FORGE_LOCAL_MULTI_USER` and `FORGE_SMTP_*` turn it into the lab-server setup. Both
download `ghcr.io/deepnar/presentation-forge`, which `.github/workflows/image.yml`
builds for amd64 and arm64 from a `main` that passed CI, starts, and renders a
deck with before it is published; `latest` moves only while that commit is
still the tip. `compose.yaml` carries the search settings inside it, so the one
file is a whole install (a test keeps them equal to `docker/searxng/`). The image is shared;
the security posture is not. The final runtime image also copies
`app/gallery`, because the API serves theme-picker thumbnails from there and a
build-only copy left Docker users with a working app but no thumbnail assets.

## Why the human gate replaces presets

Presets guess the deck's structure in advance and are wrong whenever the
material does not fit the template. Reviewing the outline lets the model propose
structure freely, because nothing reaches the renderer unapproved. The UI is the
guardrail; presets survive only as a soft density hint the model may ignore.

## Colour that carries data

A chart is the one place in a deck where colour is information rather than
decoration, and the renderer treated it as decoration. Series took their
colours from `[accent, accent_alt ?? ink, ink_muted, rule]` — two of those are
deliberately low-contrast, `ink_muted` being secondary text and `rule` a
hairline — so the third series was always washed out and the fourth sat almost
on the background. On `high-contrast-mono`, whose accent is black and whose
`accent_alt` is white, a four-series chart drew three identical black series
and one white one that vanished into the page. The chart claimed to show four
things and showed three.

`src/chartpalette.js` makes the palette a theme concern with a floor under it.
A theme may declare `tokens.chart.series`; when it does not, a palette is
derived that is at least legible — hues chosen greedily against those already
on the chart for a chromatic theme, a value ramp for a monochrome one, every
entry held above 3:1 against its own background. Greedy selection rather than
fixed rotations, because a fixed table collided with a theme's own `accent_alt`
and produced two series the same colour.

`high-contrast-mono` declares its palette explicitly. Greys alone cannot carry
four series at a readable contrast, so it uses flat poster primaries — the
language its display face and hard black rules already speak — with ink
leading, so a single-series chart still reads as that theme. A monochrome theme
that declares nothing still gets greys: the derivation must not colourise a
design that is deliberately colourless.

A contract test holds every theme to this in both modes, checking each series
against the ground it is drawn on and against its neighbour, with the
neighbour rule relaxed where hue already does the separating.

## Two rendering paths

**Native (default).** pptxgenjs shapes and text. Editable in PowerPoint,
selectable text, small files. Constrained to what OOXML can express.

**Plate (opt-in).** Headless Chrome renders CSS to PNG, placed as a slide
background with native text on top. Needed for effects OOXML cannot express —
backdrop blur, mesh gradients — and for `type: freeform`, where the model writes
arbitrary HTML.

The trade-off is real and drives the default: plate slides are images, so text
in them cannot be corrected by whoever opens the file later. Correct for one or
two hero slides; wrong for a whole deck.

### The plate primitive

`src/plate.js` is the single seam both plate themes and freeform slides use:
`renderPlate(html, { w, h, scale })` writes an HTML document to a temp file and
screenshots it with system `google-chrome-stable` (`--headless=new`, no npm
browser dependency), returning a PNG cached in `.plate-cache/` under a sha256 of
`(html + viewport + scale + version)`. A changed document therefore gets a fresh
plate automatically; an unchanged one is free on every later render. The page
is sandboxed by a CSP that allows only inline styles and local data:/file:
images and fonts, so scripts and all network schemes are unrepresentable — the
HTML renders in a real browser, so anything not allowed is simply absent.

Which plate a slide gets is decided in `render.js` and falls out of the theme
or the slide, in that order of precedence:

- a slide-level `html` override (the freeform seam) wins;
- otherwise the theme's `tokens.plate`, when `enabled: true`, supplies
  `plate.html` with optional `plate.surfaces.title/section/content` variants;
  its template interpolates `{{tokens.palette.bg}}`-style paths against the
  resolved theme (mode-adjusted), keeping the theme YAML the single source of
  colours.

### Where a panel belongs

Plate themes panelled the content area by interpolating `{{box.*}}`, the content
region, so a headline began exactly on the panel's edge and the cards in a
comparison touched it. The panel read as a backdrop the text was pasted over
rather than a surface the content rests on.

Where a panel's edge sits relative to the content is renderer geometry, not a
per-theme decision, so `plateHtmlFor` supplies `{{panel.*}}` — the content box
grown by a fixed inset — alongside `{{box.*}}`. A theme still decides whether it
draws a panel and what it looks like; it no longer works out where the edge
goes, and seven themes stopped repeating the same `calc()` arithmetic.

Themes must leave room for the overhang in their margins. Only a little: the
vertical `flow` spine fits its step bodies within about 0.02 in of the readable
floor, and a wider step costs two themes a slide.

### What a plate is for

The plate exists for effects OOXML cannot express, and the temptation is to
reach for blur because blur is the effect a browser makes easiest. Eight themes
had done exactly that, and the result was that they all looked like each other.

Blur is not a style. It is what a material does to what is behind it, which
means there has to be something behind it:

- **Frosted glass** needs hard edges to frost. Blurring a blur leaves nothing to
  frost, and the slide becomes fog — `glassmorphism` and `soft-glass-light` both
  now set crisp shapes behind the panel, so the same shape is sharp on the
  ground and soft through the glass, both visible in one image.
- **A continuous colour shift** cannot be built from separate light sources.
  Each blurred blob is a single hue, so what happens between two of them is an
  overlap, not a shift. `aurora-mesh` and `gradient-mesh-dark` draw one element
  filled with one gradient running its length, shaped by a **mask** — fading the
  colour out instead dissolves the hue into the ground before it reaches the
  edge, and the travel is the whole point.
- **Extrusion and soft UI** are shadow geometry, not luminosity. `claymorphism`
  reads as clay because of a drop shadow and a bright inner rim; `neumorphism`
  is light falling *across* a surface, which is the opposite of a glow, which is
  light coming *out* of one.

A smooth gradient bands into visible steps at slide scale, so these carry a
grain overlay — coarse enough to survive LibreOffice rasterising the preview at
half the plate's resolution, which an earlier finer grain did not.

`type: freeform` is a real schema type, not a hidden flag: it requires a
non-empty `html` field, every other type forbids it, the writer prompt
describes the sandboxed subset, and the whole slide rasterises — there is no
native layout at all. The outline review and slide editor state the trade-off
(no text editing in PowerPoint afterwards) at the point of choosing.

The plate is set as the true slide background (`slide.background = { data }`)
after the layout paints, so it sits under every shape and the chrome. Chrome
legibility on a plate slide is derived from the plate's own top-right corner
luminance (a sharp sample of the raster), falling back to the surface's
declared `bg` — for a freeform plate the theme's flat palette says nothing
about what was actually painted.

## Verification — four questions, not one

A written `.pptx` proves the file parsed. `pres.writeFile()` succeeds for a deck
whose text runs off the canvas, whose caption is drawn on top of its own title,
and whose headline was never drawn at all. So the renderer carries its own
instruments, and they exist because each was added after the ones before it were
clean on something that shipped.

They answer four different questions, and the order matters — a box that is not
on the slide makes every later answer meaningless.

| question | instrument | where |
|---|---|---|
| Is the box on the slide? | the geometry watcher | `src/geometry.js`, inside every render |
| Was the field drawn at all? | the draw check | `src/drawcheck.js` |
| Does the text fit its box? | the fitter and the cap prober | `src/fit.js`, `src/capfit.js` |
| Did it survive the render? | the text check | `src/textcheck.js` |

**The geometry watcher wraps the pptxgenjs slide** rather than living inside the
layouts: 75 layouts cannot each be trusted to remember, and a rule enforced in
one place is a rule. It proxies every `add*` call, records the geometry, and
reports what cannot be right — a non-positive extent for any shape, and the
canvas edges for text and images. A decorative shape may bleed off the canvas on
purpose; a content shape that ran off the page takes its label with it, so the
text box reports and nothing is lost by the exemption. Rotated boxes are judged
on the footprint they render, not the one they declare. Because it runs inside
`render()`, `npm run themematrix` answers this question for the whole gallery
for free.

**The draw check asks what no fit sweep can.** Text that is never drawn is never
fitted, so it never appears in a fit verdict, and it never reaches the raster for
the text check to miss — a layout can discard content the model wrote on all 34
themes with every other instrument clean. It writes a marker into each field the
schema declares, renders, and reads back the strings the layout emitted. Its
second output is the more important one: the fields the specimen does not
populate, which are the fields nothing has ever rendered.

**The fixture is the limit on all of them.** Every instrument reads a specimen
deck (`src/specimens.js`) of one slide per type. A field the specimen omits
cannot be measured, grown, marked or read back — so the question to ask of the
fixture is always what it does NOT carry. `standfirst` was absent on 71 of 75
types and no cap, sweep or render had ever carried one.

**A sweep looks at eight themes.** The layouts branch on composition axes — the
frame, the opening mark, the heading alignment, the list columns, the plate —
not on themes, so a set carrying every value of every axis renders every branch.
`src/coverage.js` holds that set and `test/coverage.test.js` fails when a theme
introduces a value none of them carries. The alternative is 2,550 slides, which
means the visual sweep does not happen.

**Deleting a theme is a normal edit, with one check first.** The gallery is
large on purpose and cutting a weak theme loses nothing — except coverage: a
theme may be the last one selecting a frame, an opening or a list treatment,
and deleting it fails nothing, it just means that branch is never rendered by
any sweep again. `npm run coverage -- --without <names>` says whether that is
about to happen. If an axis value really is unwanted, delete the branch from
`src/composition.js` too — a value no theme selects is dead code.

**`npm run deckscore <slug>` asks a different question**: not "is this broken"
but "how does this run compare to the last". Five model-free components —
intact, fits, grounded, varied, whole — so the same brief on Auto and on local,
or a deck before and after a prompt change, give numbers that can be set side
by side. *Fits* asks the editor's compiler (`auditDeckFit`), as does the check
that a found picture leaves room for a slide's words; until 2026-12-23 both
asked the old renderer, so scores recorded before then are lower and not
comparable. Each component is necessary and none is sufficient; a high score is
not a good deck. It exists so a defect somebody already found cannot quietly
come back.

**How a slide's type size is chosen.** `compilePlannedSlide` draws a slide at
20 (text, cards and figures only, and never past 0.8 of the heading's size),
18, 16.5, 15 and 14pt body text, then the theme's own size, then the same with a
smaller title, then once at a compact size, and keeps the first where every text
fits at its full size and nothing is moved to the notes. One size serves the
whole slide. When none seats it, the drawing that loses least is kept and its
misfits reported. Text is measured with each font's own glyph widths
(`packages/core/advances.generated.ts`, written by `tools/font-advances.mjs`
from the installed fonts; run it after changing the font manifest). `npm run
v2capfit` measures what every field holds, and the schema's caps are set from
it: `aim` is what a model is told, `maxLength` where text is cut.

A slide's one list then gets space between its points out of what room is left
(`spacedPoints`; `spaceBefore` on a scene paragraph). It never makes the text
smaller, and none is drawn above the first paragraph of a box. The fitter, the
editor's drawing, the PowerPoint export and the PowerPoint import all read it.

Room that is left over stays at the foot of a slide. Every content slide starts
under its title, whose style is the same however little the slide says; the
display face is for covers and section slides, which alone stand in the middle.
A card is as tall as what it holds (`snug`: its need and some air), the cards of
a row as tall as the fullest one, and what is spare stands above the text as
well as below (`cardInset`). When the parts of a slide lack a little, they give
up their planning slack before any text is set smaller.

**The same fit question against the V2 compiler: `npm run v2fit -- --deck
decks/<slug>/deck.yaml`** (`src/v2-fit.js`). Every instrument above measures
the legacy renderer; decks now live in the editor, compiled by
`packages/compiler`. The audit converts a generated deck as an import does,
compiles it with footer chrome in the covering themes, and reports per slide of
the deck: the compiler's fit diagnostics (text that needs less than the role's
readable floor), the text a layout moved to the speaker notes (read after
`FOLDED_NOTES_HEADING`), and fields longer than the intent accepts, which
refuse the whole import. Each finding names the deck fields behind the element
(`fields: [{ path, length }]`), traced by text because the converter merges and
prefixes fields (`blockFields`). A deck clean on the legacy checks is often not clean
here. Generation's own passes read it: the
field-length pass asks the model to rewrite the named fields to a target
length, and `trimDeckToFit` cuts what is left without a model. A slide the
editor would refuse is reported and the others are still measured.

## Deck vs report asymmetry

They are not two flavours of the same artefact.

| | Deck | Report |
|---|---|---|
| Design freedom | total, only chrome is fixed | none, template is graded |
| Structure | model proposes, human approves | the donor template's section list |
| Renderer | pptxgenjs from theme tokens | donor .docx, body injected |
| Themes | 20 | not applicable |

Both are generated from the same research pass, so one brief produces both —
which is the actual submission workflow.

**A DECK's structure is an approved split; a report's is not.** In the
subtopic flow (`mode: team | solo`) the model first splits the topic into
ordered parts from knowledge alone (`src/ai/subtopics.js`) — team mode
defaults to the presenting members however many there are, solo mode to an
explicit count, and an explicit `subtopicCount` wins in either mode — then
research runs per part and the outline fills exactly those parts (`planDeck`
with fixed `sections`, every part guaranteed at least one slide). Part counts
have no ceiling: the per-call model-schema bounds are set to the requested
count, and only the floor (at least one part, at least three sections by
default) is fixed. Each part has an owner (`ownersFor`: contiguous shares, one
member may own several), carried on `plan.owners` into `distributePresenters`,
which honours it whole-section. With more people than parts nobody owns one and
the slides are shared out in running order. The outline gate edits
the parts (rename, add freely, remove with re-homing, reassign owners) before
anything is written. Legacy callers that pass no `mode` keep the old rule:
`max(3, members)` from the merged identity's team.

The report planner deliberately does NOT do this, and the deck's rule does not
transfer: a talk is divided between the people giving it, while a report's
structure is set by the institution grading it, and one author writing up a
large project owes the same sections as six. It used to share the calculation,
floored at the four-section graded core — which made the substance unreachable,
because the floor counted the TOTAL sections while the prompt separately
requires that same four-section core. Every team of four or fewer therefore
spent its whole budget on the frame, and `report-new`, solo by construction,
could only ever emit Abstract/Introduction/Conclusion/References.

**The split is counted by code, not asked for** (`src/ai/share.js`). The model
is told how many slides each part is due and asked once more when it misses;
whatever it returns, `shareSlides` then drops what a part has over (plain lists
first) and adds what it lacks. People who own parts get the same number of
slides each, to within one; a solo talk keeps the model's weighting as long as
no part takes more than twice its even share. The length is slides per person
times people, or the number chosen, and never fewer than one slide a person. A
part gets a divider only when parts average three slides, so eleven people with
one slide each make 13 slides, not 25. `askedShape` reads the head count,
slides each and length from the brief's own words when the settings leave them
open; a count without names gives "Presenter 1", "Presenter 2" (`team.size`),
since a guessed name is worse. `test/share.test.js` runs eleven team shapes
against four kinds of bad outline.

**Presenters are assigned centrally, not by the model.** `distributePresenters`
in `src/ai/team.js` is the one place the split is computed: content slides
group by their `section` and whole sections go to presenting members in order,
so every member's slides are a single contiguous block (their section's divider
opens it, the next divider closes it) and block sizes differ by at most one
slide where the section sizes allow. With at least as many members as sections,
each section goes to its own member — nobody doubled up while another sits
idle. The writer's ops grammar drops the `presenter` field for every type
(unrepresentable beats scrubbed), the distribution is force-applied after
generation, and the chrome footer skips the presenter line on divider surfaces
and on `references`/`bibliography`/`data-source` slides (`REFERENCE_TYPES` in
`src/ai/team.js` — a source map is nobody's slide, so it is also spared the
density sweep). The briefing's slides-per-member answer overrides the
automatic per-member target (still contiguous) and reaches generation
structurally through meta.yaml; solo mode ignores it and sizes by parts plus
slide count. Chat turns can still reassign a presenter by hand — their grammar
keeps the field.

**Research survives a search engine's refusal.** Searches and pages are judged
by the brief's subject (`subjectTerms`). When the general engines return too
little on it, `researchQuery` asks SearXNG's science engines and Wikipedia, and
reads a closed paper by its abstract. With nothing found, `createDeck` stops
and says so rather than plan from the model's memory. A team's parts are
researched three at a time. Calls to OpenRouter are read as streams, and one
that is silent for 60 s (`defaults.stall_ms`) is dropped and asked again.

**A figure has to be given for what it is said of.** `unsourcedInText`
(`src/ai/chartfacts.js`) accepts a slide's number only where the notes have it
near something the sentence names, measuring the same kind of thing (a share
does not vouch for a power); charts are held to it bar by bar, and a
quotation must be the notes' own words. The slide is asked for once more, then
the headline, sentence or card loses the figure and the slide stays. `finalizeDeck`
checks the figures once more after its last model pass. A figure too long for its
box is shortened by rule (`shortFigure`, `trim.js`), and a text cut to its cap
keeps what it said in the run file (`uncut`) for the length pass to rewrite.

**The deck carries its own source map.** `research/pages.json` keeps every
source's full text beside the merged `notes.md`. For a deck built from a talk
(below), `citeTalk` in `src/ai/provenance.js` looks every sentence up in the
pages read, those its point was proved from first, and puts the number of the
one it stands on after it: `[3]`. A sentence no page holds carries none, and a
mark that would crowd a slide is left off. The references slides stand before
the closing, seven to a slide, numbered by first use, each with an address that
opens from the `.pptx`. Marks are read past (`withoutMarks`) by grounding, the
script and the score. A deck with no talk, from an older run, keeps the earlier
mapping by figures (`citeDeckSources`).

**A model never writes a citation.** The slide writers are not offered the
`cites` field, and a source a model names for a fact is only a first guess:
`sourceOf` (`src/ai/standing.js`) decides, by the words a sentence shares with
one passage of a page, rare words counting more, and every figure in the
sentence has to stand there too. A project's report and a deck's are marked the
same way (`citeReport`).

## The talk: thought through once, before anything is written

Every call to a model starts blank. An outline that passes on one line a slide
loses what was worked out from the research, and slides written from such lines
repeat each other and lead nowhere. So between research and outline the whole
talk is thought through (`thinkTalk`, `src/ai/talk.js`) and kept as
`talk.yaml`. Deck, report and script are all built from it.

```
pages read → judged → story → second look → proof per point → placed → outline
                         ↑                        │
                         └── search again for ────┘ a part nothing proves
```

1. **Judged** (`pagesOnTopic`): a model says of each page what it is about and
   whether it is any use; the others go to `research/set-aside.json`. Pages the
   person gave are never judged. Too few left, and the topic is searched again.
2. **Story**: the question the talk answers, its answer, the parts that lead to
   it, and one claim per slide. A plan that shares no subject word with the
   brief is asked for again: notes that lean elsewhere take a small model along.
3. **Second look**: the same model lists what is wrong with the plan (two points
   that say one thing, parts that overlap, something the brief names and no part
   covers) and puts it right. Used only when it found a fault.
4. **Proof**: a few claims at a time, each against the passages that speak of
   it. A part left mostly unproven is searched for by its own claims
   (`pagesForClaims`) and tried again. What nothing proves is left out, unless a
   length the person chose needs it. A point that came back with one fact is
   looked up once more in the same notes; with still one, its slide is a
   statement, never a list padded to three.
5. **Placed**: `kind` says what a point's facts are, and code turns that into a
   slide type, the same one each time (`KINDS`). Figures captioned in the
   person's document go to the point told by the text around them
   (`placeFigures`).

`outlineFromTalk` makes the plan that goes to the human gate; each slide carries
only its point's id, so what the browser sends back cannot change a fact. The
slide writer gets the argument, the point's facts, the previous slide in full
and the next point. Dividers are written by code. If no plan comes of the
thinking, `planDeck` makes the outline as before.

A person's own report has two sections no plan may leave out: how the thing was
built and what came of it (`mustTell`). They are found by their headings, looked
for in what the points *say*, and asked for if missing.

**Sources.** `citeTalk` looks every sentence up in the pages read and numbers
the sources by first use. A person's document is never a reference itself: a
sentence that stands on it is credited to whatever the document cites there
(`src/ai/document-refs.js` reads its reference list, numbered or author and
year, without a model), and one the document cites nothing for carries no mark.
Numbers a model copied along from a source are removed first; they count
another list. The report uses the same (`citeReport`).

**Pictures.** A slide that needs one is `illustrated-points`. What is not found
(or what only the person has) stays as an empty frame saying what goes in it:
"Put Figure 3.1 from your document here: …" (`frameUnfilled`). The editor and
the `.pptx` draw the same dashed frame; double-click, Enter, paste or a drop
fills it where it stands (`element.setImage`), and the picture stays through a
change of layout or theme.

## The report generator

`src/ai/report.js` is the report's half of the generation pipeline, mirroring
the deck writer's decomposition (`generate.js`): a plan call fixes the title
and which of the template's sections carry content, then one call per section
constrained to that section's own grammar. Depth is a parameter, not a second
generator — the same function with different schema bounds and a different
prompt:

- **full** — three-to-six paragraphs (target four) and a table where one earns
  its place;
- **brief** — a headline statement plus three short supporting sentences, never
  a table, and References capped at six entries.

Both densities write the same `decks/<slug>/report.yaml` shape and draw
unchanged through the renderer. The depth used is remembered in `meta.yaml`
(`reportDepth`) so a later `--generate` keeps the same budget.

**Sections the topic earns.** `sanitizeReportPlan` used to match every planned
name against the fixed eight and drop whatever did not match, so a section a
particular topic genuinely earned was unrepresentable however well the plan
argued for it. The planner is handed the structure the donor declares, may add
up to `MAX_CUSTOM_SECTIONS` (3) of its own, and those survive coercion.
Position is decided there because it cannot be recovered afterwards — sorting
by structure index says nothing about where a section that HAS no index
belongs. A custom section is anchored to the last structural section listed
before it, and the anchor is clamped away from the final structural position,
so a plan that puts an appendix after the References cannot produce a report
that fails on its own format.

**Every section knows what the others are for.** Each write call carries the
plan outline (the other sections and their focus) and the opening line of each
section already written — only prose that passed its own grammar, so a dropped
section is not fed forward as something to avoid repeating. The system prompt
had said "do not repeat wording already used in another section" while showing
the model no other section: the running report's `content` was built empty and
never filled, so only the title ever reached the message.

**Shared research orchestration.** The report generator reads the same
`research/notes.md`, the same approved `plan.yaml` and the same merged identity
the deck used — the outline gate is the human gate for both artefacts. A deck
built with research-source `none` has no notes file; rather than refuse, the
report briefs from `deck.yaml` slides (`deckFallbackText`), so a finished deck
can always grow its companion report with no new research pass. The model only ever sees a bounded excerpt of the
research (`excerptResearch` in `src/ai/research.js`); the full artefact stays
whole on disk, because a research pass can outgrow the model's context window
and an unbounded prompt collapses generation. Reachable as
`forge report <slug> --generate [--depth full|brief]` (CLI) and
`POST /api/decks/:slug/report/generate` (API, SSE like deck generation).

**Two extra doors on the same generator.** A report does not have to come from
a deck. `forge report-new <brief>` / `POST /api/reports` runs the standalone
flow — brief → research → `report.yaml` → `.docx`, no `deck.yaml` at all. The
template's section order is the structure, so no outline gate applies; the
generator is told `requirePlan: false` and derives its plan from the brief and
research. And the flow reverses cleanly: `forge deck-from-report <slug>` /
`POST /api/decks/:slug/report/deck` plans a *companion deck* from an existing
`report.yaml` and its shared research, routing the plan through the ordinary
outline gate and `/generate` path. That direction reads `meta.yaml` BEFORE
planning — its `maxSlides`, `slidesPerMember` and briefing reach `planDeck`,
because deck length is the one setting nothing downstream can repair — and
builds its brief from `presentSections`, so a topic-specific section's prose
is not the material silently missing from the companion deck. Both directions share `decks/<slug>/research/`,
so the deck and report agree by construction whichever way they were built.
A report-only deck (`meta.yaml` + `report.yaml`, no `deck.yaml`) appears in the
deck list with `deck: false` and opens the Report view.

## The report renderer

`src/report.js` is the opposite of the deck renderer. No themes, no layout
vocabulary — the whole job is matching the institutional template exactly,
because that is what is graded. The template's own `.docx` (gitignored
`reference/`) is the *donor*:

1. Load it with jszip (the `docx` package is generation-only and cannot open an
   existing file).
2. Take `word/document.xml` apart by string surgery: keep the `<w:document>`
   opening tag and the body-level `<w:sectPr>` verbatim, discard the body
   between them. The sectPr carries the header/footer references and the page
   geometry, so it is the whole chrome in one element.
3. Build a fresh body from schema-validated `decks/<slug>/report.yaml` plus the
   merged identity (meta.yaml over config, the same merge the deck uses): a
   cover page, a table of contents, and the report's sections in the order its
   own `order` field gives — falling back to the graded eight (Abstract →
   Acknowledgement → Introduction → Theoretical Background → Application →
   Future Scope → Conclusion → References) for a report that predates the
   field. Sections with no content are skipped gracefully; present sections are
   numbered 1..N.
4. Rezip. Every part other than the body survives byte-for-byte, which is what
   preserves the VML watermark and banner inside the headers, the footer's page
   field, the styles the generated tables reference, and all media.

The TOC's page numbers are real, not hand-typed: the render is two-pass. The
first pass renders to a temp .docx, `libreofficeToPdf` (a helper shared with
`src/preview.js`) converts it, pdftotext locates the page each numbered heading
lands on, and the final pass writes those numbers. The first section starts on
a fresh page like the donor's Abstract. Exactly ONE page break follows the
cover and ONE follows the TOC, and section 1 needs no pageBreakBefore of its
own — the doubled breaks the renderer used to emit produced blank pages 2-3
whenever a cover or TOC ended near a page boundary, and the single-break layout
is verified blank-page-free by rasterising a real report.

Content shape (`schema/report.schema.json`): a section is `paragraphs` plus an
optional borderless `table` (bold header, like the donor's own content table);
`References` additionally accepts `entries`. The renderer is depth-agnostic, so
both report densities — full and brief — draw through it without knowing which
they are.

**The section LIST is data, not a constant.** `buildBody` emits `content[name]`
for any name and always has — which is how the Image Credits appendix numbers
and paginates without being in the graded eight. What was fixed was the list,
and that belongs to whichever institution's template is installed.
`parseDonorSections` reads the donor's own numbered heading run (bold,
top-level, consecutive from 1) and `reportStructureForDeck` hands it to the
planner, cached per file mtime+size so a re-uploaded template is re-read. Bold
is the discriminator rather than numbering: a report's reference list is the
other consecutively numbered thing in the document and also starts at 1. Tables
are skipped so the template's own TOC is not read as a second copy of the
structure. A donor that declares nothing recognisable yields null and the
graded eight stand.

Because a report may now carry a section the graded list has never heard of,
its order stops being recoverable from the section names and is recorded in the
artefact as `order`. A section carrying content but absent from `order` is
still emitted — losing model-written prose to a bookkeeping slip produces a
`.docx` that renders and looks perfectly fine.

Reachable like the deck path: `forge report <slug>` (CLI), and on the API
`GET/PUT /api/decks/:slug/report` plus `POST /api/decks/:slug/report/render`
returning the download URL — the server stays a transport. `donorDirFor`
takes the account's own template, else the install's in `reference/`, else the
plain one that ships with the app (`packages/renderer-docx/plain/plain.docx`,
written by `tools/plain-report-template.mjs`), which names nobody. Two
templates in one place still fail loudly: nothing says which is right.

## The public site — the app with no server behind it

`app/web/site/` builds the landing page and a trial of the whole app into static
files, which `.github/workflows/site.yml` publishes to GitHub Pages from every
push to `main` (`npm run site`; about 12 MB).

It is the same React app. `site/main.jsx` replaces `window.fetch` for `/api/…`
with `site/server/`, which answers in the page: projects live in memory, and
themes, layouts, slide types, restyling, the `.pptx`, the script and the zip
are made by the same modules the server uses. `swap-plugin.js` puts small
stand-ins in place of the few that need Node (files, SQLite, Chrome), so
modules under `src/` that both use must keep their disk and database parts in
a file of their own (`stored-plates.js`, `asset-refs.js`).

What needs a model is played back from one recorded run (`site/recorded/`), and
says so: a bar stays on screen with a list of what is real. A subject of the
visitor's own is turned down with a way to the example and to the install page.
Nothing is kept past a reload, and a key is never accepted.

`site/build.mjs` prepares the data: themes, their painted grounds (Chrome, once
per theme), slide-type samples and two more presentations.
`test/public-site.test.js` fails when the app starts asking for something the
trial does not answer.

## Shared core, two front-ends

`src/` is the whole implementation. `app/server/` is a transport over it and
holds no logic; the CLI must be able to do everything the UI can, because the
pipeline has to run headless.

The orchestrator (`src/ai/pipeline.js`) is where the CLI and the API meet:
`createDeck` (brief → research → outline) and `generateFromPlan` (outline →
deck → render → rasterise) are shared, and the `forge` CLI plus the server's
SSE endpoints are thin wrappers. `src/ai/pipeline-cli.js` owns argument parsing,
terminal formatting and process exits; importing the pipeline never imports the
command adapter. Long-running calls stream Server-Sent Events
over a POST body; dropping the socket aborts the request via an
`AbortController`, so a vanished client stops the model call.

`createDeck` freezes the briefing into `meta.yaml` — team, guide, academic,
theme, max-slides, slides-per-member and now **density** — so the deck detail
can show what the deck actually is, and `generateFromPlan` re-loads that meta
so the per-member promise survives from plan to deck. The outline itself is
sized in `planDeck`: the max-slides budget counts **content** slides only, with
the title, section dividers and closing slide as structural overhead that
never counts toward it; a `slidesPerMember` briefing sizes the plan to the team
(N members × M each, capped by max-slides) and `trimContentToBudget` trims it
to that exact number. The budget is a two-way door: `mintContentSlides` GROWS a
thin outline (fewer sections than people, one slide per part) up to the
team-sized count before distribution, so a plan can never strand a presenting
member — the observed defect was 11 members and 10 content slides, the deck
jumping from the 10th member's slide to the closing. `generateDeck` then writes
one validated slide per plan entry, and the writer loop treats "no new valid
slide appeared" as a failure — an empty or mis-targeted op list would otherwise
apply as a no-op and silently vanish, so it retries once and then writes a
validating placeholder (`placeholderFor`): a degraded slide beats a missing
one, and a divider spec never degrades into a content slide. The writer's ops
are read tolerantly through `slideFromOps` (`src/ai/ops.js`): a model that
drifts toward `update_slide` without an index, or a full `slide` object on the
wrong key, is a correct-in-intent rewrite, not a failure to discard — the sweep,
convert and field-length rewrites all resolve through it.

A deck has a lifecycle that is also a disk boundary: `planning` means
`meta.yaml` + `plan.yaml` exist and no `deck.yaml` does, which is what makes the
outline gate enforceable — nothing renders until a human approves.

### Resumable generation — the run survives the socket

Generation is split into a **write half** and a **finalize half**, each
standalone so a dropped run re-enters only the stage that is left:

- `writeDeckContent` persists the *approved* outline to `plan.yaml` first (the
  resume contract), then checkpoints `deck.yaml` as each slide lands (the
  `onSlide` hook on `generateDeck`), writes a durable `.run.json` marker and
  sets `meta.status` to "writing". A dropped connection leaves a resumable
  deck, never a lost run.
- `finalizeDeck` runs the post-write pass — grounding, the field-length
  rewrite, trim, coherence, render, preview — and flips `meta.status` to
  "ready", clearing the checkpoint. It reads deck.yaml + plan.yaml from disk,
  so it can finalise a deck whose content is complete but whose run died before
  the pass (the "N/M written — finalize it" watchdog state).

The server no longer aborts a run when the SSE socket drops; that was the
"refresh restarted from slide 1" bug. Runs live in a slug-keyed in-memory
registry (`generationRuns` in `app/server/index.js`), a reconnect attaches to
the SAME run and streams its events (dedupe, not restart), and Stop is the one
explicit abort via `POST /api/decks/:slug/generate/stop` — the checkpoint
survives even that. `GET /api/decks/:slug` folds the registry over the on-disk
checkpoint into a `run` field (`{active, written, total, resumable,
needsFinalize}`), which is what lets the chat and deck views offer watch /
resume / finalize instead of a silent fresh run. The CLI mirrors the split:
`generate --resume` and a `finalize` command.

### The field-length pass — rewrite, never cut mid-sentence

`src/ai/fieldlength.js` runs after writing and after a density sweep, BEFORE
the deterministic trim. It renders to find slides the fitter flags below their
floor, walks each flagged slide's string fields against their per-field schema
caps (`fieldInventory`), and sends one scoped model call per slide: rewrite the
flagged fields as complete sentences within their caps — no ellipsis. The texts are
sent and returned by number, and each is accepted or refused on its own, so a
slip in one does not lose the rest. Only what
it cannot fix reaches the trim, and `shortenString` (`src/ai/trim.js`) now cuts
at sentence boundaries only: with no sentence end reachable it returns null and
the floor flag reports the slide rather than ship a mid-sentence "…". The two
together make the banned artifact unproducible.

### The chart-eligibility rule — an empty chart is unrepresentable

A `chart` slide with empty `values` is banned at every entry point: the
data-affinity steering tells the planner *and* the writer to choose chart only
when the research carries real numbers (and names the qualitative alternative
when it does not), `planDeck` coerces a proposed `chart` to `cards` below the
numeric-fact threshold, and the schema requires `series[].values` and
`categories` to be non-empty — so an empty chart fails validation and the
render gate refuses it.

## The chat, and what happens to a message

**A finished deck is changed in one place, by the editor's Assistant.** A
message typed in the chat of a finished deck opens its project
(`useEditorHandoff`) and is handed over in memory
(`app/web/src/lib/assistantHandover.js`, taken once, so a reload never sends it
again). The Assistant proposes, the person approves. If the project cannot be
opened the message goes back into the box. The chat keeps a line saying where
it went; it holds no pictures and no slide picker.

`runTurn` (`src/ai/turn.js`), which edits `deck.yaml` by validated operations,
is left only inside generation: the coherence pass and the critic use it.

A leading `/` in the input is parsed before anything is sent
(`lib/slash.js`): `/theme`, `/density`, `/slides`, `/papers`, `/report` and
`/help` map to direct actions with an inline confirmation, and an unknown
command gets a helpful reply instead of being forwarded as a prompt.

**The briefing is two forms, not fifteen cards.** Every question in
`app/web/src/lib/briefing.js` carries a `tier`. `required` — theme, length,
density and the research choice for a deck; depth, density, research for a
report — renders as one card with a single action. `optional` is everything
else behind one collapsed panel that skips in a click or opens to all ten
fields at once. It was a walk of fifteen questions, and a user who wanted none
of them still clicked through all fifteen; the count was never the defect, the
walk was. `tierQuestions()` also drops the preset field when the account has no
presets, and whatever a chosen preset already fixes.

Each field is the same card the walk used, in `embedded` mode: it patches the
briefing as it is touched and renders no footer, because the form owns the
action for the tier. Text commits on blur rather than per keystroke — the
briefing persists to localStorage on change. `briefTier(kind, step)` maps the
stored `briefStep` onto a tier, so threads written before the tiers still open.

**The briefing reaches the planner verbatim.** The full briefing record — team,
guide, academic, audience, emphasis, theme, density, branding, slide count — is
sent as an explicit "The user answered: …" block alongside the research brief,
and the planner is told to always produce a complete talk (title → intro →
body → conclusion/closing) regardless of what the brief says.

**Editing by hand happens in the editor**, on the project the deck became.

### Admin — RBAC, analytics and hosted toggle

`#/admin` (`app/web/src/views/Admin.jsx`) is the operator surface, for accounts whose `role` is `admin`; an address never decides it. `App.jsx` offers it in the account menu, and the view also handles a `403` from the API.

The HTTP server is composed in `app/server/index.js`, which keeps route order
explicit. `app/server/auth-routes.js` owns authentication and throttling,
`account-routes.js` owns provider keys, budgets and usage, `lifecycle.js` owns
public system routes, maintenance jobs, static UI hosting and boot diagnostics,
`workspace-settings-routes.js` owns presets, per-account identity and brand
assets, and account/operator report-template uploads, while `http.js` owns the
response wrapper. Business behavior remains in `src/`; these modules only
translate HTTP requests and register routes.

`admin-routes.js` owns administrative account, plan, quota, cleanup, storage
and health endpoints. It receives deck metadata and directory-size readers from
the composition root rather than reaching back into the entry point.

`artifact-routes.js` owns a deck's research, report, script, density rewrite
and downloads. `generation-routes.js` owns creation and resumable
generation, including the in-memory live-run registry. Shared SSE, render-queue
and metering guards are injected by the composition root.

The admin routes guard `GET /api/admin/hosted` / `POST /api/admin/hosted`
(`src/cloud.js:isHosted`/`setHosted` → `config/hosted.json`, file wins over env
for runtime flips), user role/deletion operations, deck inventory and aggregate
statistics. `published/` (`published/*.pptx|*.pdf|*.docx`) is the public
showcase, force-added via `!published/**` in `.gitignore:28` while private
`decks/*` stays ignored except `!decks/_public/**`.

Frontend `Admin.jsx` has five tabs — Overview (4 stat cards + `BarChart` for themes/owners + recent decks), Users (search, Make/Remove admin, Delete), Decks (search, all decks table), Analytics (total requests/slides/tokens, top users bar chart, limits grid), System (hosted/local switch with `forge:hostedChanged` + reload, backend health, disk/uptime, RBAC explanation). `SettingsModal.jsx:522` `HostedSection` (admin only) also toggles hosted and reloads, so Settings and Chat (`ChatView.jsx:1015` `hosted/local` badge + `944` `Local·Ollama`/`Auto·TCET` pill) stay linked.

### Published presentations — public without leaking private decks

`published/` holds the deck made in the README's film, as the app exported it:
the PowerPoint, its PDF, the Word report on the plain template and the speaker
script. `published/README.md` says how it was made. The directory is force-added
through `!published/**` while private `decks/*` remains ignored.

Theme selection is persisted in deck content. `writeDeckContent()` resolves an
explicit override first, then a resumed deck's theme, then `meta.yaml`; finalizing
uses the same precedence and writes the result onto `deck.yaml`. This prevents a
separate `generate` command from silently replacing a briefing choice with the
default theme.

### Security — no leaks

`FORGE_TCET_API_KEY` in `.env.example` is now `sk-change-me-tcet-key` placeholder, `config/hosted.json` is gitignored (`config/hosted.json`), `config/local.yaml`/`users.json`/`sessions.json`/`forge.db` stay gitignored. `git ls-files` shows no real `sk-` keys; `config/local.yaml` on disk holds the real `OPENCODE_GO_API_KEY` but is ignored. Chat normalization (`app/web/src/lib/chats.js:12` `normalizeChat`, `briefing.js:222` `echoAnswer` guard) and `ErrorBoundary.jsx:1` + `SlideSelectPanel.jsx:52` `PanelLeftClose` fix prevent the white-screen on existing chats; favicon regenerated from `logo.svg` (`app/web/public/favicon.png` 32 + `apple-touch-icon.png` 180).

## The grounding guard — research is the contract

`src/ai/grounding.js` runs after deck generation in `generateFromPlan` (and
again on the critic's output when the critic rewrites the deck). It walks every
slide's content, extracts the factual claims — numbers with units, years,
proper-noun phrases — and checks each against the research text the writer was
given. Anything it cannot find is appended to the slide's `notes` field as a
`[grounding]` line and surfaced in the render result's `problems[]`. It never
edits a number to make the check pass; flagging is the whole job.

Before it, `unsourcedInText` (`src/ai/chartfacts.js`) holds percentages,
multiples, amounts and decimals in slide text and report sections to the notes
and the brief: one more asking that names them, then the list point, sentence
or table is dropped. A slide or section is never lost over it.

The guard is deliberately conservative about what counts as a claim. Headlines
and standfirsts are the rhetorical frame, so their noun phrases are skipped
(their numbers still count). Names are only extracted from fields that carry a
real figure — a name tied to a number is a claim ("Inflation Reduction Act
unlocked 180 GW"), a bare card title or stat label ("Early Innovator") is not.
Without any research text the pass stays silent: flagging every number against
nothing would be noise, not honesty.

Because the research the writer sees is `research/notes.md`, and that file is
now user-editable from the deck detail's Research panel, the grounding contract
is: the notes are the ground truth, the user owns them, and the model is
flagged when it leaves them.

**Numbers are claims too.** The walker treats numeric values like any other
figure, so a chart series value or journey value the research never states is
flagged exactly like a fabricated percentage — the "are the graphs reflective
of real numbers?" check the user wants before presenting, not after. The one
structural exception is `depends_on`: integer indices that reference other
nodes, not measurements. `deckFigures` surfaces the same numbers to the
Research view as plain mono chips against the source table, so the cross-check
has a surface, not just a rule.

**Geometry is honest about what it measures.** A shape that looks like a
measurement only draws it when the data carries that measurement: the journey
renders a real line only when every stage carries a numeric `value` (any
unvalued stage switches the whole slide to a flat milestone rail, sentiment
colouring nodes categorically and never positioning them), and the funnel's
taper comes from real numbers only when every stage has one, otherwise
equal-width steps. Qualitative types keep their designed, clearly-illustrative
treatments — the rule is that a decoration must not pretend to be an axis.

**The research pass is deep, not one query.** `deepResearch` (`src/ai/research.js`)
expands the brief into 5-8 angle queries via the research role (keywords,
science, practical, regional, data, counterpoint; falling back to the brief
alone when the model is unavailable), runs each at a higher read budget than
the old single query, follows up the richest sources, then closes the gaps the
diversity guard finds (missing domains / missing academic voice) and the
examiner-gap pass raises. The model only ever sees a bounded excerpt; the
richer artefact stays whole on disk for the deck, the report and the user's
edits. **Papers are a toggle away.** `src/papers.js` queries arXiv and
Crossref for the brief, dedupes by canonical id, ranks by brief-term overlap,
writes arXiv IDs and DOIs into sources.json with `kind: "paper"`, and pulls the
top papers' full text (arXiv HTML) into the notes. Jina Reader
(`https://r.jina.ai/<url>`) is the second extraction path for JS-heavy pages,
gated behind `RESEARCH_JINA=1` so the local-first default is untouched.

**Results are judged before pages are read.** `rankResults` orders some 30
search hits by how far each speaks of the topic, a page needs at least two of
the topic's own words, and `shareOfNotes` divides the notes budget so one long
page cannot fill it. Without this the deck is written from whichever page is
longest.

**A source has to be about the topic, and nothing used to check.** `absorb`
filtered on fetch success, URL dedupe and a per-host cap, so a real run for a
solid-state battery deck took in Wikipedia's "India" (31,107 words) because one
angle query said "India", four Microsoft support pages, a Minecraft mod and
drugs.com on lithium the medication — five of twenty-one sources were about
batteries. `topicalDensity` now scores each page against terms derived from the
brief (`topicTerms`, so the code stays topic-agnostic) and `RELEVANCE_FLOOR`
refuses the rest.

It measures **density, not presence**, because presence cannot see the failure:
the India article contains five of the brief's seven terms — every
"mentions the topic" rule keeps it — at 0.4 hits per 1000 words against 35.6 for
a real battery article. A hyphenated compound is kept whole and never also
split, since "solid-state" split into "solid" and "state" puts an ordinary word
in the yardstick and collapses the margin. Off-topic pages are recorded but
never backfilled: a thin corpus is a worse deck, and a corpus about the wrong
subject is a deck about the wrong subject.

**Invented images degrade, never crash.** The renderer's `resolveAsset` returns
null for URLs and for files that do not exist, and every image layout already
draws a placeholder for a null source — so a model that puts
`https://example.com/x.jpg` in an image field costs one grey box, not a whole
deck that fails at write time. Both the planner and the writer are told to avoid
image-requiring types unless the brief names real files.

## What was asked for, read once

`src/ai/understand.js` turns whatever somebody wrote, and up to twelve files
they attached, into a brief with one model call. `packages/brief/brief.js` holds what a
brief is: its fields and how each is checked, the questions still open, the
answers folded in, and the arguments the pipeline takes. It asks no model and
touches no disk, so the browser and the server run the same code.

- **The model reads and is not believed.** Every line carries `from`: `said`
  (in the message), `document`, `kept` (saved from last time) or `assumed`.
  Code decides which, by finding the line's words in the message or the files.
  Names, roll numbers, the guide and the course must stand there word for word;
  names in a document count only from its opening pages, so a cited author is
  not a presenter. A setting (slides, text amount, sources) needs the exact
  words that asked for it, and a number must be the one in those words. What is
  not found is left out, never shown as known.
- **At most three questions**, the most telling first: who will listen (when
  neither the audience nor a level was said), what to make, who presents, the
  model's own (two at most, two to four choices, always room for another
  answer; a broad subject always gets one about itself), how many slides. When
  there are more than three, those the card already shows a usual value for
  give way. Only a missing topic must be answered.
  They are asked once; a line set by the person (`set`) survives a second
  reading.
- **What a small model misses is heard by rule**: the audience, how many
  pictures, "only these links", a paper's title and authors, who takes which
  part. A quote is proof only of the setting it speaks of (`SPEAKS_OF`): "no
  pictures" does not ask for little text.
- **Without the model** (its answer unusable, the service silent) the message is
  read by rule and the brief is marked `unread`. A refused key or a reached
  limit is raised instead: the deck would meet it too.
- **The person's own words go along** in the briefing, up to 4,000 characters,
  since fields lose how something was put.
- **Who covers what.** Everybody named a subject: those subjects are the parts
  and nothing is split by the model (`partsByPerson`). Only some did: each gets
  the part nearest to theirs (`ownersAsked`).

`POST /api/briefing/understand` streams it and creates nothing;
`forge read "<anything>" --upload <file>` prints it.

## What somebody asks to have read

`readings` in the brief: links, DOIs, arXiv numbers and titles of papers, found
in the message or typed on its line. `src/ai/readings.js` opens each one:

- a link is read whatever it is, a web page, a PDF or a document. On a shared
  server only addresses on the public web are opened, and the address is checked
  as it is connected to, so a redirect or a name that changes its answer gains
  nothing;
- a title is looked for at arXiv and Crossref, then at OpenAlex for a copy that
  stands open, then on the web. Every word of the title counts, and the authors
  when they are named: a paper called almost the same is another paper;
- these pages are `chosen`: first in the notes, never set aside as off the
  topic, and a talk may lean on one of them alone. The web fills in
  (`researchSource: "both"`) unless the person says otherwise;
- what could not be read, or only in its summary, is kept in
  `research/unread.json` and told above the outline, with the reason.

## Pictures from the person's document

`src/ai/document-pictures.js` finds the captioned pictures of an uploaded
`.docx` or `.pdf`. How a caption is recognised is `packages/brief/captions.js`,
the same for the plan, the pages and the editor.

- **Word**: the picture nearest above its caption (below it when the caption
  comes first), with the crop Word applies. A figure of several pictures, or one
  drawn in Word, is taken from the document's PDF instead.
- **PDF**: Poppler lays out the pages that have a caption and two that do not.
  What nearly every page repeats (watermark, letterhead) is set aside; the rest
  above a caption is cut out of the drawn page, so it looks as it does there. A
  figure made only of lines is taken when something other than words is in the
  gap above the caption.
- It runs after the upload has answered, one document at a time, waits beside
  the staged file and is copied to `research/figures/` when a deck is made.
  A failure only means nothing is offered.

An empty frame reading "Put Figure 3.1 from your document here" opens with that
picture shown and **Use this picture**; nothing is put on a slide unasked.

## Upload-only research — the user's file is the source of truth

Since 2026-12-23 `upload` may be a list, each file its own source, and
`researchSource: "both"` adds the web to them; a search that fails or finds
nothing leaves the files standing and says so (`files_only`). On the command
line that is `--upload` with `--research`.

The briefing's research question is a three-way choice — Web search (default) |
My uploaded file (no search) | No research — and the upload path is a new
intake seam, not a fork in the pipeline. When the file wins, the research pass
is skipped entirely (no SearXNG, no arXiv/Crossref, no Jina) and the document
becomes `research/notes.md` verbatim, marked `kind: "user-provided"` in
sources.json, so everything downstream — planning, writing, the report, and
the grounding guard — works on exactly the text the user gave.

`src/ai/upload.js` owns the intake:

- **Conversion.** md/txt are decoded directly (with a binary sniff so an
  executable renamed `.txt` fails loudly); docx/pdf go through LibreOffice
  headless to text (the same private-profile + absolute-path discipline as the
  preview rasteriser). Caps: 25 MB and 60k words, rejected before staging.
- **Staging.** The converted document is staged under a token in gitignored
  `config/uploads/` (swept after 48h), so a large file never round-trips
  through the browser or localStorage — the briefing holds `{token, name,
  words}` and the plan resolves it once the deck's slug exists. The CLI
  (`forge new/report-new --upload <file>`) passes `{name, text}` inline
  instead; `resolveResearchSource` in `src/ai/pipeline.js` normalises both.
- **Server.** `POST /api/briefing/upload` (session-gated like presets) accepts
  md/txt/markdown/docx/pdf raw bytes, validates extension + size + readability,
  stages, and returns the token; the plan's `createDeck`/`createReport` accept
  `researchSource` + `upload`.

The grounding guard becomes strict fidelity automatically: its label names
"your uploaded file" instead of "research/notes.md" when `meta.researchSource`
is upload, so the speaker's notes state the contract. The upload is visible and
editable in the existing Research panel before generating — notes.md was always
user-editable, and in upload mode it IS the user's document.

## The coherence pass — every slide must serve the deck's topic

Grounding proves the facts; coherence proves the argument. A slide can be
perfectly grounded and still not belong — the soft-skills deck shipped a
flight-attendant demographics chart inside a first-impressions deck, real data
with no link to the deck's point, and a presenter could not voice the "so what".

`src/ai/coherence.js` is the post-generation review that catches this. After
generation (`generateFromPlan`) and after a density sweep (`sweepDensity`) it:

1. **Reviews** the finished deck, every slide in full and in order, beside the
   argument it was planned to make. A slide is flagged for *topical drift*,
   *framing* (data without a point), *repetition*, or a *break* (it uses what is
   not yet explained, or its items do not prove its headline). Repeated
   headlines and sentences are also found by code (`repetitionFindings`).
2. **Rewrites** each flagged slide by itself through `runTurn`, so one bad
   rewrite does not cost the others, capped at two rounds.
3. **Re-grounds and re-trims** the fixed deck, so a fix never trades a
   coherence problem for an ungrounded claim or an overfull slide.

The writer prompts carry the framing rule as a first line of defence: the
headline is a claim, the body is its support, and a grounded fact that does not
serve THIS deck's argument is not used — even if it is in the research. The
report section writer carries the same rule, and the report planner must agree
with the deck's approved outline, so both artefacts stay coherent with the same
topic.

## The speaker-script generator — the coherence pass's downstream

The coherence pass asks "is there a 'so what' the presenter can voice"; the
speaker script is where that voice lives. `src/ai/script.js` writes
`decks/<slug>/script.md`, the words each presenter says aloud for every slide:
60–90 seconds of spoken prose per content slide, in the presenter's voice,
bridging the slide's bullets to the deck's argument and voicing the connection
the slide only points at, grounded in the same `research/notes.md` the deck was
written from, and given the talk's argument and the line that leads into each
slide. It rides the same decomposition as every other writer — one
small-grammar call per slide (a single `words` string capped at 1999 chars) —
and is deliberately a button, never automatic: the user asked for it "at the
end if I want", so Export's "Speaker script" item and the deck-detail Script
panel both generate on demand, and a per-slide Regenerate rewrites just that
slide's words after an edit.

`script.md` is plain markdown with an invisible `<!-- slide:N -->` marker per
block. A regeneration replaces exactly its own block and rebuilds the file from
the deck's slide order, so a deleted slide drops its block and unwritten slides
stay blockless (the panel shows them as "not written yet" with a regenerate
affordance, never placeholder text). The API mirrors the sweep (SSE, abort-on-
disconnect): `POST /api/decks/:slug/script` with an optional `index`, plus
`GET` returning per-slide blocks; the CLI is `forge script <slug> [--slide N]`;
and the existing title-naming download route gained a deck-root fallback so
`script.md` (a content artefact living beside deck.yaml, bundled in the .zip)
downloads like any other file.

## The placeholder gate — a degraded slide must never ship as content

When a slide's generation fails (cut-short JSON, a model that never lands a
slide), the writer writes a validating placeholder so the deck stays whole and
the promised count holds. The placeholder used to read like real content —
"Details in the full briefing." sailed into committed decks.

`src/placeholders.js` is the single seam that recognises placeholders by their
marker text (current and historical phrasing), and three layers make them
impossible to miss:

- **The render gate.** A real render (`write: true`) of a deck with any
  placeholder slide throws, returning a 422 that names every placeholder slide.
  The trim loop and preview pass render in-memory so audits still run; only
  shipping is refused.
- **The problems list.** `generateDeck` gives each surviving placeholder one
  dedicated regeneration attempt after the write loop, then flags any that
  remain into `problems[]` ("slide N (bullets) is a PLACEHOLDER — it must be
  regenerated before this deck is presented").
- **The deck view.** A red "Needs regeneration" panel lists every placeholder
  slide with a per-slide Regenerate button (a scoped chat turn that rewrites
  the slide from research), plus a badge on each affected slide card.

## Level — who the talk is pitched at

`packages/brief/levels.js` holds the five levels: `curious`, `new`, `basics`,
`deep`, `decide`. They are named by what the listeners know, never by a school
year. The app guesses one from the request (`levelSaid`) and the person changes
it in the brief, where each stands with its meaning and one sample sentence;
`--level` on the CLI, `meta.level` in the deck.

Each writing step is told the level in the same words (`levelNote`): the talk,
the slides, the report and the script. A level sets the words, the facts and
the order of the talk, **not how full a slide is**: every level proves a point with three or
four facts (`factsWanted`, `amountNote`), and a slide that leaves some out is
asked for once more. `tooHard` measures the text of the two easiest levels, the
slide as a whole and each longer line by itself.

The research follows the level too. `seek` says what is searched for and in
which words; each page read is asked who it is written for, and pages for other
people are set aside where enough are left (`pagesForLevel`). Papers are read
for `deep` whether or not they were asked for. `shape` is the order such a talk
goes in: a child starts from something seen, a specialist from the open
question, somebody who decides from the choice.

A plan is checked against what was asked: a subject of the request that no part
speaks of (`unsaid`) and a talk that stands on one source where four or more
were read (`leansOn`) are both sent back once. `unfinishedLines` finds
sentences that stop before they have said anything.

A slide that still says little is set to fill its room by the compiler: text up
to 24 pt (`ROOMY_BODY`, `linesRead`), cards that grow with their text
(`filled`), a short list on a panel. That is geometry, so it is never asked of
the model.

## Image supply — the model describes, the app fetches

The three-layer rule says the model never writes layout. It also never writes a
URL, and images are where that is hardest to hold: a writer asked for a picture
will happily produce `https://example.com/x.jpg`. The seam that resolves this is
a **description, not an address**. When a slide wants a picture the writer emits
`[image] <description>` into `notes`, and the sanitisers in `src/ai/generate.js`
rewrite any URL it invents into that same shape. Everything downstream works
from the description.

`src/ai/images.js` closes the loop. How many is the person's choice,
`meta.imageSupply`: `none`, `few`, `auto` (where one says more than words) or
`all` (`--images` on the CLI). It runs in `finalizeDeck` after the coherence
pass.

Any slide can carry one, not only the picture types. A slide's `picture` becomes
an image block with `mediaRole: "beside"`, and `picturePlaces()` in
`packages/compiler/mechanisms.ts` decides where it stands (left, right, a band
above or below, one place in a grid) by the slide's own arrangement and what
stood beside its neighbours. Layout in the editor adds or takes away the
picture and moves it (`layoutHint.mediaSide`), which is a change of intent.

Where nothing free fits, the slide keeps an empty frame (`frameUnfilled`)
saying what belongs there, with a link to a page that has it, found by image
search. The picture itself is never fetched from such a page: the person opens
it and decides.

**Sources are chosen by one property: they state the licence themselves.** An
image whose rights cannot be established is unusable in an academic submission,
which rules out the obvious candidates — SearXNG normalises the licence out of
every image row (including its own `openverse` engine), and the Unsplash Source
API is retired. So:

- **Wikimedia Commons**, primary. Reports `License` and `AttributionRequired`
  per file, has no punitive rate limit, and is deep in technical figures where
  photo aggregators are empty. `iiurlwidth` rasterises SVG server-side, so a
  vector diagram arrives as a PNG the renderer can place.
- **Openverse**, secondary, for photographic breadth. Its anonymous search
  allowance is small (ten a day when measured on 2026-12-26) and it then asks
  for a wait of hours, so a site that asks for more than five seconds is left
  alone until that time has passed. `OPENVERSE_API_TOKEN` raises the allowance.

**Licences rank, they do not filter.** `licenceTier` maps both upstreams'
vocabularies onto: 0 public domain and CC0 (nothing owed), 1 CC BY, 2 CC BY-SA.
NonCommercial, NoDerivatives and unreadable licences are refused outright.
Ranking rather than restricting is what gives the widest pool without silent
legal debt — a public-domain image is taken when one exists, and a CC BY one is
taken rather than leaving the slide bare, with the credit written down either
way. `assets/auto/credits.json` is the machine record the cache reads back from;
`CREDITS.md` is the page a person can paste into an appendix.

**The credit has to reach a reader, or the licence ladder bought nothing.**
`src/credits.js` is the shared vocabulary — it lives in `src/` rather than beside
the supply because `src/ai/report.js` already imports `src/report.js`, and a
renderer reaching back into the model layer would close that loop. It is read by
three surfaces, and they are not alternatives:

| Seat | What it carries | Why it is not enough alone |
|---|---|---|
| Research view (`ResearchView`) | every credit, full table, with the report's omissions marked | lives in the app |
| Report (`src/report.js`) | an `Image Credits` appendix, citable sources only | nothing if the deck is presented without its report |
| The deck (`attribution` slide) | only what owes attribution | — the only copy that survives the `.pptx` leaving the app |

`isCitable` splits provenance a report can name from a stock photograph.
Openverse aggregates 52 providers and 42 are museums, national libraries,
archives, government agencies and scientific registers, so the *denylist* of
consumer upload platforms is the short and stable half. It fails open on
purpose: an allowlist would drop a legitimate museum the day one is added, and a
missing credit is worse than a generous one. The named cost is `flickr`, which
carries real government photostreams the provider name cannot distinguish — those
are excluded from the report and still shown in the app.

The report's appendix rides `present` rather than joining `REPORT_SECTIONS`:
that list is the structure the planner writes prose into, and asking a model to
author the provenance of files it never saw is how invented citations get in.
Riding `present` is all the TOC row and the two-pass page locator need. The deck
slide is appended after presenter assignment — back matter takes no presenter —
and outside `maxSlides`, because a credit the licence requires is not content
competing for a slot.

**Queries widen; they are never passed through.** Both upstreams AND their
terms, so a written description returns nothing (`"electrolysis cell diagram"`
→ 0, `"electrolysis"` → 240). `queryLadder` steps from the full phrase, to the
phrase minus the picture-kind words (`diagram`, `photo`, `schematic` — generic
vocabulary, never topic knowledge), to the two most distinctive terms. It stops
at the first rung that lands, and it **stops at two terms, never one**: a
single-word query has lost the subject, and measured against the live upstreams
it fetched the planet Jupiter for a V2G bus depot, an 1898 lithograph of human
anatomy for `anatomy`, an abandoned bus in the Atacama for `bus`, and a musical
notation mark for the product name `fermata`.

**And the result is checked against the request, which nothing used to do.**
`rankCandidates` orders by licence tier and pixel width, so before this a
correctly-licensed 4000px picture of the wrong thing won every time.
`rankBySubject` makes topical relevance the primary sort key with a floor: a
candidate must match a majority of the description's terms — at least two,
never more than three, because a description carrying a product name and a
model number can never be matched four ways by an archive photograph. Terms are
matched on a trimmed stem so `buses` finds `bus`. An untitled candidate cannot
be judged and is refused.

The errors here are not symmetric, and that is what sets the threshold. A wrong
picture ships on a submitted deck; a refused one leaves a seat that renders as
the ordinary list the slide already is. **A low fill rate is the intended
outcome**, not a failure.

**Seating is lossless or it does not happen**, and this is the part the schema
alone cannot decide. `image`, `image-text`, `hero-image` and `image-grid` all
*require* their image field, so a validated deck never contains one waiting to
be filled. That was once the whole problem: measured across 73 types, exactly
**one** (`testimonial`) declared an optional `image`, so `[image]` notes landed
almost entirely on types that could not carry a picture at all — on one real
deck, the single note in 22 slides was on the TITLE slide.

`illustrated-points` exists to be the seat. Three to six points and an OPTIONAL
image: the writer produces it empty and the slide is finished, rendering as an
ordinary full-width list; a supply fills the same slide later and the points
move to a column. Neither state is a degraded version of the other, and the
layout branches on whether an image was *asked for* rather than whether one
resolved — collapsing those dropped `caption` silently whenever an asset was
missing, a credit vanishing with the picture it credits.

Three ways in:

- **An optional seat** (`illustrated-points`, `testimonial`) is filled in
  place. `imageSeat` derives these from the schema, so a new image-carrying
  type is seated the day it is added.
- **Otherwise the slide is promoted to `image-text`** — but only when its list fits that
  type's four-line body. This one runs without a human watching, so it may not
  drop a point the writer meant to make.
- **An EMPTY SEAT is itself a request.** Waiting for the writer to say
  `[image]` does not work: run end to end, the planner seated a beat, the
  writer produced a good slide, and never wrote the note — so the supply had
  nothing to look for. What to photograph is asked directly instead, of the
  `utility` role, as a literal short subject with a *minimum* length as well as
  a maximum (told "six words at most" the model answered "bus", and the search
  obliged with an abandoned bus in a desert). A headline cannot serve: it is
  written to be read, and "The Physical Anatomy of a V2G Bus Depot" searched as
  a picture returns human anatomy.

**Which beats get a seat is decided in the plan, not asked for.** Across seven
planning samples and three promptings a local qwen3.6 chose `illustrated-points`
zero times; told to "include two or three" it complied and the deck's variety
collapsed from 17 distinct types to 10. So `seatIllustratedBeats` assigns them
after the outline returns, the way presenters and the structure contract already
are: list-shaped beats only, one per section, three per deck, and none at all
when nothing in the deck looks showable.

Then two gates, because "lossless" means the words survive *on the page*:

- **Schema.** The errors on the touched slide before and after. Not whole-deck
  validity: real generated decks arrive slightly invalid (`loadDeck` warns on
  an over-long field rather than refusing), and a global gate reads those as
  this slide's fault.
- **Fit.** `image-text` draws `body` in half the width a full-bleed list gets,
  so four comfortable bullets can overflow with every cap check green. The
  supply sweeps its own result over `COVERING_THEMES` and gives the picture back
  on any slide that does not fit cleanly — the covering set rather than the
  deck's own theme for the reason `trimDeckToFit` sweeps every theme: the theme
  is switchable afterwards.

A slide that fails any of this **keeps its `[image]` note**, so the deck page's
"add image" prompt still offers the manual door, and the reason lands in
`problems[]`. Manual upload always wins: it targets the slide directly and
leaves no note for this pass to find.

## The V2 slice — intent, scene, and two consumers

This introduction records the original V2-0 slice. Later V2 sections below and
linked editor/persistence/workspace records supersede its original deferrals:
commands, editing ownership, locked chrome, fitting and durable projects now
exist. Do not interpret the seed slice's limitations as current missing work.

Beside the legacy pipeline and sharing none of its code
paths yet, `packages/` holds the first agent-native primitive:

- `packages/model/` — `DeckIntent`/`SlideIntent`/`ContentBlock` (Layer A,
  no coordinates/colours/fonts by schema construction),
  `SlideScene`/`SceneElement` (Layer C, canonical inches on the same
  13.333×7.5 canvas as chrome), the `managed|customized|detached`
  layout-state contract, command types with apply/inverse shared by human
  and agent edits, a `DesignSystem` read-only view over `themes/*.yaml`
  tokens, and a legacy bridge (six types map, the rest report `unmapped`
  rather than degrade). JSON Schema + ajv at the boundary; strict
  TypeScript (`intent.ts`, `scene.ts`, `commands.ts`,
  `validate.ts`) imports compile-time types generated from the schemas
  (`intent.generated.ts`, `scene.generated.ts`, plus Slice B's
  `project`/`artifact`/`file`/`source` contracts), all checked in and
  drift-tested, executed natively by
  Node 24 with no build step and gated by `npm run typecheck`. Detached means
  compiler-hands-off, not read-only: manual commands apply, locked
  elements still reject, recompilation returns the scene untouched.
- `packages/compiler/` — deterministic intent-to-scene for six recipes
  (title, content, comparison, media, chart, process). Recompilation
  preserves `customized` geometry by `semanticRef`, carries human-added
  elements forward, and returns `detached` scenes untouched.
- `packages/core/` — canonical deterministic primitives: `fit.ts`
  (measurement and shrink-only fitting with an explicit diagnostics
  sink, no process globals) and `chartpalette.ts` (contrast, palette
  generation, monochrome ramps, series differentiation). `src/fit.js`
  and `src/chartpalette.js` are thin compatibility facades delegating
  to core, so every legacy layout and the full legacy suite run
  unchanged. Scene dimensions live once in
  `packages/model/scene-constants.ts`, drift-tested against the schema
  consts. `test/v2-core-boundary.test.js` enforces package import
  directions with the TypeScript parser (self-tested, fail-closed).
- `packages/core/layout.ts` — canonical layout vocabulary (`AXES`,
  derived defaults, strict `resolveLayout` with legacy error wording),
  policy projections over `ResolvedLayout`, and `frameGeometry` over an
  explicit final frame (no wide-type knowledge, no brand/identity).
- `packages/core/geometry2d.ts` — `orthogonalFootprint` (verbatim
  90/270 legacy semantics, explicitly not general rotation).
  `src/composition.js` keeps its cache, wide-type rule, and drawing
  while delegating resolution/geometry/policy; `src/geometry.js` keeps
  its watcher while sourcing footprint math and canvas dimensions from
  the canonical modules (chrome import removed).
- `packages/core/design.ts` — pure `normalizeDesign({theme, style?,
  mode})` producing the schema-backed `DesignSystem` (palette, surfaces,
  roles, grid, shape, shadow, chart passthrough, layout preferences,
  decor — no `raw`, no paths, no renderer options, no voice) from parsed
  theme documents; raw filesystem+YAML reads live in
  `src/theme-loader.js`, which legacy `src/theme.js` also delegates to
  while keeping its own output shape. The compiler consumes normalized
  roles/palette/margins with byte-identical scene output.
- `packages/core/chrome.ts` — renderer-neutral chrome geometry/policy
  (branding modes, banner/crest placement, top-right reservation,
  luminance rule, footer plan with 0..1 opacity); `src/chrome.js` keeps
  brand probing, identity mapping, type-set suppression, and PptxGenJS
  drawing while delegating the plan to core. V2-3 will emit chrome as
  locked compiler-provenance scene elements; no renderer chrome API.
- `packages/renderer-pptx/` — canonical `renderPptx(scenes, options)
  -> Uint8Array` (strict TS, fresh presentation per call, document
  metadata in options) with `node.ts` as the explicit Node-only file
  adapter; generation is in-memory, persistence is the adapter's job.
  Fail-closed export preflight (V2-5A): `preflightScenes` +
  `ExportUnsafeError` refuse contract-invalid scenes, multi-series
  pie/doughnut, and empty chart/table payloads before any byte is
  generated — the renderer projects valid scenes or refuses, never
  silently drops data.
  The V2-PPTX-ID correction normalizes nonvisual IDs after library serialization:
  it preserves each first occurrence and reserves all valid IDs before assigning
  unused numeric IDs to later duplicates. Native XML/content/relationships remain
  unchanged; an ambiguous connector/animation shape target refuses export.
  Already-unique archives retain their original bytes. This is generated-output
  correction, not an imported-PPTX repair service; source `45c2c4c` is
  independently accepted, with
  [native/visual preservation evidence](history/V2-PPTX-ID-EVAL.md). The scene remains
  the only document authority.
- `packages/renderer-docx/` — `renderDocx(report, donorBytes, options)
  -> Uint8Array` (strict TS): deterministic OOXML body builders,
  donor-bytes surgery preserving package chrome, pure pagination-text
  search; no filesystem, identity loading, credit reading, or
  LibreOffice/Poppler. `ReportSpec`, section vocabulary, and validation
  are model-owned; cover identity and normalized credits are explicit
  render context; the section list is derived, never caller-supplied.
- `packages/editor/` — the browser renderer (SVG projection plus a
  direct-manipulation demo) consumes the same scene object. Text, chart
  series data, and tables survive as editable OOXML; empty image sources
  degrade to a labelled seat, never a dead deck.

Proven by `test/v2-*.test.js` (133 tests: contracts, determinism, bounds,
preservation including family-change geometry survival, legacy mapping,
generated-type drift, domain validation, design goldens, renderer
bytes/metadata/adapter, report spec/domain, renderer-docx bytes/parity,
composition planning, mechanism scenes, scene sensitivity, unzip-and-assert
text/chart survival) and
by rasterised reads of all six recipes (`tools/v2-slice.mjs` across six
representative themes). The generator emits structural types without
giant `maxItems` tuple unions (`maxItems: -1`); maximum lengths stay
enforced by AJV. Known slice limits live in the V2-0 roadmap entry:
cards span full content height, plate themes resolve through the
`src/v2-plates.js` adapter seam (V2-3F-5), text budgets
are fixed fractions awaiting `src/fit.js` integration; inline human
text edits and human deletes have no persistence semantics yet by
explicit V2-5 design deferral.

## V2 backgrounds — native decor, card alpha, adapter plates (V2-3F-5)

Layer C carries three background truths, all resolved by the compiler
from renderer-neutral inputs, all projected behind editable content
by both renderers:

- **Flat ground.** `background.fill` — the palette ground on a content
  slide; the theme's own `surfaces.title` and `surfaces.section` ground on a
  cover or a divider. `designForSurface` gives everything drawn there that
  surface's ink, and a card and a line taken from its ground.
- **Native decor.** `background.decor` — theme-owned shapes resolved
  from `DesignSystem.background.decor` (with alpha), drawn after the
  slide background and before every element. Dressing lives in the
  background rather than as elements so QA geometry, semantic
  projections, and block representation cannot mistake it for content,
  and recompile preserves it wholesale like the fill.
- **Plate asset.** `background.image: {src, hash}` — an opaque
  renderer-ready reference (hash-pinned data: URI) copied verbatim
  from the adapter's per-surface seam. Surface selection follows the
  composition family (opening/closing dividers read title ground,
  transitions read section ground, everything else reads content),
  never theme names.

Both renderers project one canonical background layering —
`flat fallback → plate asset → decor → editable elements` — so a
scene carrying an image and decor together can never hide its
dressing in one projection and show it in the other. No current
theme combines both fields; the order is pinned by a constructed
scene test regardless.

Card tiles resolve the declared `shape.cardFill` with its alpha
instead of the flat surface, mirroring the legacy card helper;
table headers resolve the same color but stay opaque (data-density
readability, and the accepted 3F-4 contract stays byte-identical).
Element `shape` carries optional `fillAlpha`/`strokeAlpha`, projected
as OOXML transparency and SVG fill-opacity.

The raster path lives entirely outside the deterministic packages in
`src/v2-plates.js`: theme documents load, plate templates interpolate
against mode-resolved tokens plus DesignSystem panel geometry, and
the existing sandboxed plate pipeline screenshots them. The compiler
never imports it (boundary-tested); chrome contrast plans against the
sampled plate corner per surface. Theme plates reference only
embedded data: assets, so resolution has zero network surface, and
hostile templates (scripts, remote/file references) fail explicitly
before reaching Chrome.

Deliberately deferred: shadow projection (declared widely, projected
nowhere — a real channel, not a constant tweak) and live frost over
native cards (the baked panel plus flat translucent fills is the
honest static approximation).

## V2 quality measurement (V2-3A)

Measurement precedes mechanism. `packages/core/scene-quality.ts` owns
the finding contract (`L1` defect vs `L2` advisory, stable codes, no
scores) plus meaning-preserving scene projection and geometry/identity
checks; `packages/compiler/quality.ts` owns intent→scene integrity
(block representation, chart fidelity), deck analysis, and
counterfactual sensitivity comparison. Benchmarks and the versioned L3
rubric live as test fixtures (`test/fixtures/v2-quality/`), never in
production schemas. Recorded V2-2 baseline: semantic-only intent
differences are compositionally invisible (all five counterfactual
pairs indifferent), and stat/table/quote blocks can vanish silently —
measured, not yet fixed. A byte-identical compiler-output regression
proof guards the measurement work itself.

## V2 semantic ownership (V2-3B)

Layer A fields and who owns their meaning. The deterministic compiler
parses none of the free-text fields — no keyword matching anywhere.

| field | semantic question | author | deterministic consumer (V2-3C+) | evaluation consumer | durable? |
|---|---|---|---|---|---|
| audience/objective/narrative/designDirection | who/for what end/in what frame | agent | none (consequences only) | planner, L3 judge | rationale |
| purpose | why this slide exists | agent | recipe/semantic use | judge grounding | yes |
| takeaway | the one assertion to leave behind | agent | emphasis contract | narrative QA | yes |
| visualDirection | why this composition | agent | none (rationale) | honored-request heuristic | rationale |
| rhetoricalRole | argumentative function | agent | section treatment, placement | coherence | yes |
| relationship | content relationship to preserve | agent | recipe selection | judge | yes |
| layoutHint.recipe/mediaSide | pinned override | agent/user | compiler override channel | — | yes |
| sourceRefs | coarse slide bibliography | derived | bibliography render | grounding scope | derived |
| speakerNotes | spoken/recorded words | agent | PPTX notes, script | judge context | yes |
| emphasis | dominant/supporting/context | agent | visual hierarchy | judge | yes |
| evidenceRefs | which sources support this block | agent | citation rendering, resolvability | grounding | yes |
| outcome | favorable/unfavorable/mixed/neutral vs objective | agent | tone/annotation | polarity checks | yes |
| uncertainty | qualified/mixed/inconclusive/contested | agent | annotation requirements | polarity checks | yes |
| mediaRole | evidence/explanatory/decorative | agent | media treatment | judge | yes |
| measure | trend/comparison/composition/distribution/association | agent | encoding choice | honesty checks | yes |
| chartKind | explicit encoding override | agent | renderer (within honest set) | compatibility check | yes |

Orthogonal by construction: emphasis (importance) ≠ outcome
(evaluative) ≠ uncertainty (epistemic) ≠ rhetoricalRole (placement).
A catastrophic, well-established experimental failure is
`evidence`/`primary`/`unfavorable`/uncertainty-absent — intentionally
expressible. Likewise `mediaRole` (how composition treats the visual)
≠ `evidenceRefs` (where support comes from), and `measure` (what must
be communicated) ≠ `chartKind` (requested encoding).

## V2 composition planning (V2-3C)

`DeckIntent → DeckCompositionPlan` is deterministic, ephemeral, and
recomputed: per-slide family (12 selectable; taper/timeline/
set-overlap/term-glossary deferred for lack of semantic justification),
variantKey (compiler-private), density class, emphasis/media/outcome/
caveat/takeaway treatments, and section breaks. Precedence is honesty
> override > carrier > relationship > role > shape; rhythm only moves
weak generic streaks to truthful alternatives. Free-text fields never
reach the planner (proven by test). The six-recipe scene compiler does
not consume the plan yet — that wiring is V2-3D.

### A person's layout choice

A slide's family can be chosen after the fact, in the editor (Layout ▾)
or by the Assistant (`change_layout`), but only as a change to the
slide's *intent* — a relationship, an arrangement, a flow direction
(`packages/compiler/layout-choice.js`) — never as coordinates. The
choice is kept on the scene as `layoutChoice`, not in the stored intent,
so undo, History and autosave treat it like any other edit, and a theme
change (`src/projects/retheme.js`) applies it before compiling. Changing
layout drops moves the person made to compiler-owned elements in the old
arrangement and carries everything else (`src/projects/slide-layouts.js`).
Rewriting a slide's content or regenerating the deck compiles from the
new intent and does not carry the choice.

A bulleted slide holds one block with many points, which only a list can
arrange, so its points are first made blocks of their own (`spreadList`) and
the same choices follow. Words, sources and edits go with the points
(`moveWords`).

An edited paragraph is carried whole, paint included. After a change of theme
`src/projects/repaint.js` compares it with what the old theme would have drawn:
a colour or typeface that is still the theme's becomes the new theme's, and one
the person picked stays.

## V2 composition mechanisms (V2-3D)

`DeckCompositionPlan` is now consumed by canonical compilation:
`compileDeck` plans first, then `compilePlannedSlide` realizes twelve
families (divider/prose-list/card-grid/comparison/data-table/metric/
chart/sequence/hierarchy/media-led/framed-prose/escape) as editable
scene primitives with stable family-independent carrier IDs
(`slide:block:content`). Taper/timeline/set-overlap/term-glossary stay
deferred. Every authored block gets a primary carrier or compilation
is refused; customized geometry survives family changes via exact-ID
then semanticRef+kind matching; detached stays authoritative. Charts
default honestly from `measure` (comparison→bar, trend→line,
composition→doughnut); distribution/association fall back to exact
editable tables. Outcome is structural tone, uncertainty is visible
badges, takeaways render as headline/verdict/annotation.

## V2 resolved typography + fit (V2-3E-1)

Because SlideScene is the visual source of truth and renderers never
receive DesignSystem, the typography used for fitting is resolved into
Layer C: every compiler TextRun carries `role/family/weight/size/
tracking/line` (plus `transform: upper` where the role declares it)
resolved from its DesignSystem role by one helper
(`packages/compiler/typography.ts`), and the fitter and the emitted
run derive from that same object. Fitting chooses sizes inside
mechanism-owned geometry — it never repositions later elements with
`heightOf`/`lineCount` arithmetic. It is shrink-only with the role
floor as a stop (never a grow target), guards the longest word as well
as the wrap height, and never truncates: overflow stays complete,
clamped at the floor, with a deterministic FitDiagnostic exposed via
`compileDeckDetailed` (V2-3E-2 turns diagnostics into QA policy).
Customized geometry is preserved exactly and refit against the
preserved box; detached scenes return untouched. PPTX projects
family/size/weight/tracking/line/uppercase with no client autofit;
the SVG projection reflects the same fields. Native table cells and
chart internals remain unfitted by this slice, recorded for later
closure. Chrome emission and broad QA remain V2-3E-2/3E-3.

## V2 comparison capacity (V2-3F-7)

The comparison family measures demand before dividing its region:
each side resolves its nominal text height at the carrier width
(insets, cautionary-rail narrowing, and caveat bands included)
through the fitting layer's `nominalContentHeight`, plus card
chrome, under a card minimum; support blocks resolve measured text
demand, real natural height for tables, or the card minimum for
charts and images whose aspect the compiler must not probe. Sides
are served first at demand with peer-row alignment (a row takes
its maximum); support shares the remainder. Headline, verdict, and
annotation reserves are unchanged, fitting runs after final
geometry, and genuine overflow still diagnoses honestly — nothing
shrinks below its floor, nothing is truncated or omitted. Scarce
space splits proportional to need. Measurement never enters
mechanisms as copied arithmetic; no free text is parsed; no new
intent fields, families, or QA policy were added.

## V2 table and chart internals (V2-3F-8)

Tables resolve true per-cell demand: every cell measured at its
resolved column width (`\n` segments independently, headers at
bold advance) through the fitting layer, rows taking wrapped
heights, columns recorded once in the contract so both renderers
divide from the same numbers. Charts carry resolved label
typography (caption family, nominal size, muted ink) projected to
native axis/legend options and the SVG preview alike. Overflow
diagnoses per cell and per label as L1 `table-cell-overflow` /
`chart-label-overflow` — text stays nominal and complete, squeezed
tables keep region discipline, ragged rows pad at projection time
(PowerPoint paints absent cells green), and genuine client
behavior (cell autofit expansion, label staggering, legend corner
layout) is documented as boundary rather than claimed. Word-width
checks measure hyphen fragments (`wordFragments` in
`packages/core/fit.ts`): renderers break words after hyphens, so
only unbreakable fragments count — calibrated against rasterized
output in V2-3F-G1, which also reclassified the narrow-header
findings as true positives. No new families, no shrinking, no
truncation, no splitting.

## V2 status differentiation (V2-3F-9)

Authored block `status` (`implemented`/`planned`/absent) emits a
native badge from the shared placement path: a filled (accent) or
hollow (ink outline, transparent fill) square plus an eyebrow word
in block ink, in a band allocated before fitting. No composition
change — status is block-intrinsic — and no new QA codes: badges
fit or diagnose through existing text policy, and demand models
reserve the band. Unspecified blocks emit nothing. Both renderers
project marks, words, and strokes; SVG gained shape-stroke
projection for the hollow mark. Status records authorship, never
proof; verification belongs to a later grounded workflow.

## V2 browser scene viewer (V2-4A)

`packages/editor/` holds two parts sharing one projection:
`scene-svg.js` (SlideScene → SVG string, also behind
thumbnails and tests) and `scene-dom.js` (framework-free mount
+ read-only viewer state: slide, zoom, fit, selection). The
viewer page (`app/web/scenes.html`, `SceneViewer.jsx`) is a
thin React shell over `scene-dom.js` — React owns no viewer
logic. Scenes arrive as committed compiler-output fixtures
(`app/web/src/scenes/`, drift-checked); plate fixtures stay
out of the bundle for size and round-trip locally in the eval
driver. No AI, no persistence, no PPTX, no planning, no scene
mutation in the browser: scenes deep-freeze on mount,
selection is an id set, and V2-5
will bind commands to the same stable `data-el` identities.
The shared projection converts scene points at `pt × 96/72`
with the first baseline at box top + 0.05in PPTX margin +
0.8em ascent (V2-4B calibration; the pre-4B fixed `+14px`
baseline and `×1.1` scale are recorded in `docs/history/V2-4B-EVAL.md`).
Chart geometry lives in `packages/editor/scene-chart.js`, a
pure Layer-C-to-SVG projector covering all six scene kinds
with deterministic nice-tick axes spanning zero, grouped
multi-series, signed bars, gapped lines, zero-baseline areas,
and exact-share pies (V2-4C; `docs/history/V2-4C-EVAL.md`). Multi-series
pie/doughnut cannot survive native export, so Layer B falls
back to editable tables with a `chart-fallback-table`
diagnostic instead of dropping data (V2-4C-2;
`docs/history/V2-4C2-EVAL.md`). Series
colors are an explicitly interim ramp pending the
theme-resolved contract (`chartSeries` in
`packages/core/chartpalette.ts` carried as `series[].color`).
Known projection gaps are recorded in the eval docs with
owning layers, not corrected by compiler floors. Browser
fonts are local and scene-driven (V2-4D; `docs/history/V2-4D-EVAL.md`):
`app/web/src/fonts.js` loads only the faces compiled scenes
reference (Fontsource woff2, code-split per face; Inter and
IBM Plex Mono ride static imports), the viewer mounts after
the Font Loading API settles (`data-fonts-ready` /
`data-missing-fonts`), and evaluation screenshots gate on
readiness — so the browser renders intended display faces
with no network dependency and no scene mutation. The ~4.8px
left-text difference against PPTX is the native 0.05in
text-box margin against box-exact SVG, accepted as a
documented renderer difference. Selection is read-only and
scene-driven (V2-4E; `docs/history/V2-4E-EVAL.md`): `selectedIds` in
`scene-dom.js` with outermost-unit resolution (group children
resolve to their parent; locked elements and locked
descendants never resolve), pointer-transparent overlay rings
positioned from measured rects with scene-geometry fallback,
Tab/Escape/arrows bound beside the mount, and a grounded
`inspect()` record behind a small React panel — no dragging,
no mutation, no projection changes. The command engine
(V2-5B; `packages/model/engine.ts`) is the single headless
path for every mutation: envelope validation, optimistic
revision with stale rejection, touched-slide copy-on-write
atomicity, inverse history with undo/redo, duplicate
rejection, and ownership marking over the existing
`commands.ts` primitives — importable from browser, server,
and tests with no framework dependency. Text ownership is
field-explicit (`contentCustomized`, regenerated types);
regeneration keeps human paragraphs same-kind-only and
refreshes moved text from the compiler. Transactions
serialize FIFO per document with checks inside the turn
(V2-5B-1); undo/redo restore exact state images including
ownership metadata, with semantic inverses retained for
audit (`docs/history/V2-5B1-EVAL.md`). Live compilation is
stateless and transport-thin (V2-4F; `docs/history/V2-4F-EVAL.md`):
`POST /api/v2/scenes` runs the fixture-driver pipeline
(theme allowlist, plates, planned compile, scene validation)
and the viewer swaps returned scenes through the same mount
— fixtures stay first-class, and a spacer div sized to the
scaled slide gives zoomed content real scrollbars without
touching scene coordinates. The compile endpoint is public
for local development and denied on hosted deployments
unless `FORGE_V2_LIVE=1` (V2-4 gate; `docs/history/V2-4-FINAL-EVAL.md`
§6). Editing runs through one adapter (`packages/editor/
scene-edit.js`) over the revisioned engine: pointer drags
preview by node transform and commit single moves or atomic
batches, arrows nudge by documented increments, Delete
removes with slide-scoped tombstones, and Ctrl/Cmd+Z/Y walk
snapshot history — the viewer re-renders from engine
snapshots without remounting (`docs/history/V2-5C-EVAL.md`). Inline
text editing opens from double-click or Enter into a textarea
overlay over the text box; typing stays draft-only and each
session commits exactly one `element.updateText` (D2 per
commit), with rich multi-paragraph/multi-run text honestly
refused rather than flattened. `+ Text` / `+ Rect` / `+ Round`
insert native human-owned elements at deterministic
scene-center through `element.add`, reusing the same history,
tombstone, regeneration-carry, and native PPTX projection
(`docs/history/V2-5D-EVAL.md`). Resize handles reshape single text,
shape, image, and chart units through one atomic
`element.setGeometry` per gesture under a dashed preview, and a
shape inspector commits fill/stroke/width through
`element.setStyle` under a `styleCustomized` preservation rule
mirroring the content-ownership contract; repeated inserts
cascade diagonally from content-derived indices, and text
commits share one in-flight submission with layout-stable
double-click (`docs/history/V2-5E-EVAL.md`). Uniform multi-paragraph
text (every paragraph exactly one run) edits in place with
slot-attached per-paragraph styles, and paragraph-scoped
`element.setTextStyle` recolors/resizes/emphasizes whole runs
under a `formatCustomized` rule that keeps human paint over
fresh compiler wording; multi-run input stays honestly refused
(`docs/history/V2-5F-EVAL.md`). Chart data edits through atomic
`element.setChartData` with fail-closed pie/doughnut conversion
and `dataCustomized` preservation (label typography stays
compiler-owned), edited in a dock grid panel and verified down
to the inline OOXML chart caches (`docs/history/V2-5G-EVAL.md`). Table
cells edit through atomic `element.setTableData` as verbatim
full matrices with `tableCustomized` preservation, ragged input
refused before commit, and native `<a:tbl>` verification
(`docs/history/V2-5H-EVAL.md`). Slides manage through the same engine:
blank insert, deep duplication with deck-wide identity, atomic
delete, id-based reorder, multiselect, and a revisioned detach
transition, all behind a filmstrip that owns no slide
collection (`docs/history/V2-5I-EVAL.md`). Layers arrange through the
same engine: an authoritative panel tree, `element.reorder`
under a z-is-the-rank contract both projections share, user
locks with system-chrome protection, and truthful hide/show
with native PPTX parity (`docs/history/V2-5J-EVAL.md`). New slides are chosen from
every slide type (*Every slide type by its picture*, below); the 15 skeletons
of `packages/editor/layout-templates.js` remain for a document that is not a
project. The editor's contracts (V2-5A; `docs/history/V2-5A-EDITOR-ARCHITECTURE.md`): command
envelope with revision log and history, copy-on-write
atomicity, (slideId, elementId) addressing, batch entries,
two-layer provenance, and regeneration-suppression rules
over the existing `commands.ts` + preservation foundation.

## V2 durable projects (V2-6A)

The editor's scenes persist as a versioned **project document**
(`packages/projects/`): stable id, title, format version, durable
save revision, timestamps, theme reference, origin record, and the
ordered authoritative scenes — validated envelope-first, then each
scene through the Layer-C contract on every write and read. The
`ProjectStore` interface (`src/projects/store.js`) is the durability
seam, implemented over the existing SQLite database (`v2_projects`
table, serialized `BEGIN IMMEDIATE` saves with optimistic
concurrency); a future hosted database replaces the module, never the
model. Two counters stay separate by design: the durable revision on
the document and the engine's in-memory revision, bound client-side so
a reload at engine 0 can never bypass the conflict contract. Undo
history is in-memory only (deferred explicitly). Routes
(`app/server/v2-projects-routes.js`) are a thin transport with hosted
session gating and exact-match ownership (`canAccessProject` —
ownerless rows are never public); renames carry `baseRevision` under
the same no-lost-update contract as saves (`docs/history/V2-6A1-EVAL.md`);
the viewer binds Save/list/rename/delete, refresh recovery, and a
coalesced autosave lane behind confirmed-save states
(`docs/history/V2-6-PERSISTENCE-ARCHITECTURE.md`, `docs/history/V2-6A-EVAL.md`).

## V2 durable history (V2-6B)

History is three contracts, not one array: **recoverable
revisions** (full validated documents per durable revision in
`v2_project_revisions`), **audit records** (the `audit` JSON beside
each row — kind, save origin, actor hint, envelope ids, summaries;
structurally no op payloads, so audit data can never execute), and
**interactive undo/redo** (still session-scoped engine snapshots;
reload and restore start empty). Every create/save/rename/restore
commits its project row, history row, and pruning in one
lane-serialized transaction; retention keeps the newest 20 payloads
recoverable, compacts older rows to audit-only, and drops
audit-only rows beyond 100. Saves carry validated client
provenance (envelope ids since the last confirmed save);
restore (`POST :id/restore`) advances the counter with historical
scenes under the current identity and refuses stale bases with 409.
Pre-history projects capture a baseline on first history touch;
history routes reuse the session owner and `canAccessProject`; the
viewer adds a Version History dialog (list, headline preview,
guarded restore) and `attachEditor` seats viewer scenes silently on
attach so reopened and restored documents paint immediately
(`docs/history/V2-6B-EVAL.md`).

## V2 hosted persistence (V2-6C)

One `ProjectStore` interface, two adapters, one selection
boundary (`src/projects/backend.js`): SQLite by default
everywhere, PostgreSQL 16 opt-in via `FORGE_PROJECTS_BACKEND`
plus an explicit URL. Multi-instance safety comes from the
database — row lock plus compare-and-swap in one transaction —
never a per-process queue; misconfiguration answers an honest
503 instead of a silent fallback. The adapters share provenance,
audit, retention, and ownership logic by import and satisfy one
contract suite unmodified; DDL stays outside write transactions
and checked-out pg clients carry an error handler so backend
death maps instead of crashing (`docs/history/V2-6C-EVAL.md`,
`docs/history/V2-6C-HOSTED-STORAGE.md`).

## V2 unified workspace (V2-7A)

Workspace → Project → Editor over one representation
(ProjectStore documents through the revisioned engine):
`#/projects` dashboard (`views/Workspace.jsx`, real API only,
AI/layout/blank creation via validated `lib/v2create.js`
builders), `#/project/:id[/history]` editor mounting one
`SceneViewer` per project with detach-on-unmount, and the
standalone `scenes.html` viewer unchanged. The shell is top
bar, collapsible left rail, fixed-width contextual right rail
(inspector + honest assistant placeholder), and present
overlay; state ownership keeps authoritative content in the
engine alone. V2 API calls and project downloads carry the session bearer.
`guarded-hash-router.js` coordinates App routes, hash links and Back/Forward
with the editor's authoritative leave policy; Done retains unsaved documents.
Save & leave awaits all confirmed revisions, discard suppresses follow-up saves,
and failed replacement loading restores editing/guard ownership. Embedded
binding waits for the font-gated viewer. The top bar scrolls to keep narrow
controls reachable (`docs/history/V2-7A-EVAL.md`, `docs/history/V2-7-FRONTEND-ARCHITECTURE.md`).

The V2-7C-2 Projects page consolidates generated originals and saved editable
documents through a typed read projection over their canonical metadata APIs.
Source-qualified identities keep originals and copies separate; discovery never
imports or merges them. Report-only sources retain Report as their destination,
with report/research/script access and explicit editor handoff unchanged. Search
combines local metadata matches with the existing authorized generated-content
search, alongside type filters. Independent read/error/retry states, request
cancellation and the C1 session fence protect partial results and account changes.
A generated deck with a saved presentation is listed once, as the presentation
(`madeInto`, matched on the project's `sourceDeck`); the original shows under
the "generated" filter and opens from the presentation's menu. A list being
read again keeps showing what it showed, and returning to the tab re-reads it.
The sidebar has one Projects destination. Copy-scoped confirmations retain errors
inside the modal and contain focus during pending deletion. Details and current
validation/review status are in the frontend record.

C3 uses that same viewer's existing embedded/standalone boundary. The production
project toolbar exposes document/edit/view actions; fixture switching, Live
compilation, the duplicate project harness and raw diagnostics remain on
`scenes.html`. Human labels replace implementation IDs on project routes while
machine-facing hooks and canonical commands retain their identities. Embedded
project switching uses the guarded workspace route; standalone switch guards and
all existing error/recovery paths remain. No document, store, compiler or renderer
was forked. Current validation/review status is recorded in the roadmap.

### V2-7B-1 generated-source creation

`src/projects/import-generated.js` provides the headless conversion/creation
boundary, exposed by `POST /api/decks/:slug/v2-project` and `import-project`.
The bounded source reader checks exact ownership, finalized snapshots and
effective identity. Strict per-family field auditing precedes semantic mapping;
the shared `src/v2-compile.js` orchestrates existing intent validation, canonical
theme/style/mode normalization, plate/chrome resolution and deterministic compile.
Unsupported or unrepresentable content refuses before persistence. Native chart
and table data remain native, and supported presenter/footer chrome stays locked.
The historical six-family bridge is unchanged and is not the import boundary.

SQLite and PostgreSQL atomically persist the project, revision-zero history and
an owner-scoped import receipt. Durable retries return the current edited
document without compilation; changed sources conflict and deleted targets
cannot resurrect through the same request. PostgreSQL cold schema setup uses a
short advisory-locked DDL transaction outside document transactions. The full
contracts, audited limits and current review status are in
`docs/history/V2-7-FRONTEND-ARCHITECTURE.md` §7 and `docs/history/V2-7B-1-EVAL.md`.

Browser scene validation is standalone code generated from the same canonical
schema at Vite build/dev time, through a narrowly targeted module boundary.
Node keeps AJV compilation; served project loading now works under the existing
CSP without runtime code generation. The V2-7B-2 explicit browser action now
uses the accepted import route from completed deck chats and finalized deck
pages, with one stable owner/source retry identity, structured refusal recovery
and guarded navigation. It preserves original-deck access and current human-edited
projects. It does not synchronize the two copies or extend converter coverage.
See frontend architecture §8 and `docs/history/V2-7B-2-EVAL.md` for validation/review state.

### V2-7C-1 saved-project cover projection

The workspace projects a revision-matched first saved scene into a disposable
cover using the canonical SVG renderer/font gate. A shared headless read helper
and thin authenticated cover route preserve both stores' ownership and revision
contracts without adding document fields or persistent thumbnails. Near-visible
requests and memory caching are bounded and canceled on view/account departure.
See frontend architecture§9 and V2-7C-1-EVAL.md for exact behavior/evidence.

### Starting from the workspace

`StartPresentation.jsx` puts every way to begin in view: a topic, a document
(the only source, refused by `requireSource` when almost no text can be read),
a PowerPoint, a layout from real previews, or a blank slide. A topic or
document goes to the chat already sent, so its briefing is the next thing
seen. `ProjectTile.jsx` is a slide with one `ActionMenu.jsx`: a native popover
menu with arrow keys, whose focus returns to its button.

## The project as the workspace (finish line, F1–F8)

What the finish line added on top of the V2 slices, as built. Every piece
keeps the layer rule: content is intent or a person's edit, and only the
compiler writes geometry.

**Every generation lands in a project (F1).** `finalizeDeck` creates the
editor project in the same step as the deck; the deck → project converter
(`src/projects/import-generated.js`, `legacy-conversion.js`) carries every
slide type, identity, images (as `asset:<sha256>` project assets), speaker
notes and citations. Re-importing a regenerated deck updates the same project
and carries the person's edits (`carryEdits`), detached slides untouched.

**When a deck counts as finished** is one rule (`src/projects/finished.js`),
read by the import and by `generationStatus`: `meta.yaml` says `ready`, and the
deck is as long as it was when it was finished or ends the way its outline
ends. A `.run.json` left beside a ready deck is ignored.

**A project follows its deck.** Opening a deck that was rewritten since
(`updateImportedProject`) saves one new revision of its project.
`deck-pairs.js` matches old slides to new by content, then title, then order,
and keeps their ids; a new slide gets an id never used before. The project
stays the person's: its theme, slide order, deletions, layouts, presenters and
Assistant rewrites are kept, and only changed slides bring new references. A
deleted project returns only when asked for.

**Choices about a slide live on its scene** (`layoutChoice`, `contentVersion`,
`presenter`), so History takes them back and every recompile applies them
again (`slide-choices.js`). `presenters.js` names one slide's presenter or
shares the slides out, as one revision. `downloads.js` makes the PDF, Markdown
and zip; the PowerPoint in the zip carries no source notes, and research and a
report come from the source deck only when the same account owns it. Routes:
`app/server/v2-output-routes.js`.

**The project keeps its structure (F3).** `v2_project_intents` holds the
compiled `DeckIntent`, the chrome recipe and the style server-side — never
sent to the browser — plus `added` (the intent of each slide the Assistant
added) and `rewrites[slideId][version]` (each rewrite it proposed, the last
40). A rewritten scene names its version in `contentVersion`, so a rewrite
that was rejected or undone is never compiled again. From it:

- *theme change* (`src/projects/retheme.js`) recompiles the whole project in
  another theme or appearance as one revision, edits carried, a slide's
  `layoutChoice` applied first;
- *another layout* (`src/projects/slide-layouts.js`,
  `packages/compiler/layout-choice.js`) compiles one slide's intent under each
  layout choice, offers those that fit and differ, and returns scenes — read
  only; the editor applies one as an undoable slide replacement;
- *the Assistant's slide tools* — `add_slide`, `rewrite_slide`,
  `change_layout` — are compiled by the trusted host (`slide-compile.js`) into
  `insert_slide` / `replace_slide` plan steps, applied only on approval.

**What the Assistant is given.** The scope is the open slide, the selection,
the slides a message names ("slides 3 to 5", `messageScope` in
`v2assistant.js`) or the whole presentation (up to 80 slides, 256 editable
objects). The browser asks for the slides to go *with* the request
(`composeInstructions`): a deck that fits is sent whole, without its drawn
shapes, and the read tools are then not offered; of a longer one the message
names the slides left out, which can still be read. Paragraphs and runs carry
their index and slides their position, because a model that counts them gets
them wrong. An answer that cannot be read, or an edit refused for a wrong
target, is asked for once more **with the reason**; a request for anything
outside the scope ends the turn. Slide ids in an answer are shown as "slide 4".

**The Assistant runs on the account's provider (F2)** through
`src/agent/account-host-policy.js`; up to ten tools reach the model
(`packages/agent/provider.ts`). The model is resolved before a request is
accepted, so one that nothing can serve is refused with the reason. Tool
arguments sent as JSON text are read as what they hold (an edit list only when
all of it is valid, so no edit is dropped unseen); the schema still decides. A proposal lists its
figures that are in neither the deck nor the request (`unsourcedFigures`), for
the person to check.

**Draw order on a recompile** is the compiler's, unless the person reordered
the slide: a reorder ranks elements 0, 1, 2…, where the compiler steps by ten.

**Files are project material (F8).** `v2_project_files` keeps each added
file's extracted text with a role (source, source-of-truth, dataset, …):
PDF through `pdftotext`, Word and PowerPoint from their XML, text formats as
UTF-8 (`file-extract.js`). The Assistant reads them through `list_files` /
`read_file`; source-of-truth outranks every other source. A chart's data
panel fills from a project CSV or pasted spreadsheet cells
(`packages/editor/chart-table.js`) — into the draft, so Apply decides.

**PowerPoint import (F8)** (`src/projects/pptx-import.js`) turns any `.pptx`
into a project of detached, human-owned slides: text with insets and line
spacing, shapes, pictures, lines, tables, charts, groups, grounds and notes,
scaled to the 13.333 × 7.5 scene, with plain warnings for what it cannot
carry. A PowerPoint can also lend the project its *look*: the colour
scheme and fonts of the theme its first master uses, read by
`src/projects/pptx-look.js` into a token overlay (contrast-checked; fonts
only when installed), applied by `compileSceneDeck({ look })`, stored in
the project's theme record and kept by theme changes and slide compiles. The
model never sees it.

**My themes (F6b)** (`src/my-themes.js`, `/api/my-themes`) are looks kept in
the account (`user_themes`) under a name, over a built-in base theme. One rule
set, `src/projects/look.js`, makes the tokens whether the colours came from a
PowerPoint or a form, and `withLook` lays them over the theme; own colours
switch off what the theme painted in its own (plate, decoration, card fill,
chart series). A saved theme is chosen by reference, `my:<id>`, which
`resolveTheme` turns into `{ theme, look }` for the signed-in account before
any model call. A generated deck keeps its copy in `look.json` beside
`deck.yaml` (never inside it, since the model reads that file); the legacy
renderer and the import both read it, and the project's `theme.look` then
carries the copy with the `my:<id>` and the time it was taken, which is how
the editor knows the saved one has changed. A deleted theme is still in what
was drawn with it.

**The editor's working set (F4).** Notes, pictures, charts, tables, rules and
icons; snapping and guides; clipboard, grouping, rotation (frame, handles,
drag and resize follow the turn — `scene-arrange.js` `visualBox`/`toLocal`);
a selection box that starts in the stage margin and outlines what it will
take; equal-spacing snaps with gap marks; lines inside groups (a group's
move carries its lines' far ends, which are slide points); text boxes and lines selectable anywhere (invisible hit areas in
`scene-svg.js`); saved layouts (`v2_layouts`, the account's: a slide's arrangement
without the theme's locked marks, inserted with fresh ids, its pictures in
`v2_layout_assets` and copied into a project when it is used there).

**Report and script in the project (F7).** `src/projects/report.js` feeds the
deck report's planner, section writer and donor renderer from the project —
source-of-truth files first, then the slides and notes, then other files —
and keeps the result in `v2_project_documents` as its spec, rendered to .docx
on download. `script.js` writes each slide's spoken words with the deck
script's writer and returns them for the editor to put in the notes in one
undo, sparing notes the person wrote. `report-slides.js` turns chosen report
sections back into compiled slides (lead sentences, references, tables), so
deck, report and script derive from one another inside one project. Routes:
`app/server/v2-documents-routes.js`; generation runs under the same Auto
reservation and BYOK accounting as a deck's report.

## Other apps — one address, `/mcp`

Any client of the Model Context Protocol works on a person's presentations
through `POST /mcp`. Its own model writes the words; ours is never called, and
the three layers hold: a slide arrives as a type and its fields, is checked
against the deck schema, and the compiler places it. There is no tool that takes
a position, a colour, a font or HTML.

| File | Holds |
|---|---|
| `src/mcp/protocol.js` | one message in, one answer out: revision 2026-07-28 (stateless, `server/discover`), and `initialize` for older clients |
| `src/mcp/tools.js` | the eleven tools: kinds of slide, themes, list, read, look, make, add, rewrite, remove, change the look, download |
| `src/mcp/slides.js` | slides checked, compiled in the presentation's theme and saved as a revision, so History takes any of it back |
| `src/mcp/stdio.js` | for apps that start a program: passes messages on to a running Forge. Needs only Node |
| `src/access-keys.js` | keys (`forge_…`), kept as a hash, ten to an account, with when each was last used |
| `src/oauth.js`, `app/server/oauth-routes.js` | the sign-in for apps in a browser, and the page's yes or no (`views/ConnectApp.jsx`) |
| `app/server/mcp-routes.js` | the address, the keys' routes, download links |

- **A key opens `/mcp` and nothing else.** No cookie or session is taken there,
  so another page open in the browser has nothing to send. Sixty requests a
  minute for each key.
- **An app in a browser signs the person in** (OAuth 2.1 with PKCE, as the
  protocol asks). `/mcp` answers 401 with where to look; the app registers or
  names itself by its own https page, sends the person to `/oauth/authorize`,
  and they say yes at `#/connect/…`, where the address the answer goes to is
  shown, since the app's name is only its own word. It gets a pass for an hour
  and a refresh that is spent on use; both are kept as hashes, open `/mcp`
  alone, and hold for this address only. A code or a spent refresh seen again
  closes the connection. Settings, Connected apps lists and removes them.
  `FORGE_PUBLIC_URL` must be the address people use.
- **A picture is described, never named**: an address or a path in a request
  would have this server fetch or read it.
- A download is a link that works for ten minutes, held in memory.
- An app can take a slide out but not delete a presentation.

## The web shell

The browser UI is a shell around the shared pipeline; `app/server` stays a thin
transport. `App.jsx` owns legacy deck/chat navigation and mounts the saved-project
workspace/editor. View routes remain hash-based: `lib/router.js` parses legacy
content, tour/legal/admin and `#/projects` / `#/project/:id[/history]` routes.
`lib/guarded-hash-router.js` coordinates `popstate` and `hashchange`, explicit App
navigation and same-page links through one leave policy. Browser Back/Forward
walk existing history entries; refresh reopens the explicit route behind its
normal authentication gate. Logout first requests guarded navigation to `#/home`
and only clears the session when departure is allowed. Settings remains a modal
over the active view; the old `#/identity` hash resolves to chat.

Route views are loaded through React `lazy`. How every screen should look and
behave is in [`design/workspace-redesign.md`](history/workspace-redesign.md);
this is what is built. The landing page, the themes tour and the footer pages
(guide, usage, contact, legal) keep their own header and design; everything
below is the signed-in workspace.

**The parts every screen shares** are in `components/ui.jsx` (buttons, fields,
`Dialog`, `ConfirmModal`, `Page`, `Skeleton`, `Working`, `Empty`, `Toast`) and
`components/ActionMenu.jsx`. Windows are the browser's own `<dialog>`, menus
its own popovers, so focus, Escape and stacking are not reimplemented. Colours,
corners, type sizes and the three durations of movement are tokens in
`styles.css`; everything that moves stops for `prefers-reduced-motion`. Dark is
the look a new visitor gets (`lib/appearance.js`, and the same words in
`index.html`, which decides before the first paint); light and the computer's
own setting are in Settings. The public pages have no bar: their logo and
buttons stand on the page and scroll away with it (`.site-head`).

- **`Sidebar`** — away until it is wanted: only the logo stands in the corner.
  Pointed at, it turns into the button that opens the list and the list comes
  out over the work; pressed, the list stays and the work makes room. The same
  button, in the same place, puts it away. A menu or a name being typed keeps
  a glance open, Escape ends it, and a pointer that was already in the corner
  when the page came (Back in the editor is there) opens nothing. A phone has
  a bar along the bottom instead. Open, it holds New chat, search (`SearchDialog`, Ctrl+K: chats,
  projects by name or by what their slides say, themes), the library, what is
  pinned, the last five projects and the chats. **A project row shows its first
  slide and a chat row is only words**, because they are different things: a
  chat is where a presentation is talked through, a project is what came out.
  Both have pin, rename and delete; a project also duplicates, downloads, opens
  its history and leads to its chat (`SideProjects`), and a chat leads to its
  presentation. Pins are kept in the browser per account, as chats are
  (`lib/projectPins.js`); a change made in one list reaches the others through
  one event.
- **`ChatView`** — the start of everything. One box takes words and any number
  of files; under it, in the same tray, stand what the message is for, the look
  and the model. With a project chosen there, the message goes to that
  project's Assistant in the editor, where its change waits for a yes
  (`ProjectPick`). In the box the + menu says what a file is for (source, the truth, the look,
  an assignment). *What was asked for, read once* turns it into a card of what
  was understood, then at most three questions, then the outline to approve
  (`components/chat/`). The line over an empty chat changes with each new chat
  (`lib/openers.js`). A run's `AbortController` and status live in
  `lib/runs.js`, never in a component, so leaving the chat does not touch it.
  Chats are kept in `localStorage` per account (`lib/chats.js`), and another
  tab's change is picked up through the `storage` event.
- **`Making`** — what every long wait shows: a drawing of the thing being made,
  the real steps as the server reports them, and the seconds. Drawing a
  report's pages is a stream for this reason
  (`POST /api/v2/projects/:id/documents/:documentId/pages`).
- **`Workspace`** — the projects page. One entry per project (`projectCatalog`
  joins a deck with the project made from it), pinned ones first.
- **`Themes`** — every theme large, with search and light or dark, the
  person's own beside them (`ThemeForm`), and one window for a theme that shows
  its slides, colours and fonts (`ThemeShow`, shared with the public tour).
  From there: make it the usual look, start a presentation, make it one's own.
- **`DeckGate`** — a deck's address, `#/deck/<slug>`. A deck lives in the
  editor, so this finishes what the deck still needs and goes there, replacing
  its own history entry. It stays on screen only while a deck is being written,
  was stopped partway, had its project deleted, or cannot be converted.
- **`ReportView`, `ResearchView`, `ScriptView`** — what a deck was made from
  and with, under one bar (`ProjectNav`).
- **Settings and Admin** — Settings is one window over whatever is open. Admin
  shows what an admin acts on and keeps the rest a press away.
- **Model pickers** — `useModels` fetches every model the connection's key can
  use; the picker searches them and marks the free ones.

### What a page weighs

The first view carries only itself. Views, settings, search, signing in and the
code that draws slides (`lib/drawing.js`) are chunks of their own, fetched when
wanted and, 2.5 s after the page is up, ahead of time unless the browser asks
to save data. `lib/covers.js` holds the one set of project covers the sidebar,
the start of a chat and the projects page share; it ends with the sign-in it
was read under.

`app/web/precompress-plugin.js` writes a `.br` and a `.gz` beside every built
file, and `app/server/assets.js` hands out the smallest the browser takes.
Files under `assets/` carry a hash and are kept for a year; the page itself is
asked for each time. JSON answers over 2 kB are squeezed too, except to the
same machine or behind a proxy, which does it.

`npm run speed` opens every page cold on a slowed laptop and phone, `--use`
measures dragging, typing and scrolling with fifty slides, `--server` the
requests. `tools/speed.budget.json` is what each page may weigh; CI fails over
it (`--check`). Times are printed and not judged there.

A finished deck does not wait for LibreOffice: `deckThumb` in `src/preview.js`
draws a deck's picture the first time somebody looks at it. The last eight
Word files made for a project's report are kept in memory by content.

### The editor

`SceneViewer.jsx` is the shell: the bar on top (File, Notes, undo, the name,
Present, Export), notes at the left, the slide in the middle with its toolbar,
the slides along the bottom, and at the right one panel at a time (Assistant,
Format, Elements, Design, Animate, Layers, Files, Speakers, Report), each
named for its one job. **View**, at the bottom
beside the slides it arranges, shows them one at a time, along the bottom, at
the left, one under another or all at once, with rulers, guides and margins.
Rulers, guides and the chosen view are kept in the browser, not the project.

Each change goes through `lib/projectSession.js` and the command engine, so
each is one undo and is saved by itself. The pieces: `EditorStage` (what floats
over the slide: the selection bar, handles, rulers), `EditorFormat` with
`ColourPanel` and `PictureTools`, `EditorElements`, `EditorLayers`,
`EditorMotion`, `StageMenu` (right-click on a thing, the slide or its
thumbnail), `SlideNotes` (with how long the words take to say).

- **Every slide type by its picture** (`SlideTypes`, "Choose a layout" and "Add
  a slide"). `src/slide-starters.js` holds a small filled-in example of each of
  the 73 editable types and `src/projects/slide-types.js` compiles it in the
  project's own theme, so the picture is the slide that will be added. Its
  content goes into the project's intent under `added`, which is what lets a
  change of theme and the Layout picker treat it like any other slide.
  `freeform`, a picture drawn once by the browser, is the one type left out.
- **Words that did not fit.** Making a deck shortens lines in three places (to
  the type's cap as they are written, to their box by the model, to their box
  without it) and may drop a list's last point. `src/ai/kept.js` folds every
  such change into one record, a line's first wording against its last, kept
  beside the deck (`kept-text.json`; in the run file while it is written) and
  held to the same check for made-up figures as the slide. The import puts it on
  the scene as `held`, which recompiling, a change of theme and undo carry.
  `packages/model/held.ts` says what still waits: a shorter wording nobody can
  find on the slide any more was rewritten, so it is settled. In the editor
  `HeldWords` marks the box and the thumbnail and offers the full text: back in
  its place, on a slide of its own, or left as it is. A line the model said
  again in fewer words has no warning; its longer version shows when its box is
  chosen.
- **Only what is asked for is made.** `makes` in the brief says slides, a
  report, a script or several; nothing else is written until it is asked for.
- **Locked chrome can be chosen.** A press on the header or emblem selects it
  and offers what may be done: hide it here, change it for the deck, or make it
  an ordinary part of this slide. Nothing moves until it is unlocked.
- **Movement** (`packages/model/motion.ts`): a transition into a slide and an
  entrance for an object. The presenter plays them and
  `packages/renderer-pptx/movement.ts` writes them as PowerPoint's own.
- **Presenting** (`PresentView`): full screen with a pointer, a pen and a
  timer. The speaker's window, with the notes and the next slide, is a second
  browser window, so pop-ups have to be allowed for it.
- **Find and replace** (`packages/editor/scene-find.js`, `FindBar`): the words
  on every slide and in the notes; replacing all is one undo. The marks are the
  browser's own highlights, so the slide is not changed by a search.
- **Rewrite** on a selection asks the Assistant for shorter, simpler, longer,
  more formal, corrected or translated words. It is a proposal like any other.
- **Reading a report** (`ReportReader`): over the slides, as text with its
  sections beside it, or as the pages of the real Word file. Those are drawn by
  LibreOffice on request (about 20 seconds for 13 pages) and sent as pictures;
  nothing is left on the server. The report itself is a spec in
  `v2_project_documents`; the page on screen and the `.docx` are both made
  from it.

### Metering — tokens, tiers, and a reservation that settles

`src/usage.js` and `src/limits.js`. The quota began as fair use on the
operator's shared gateway key and is now the thing a price could be attached
to, which required three changes.

**The unit.** It metered "requests" — one plan, one generate, one chat turn —
while the operator is billed in tokens, so a 24-slide dense deck with deep
research and a 10-slide sparse one both counted as 1. `auto_events` has always
had a `tokens` column and every caller wrote 0 into it. The counts were never
missing either: `chat()` returns `promptCount`/`evalCount` for both transports
(`usage.prompt_tokens` from an OpenAI-compatible gateway,
`prompt_eval_count` from Ollama) and every caller above discarded them.

`src/usage.js` is an async-local meter, the same shape and for the same reason
as `src/account.js`: the model client sits five or six calls below the HTTP
layer, and threading an accumulator through pipeline → generate → turn → chat
would touch the CLI, which has no request to account to. The server attaches a
meter in the same middleware that attaches the account. Outside a metered scope
every call is a no-op. `chat` wraps `chatOnce` so the count is taken at the one
point all four of its returns — streaming and non-streaming, two transports —
pass through.

**Reserve, then settle.** A reservation must be taken BEFORE the work or
concurrent requests all read an unspent budget (`reserveAuto` is synchronous
from count to insert for exactly that reason), and before the work the cost is
unknown — so what is held is an estimate from `estimateTokens`, set from measured runs: a 15-slide deck is about 216,000 tokens over 48 to 61 calls. `settleAuto`
replaces it with the measured total afterwards, including when the run failed
or was aborted: a generation that died in its third slide still spent those
three slides' tokens, and charging it a full deck is a refund request. A
generation carries its OWN meter rather than the request's, because it outlives
the request — `/generate` returns once the run is registered, and the client may
drop and reattach.

**Tiers.** `users.plan`, and `PLANS` in `src/limits.js`. The admin settings
define the free tier, which is what every account was already given, so an
operator who has tuned them keeps the budget they tuned; a paid tier is a
multiple of it, so there is one place to adjust "how much is a little" and the
paid tiers cannot drift out of proportion. Budgets scale; `windowHours` and
`maxSlidesPerDeck` do not, because those describe the shape of one piece of
work rather than an allowance. `unlimited` is uncapped rather than very large,
and exists so the operator's own account can be exempted without raising the
caps for everyone. BYOK is deliberately not a tier: a user on their own key
costs the operator nothing and `isAutoRoute` excuses them before any of this is
consulted.

Wiring the meter surfaced that four routes spent on the gateway with no quota
check whatever — `report/generate`, `script`, `sweep`, and
`generate/resume`/`finalize`. Any new route that reaches a model must reserve
and settle; there is no ambient enforcement that would catch one that forgets.

### The AI connection

An account has at most one: a service, its address, a key and the chosen model
(`src/connection.js`; `user_keys` in the database, the key encrypted). While it
is in use every role runs on it: writer, research, critic, small jobs and the
Assistant. Two rules hold everywhere:

- **A key goes to its own service and no other.** The services known by name are
  in `src/ai-providers.js` with their addresses and the first letters of their
  keys. A key that says whose it is cannot be saved for, or tried at, another
  one. `resolveUserSecret` answers only for the provider the key was saved with;
  keys saved before anybody was asked are matched by their first letters.
- **Any service that speaks the OpenAI format works**, by its address. `/v1` is
  tried when it was left off. A shared server accepts only `https` addresses on
  the public web, looks the name up again at every use, and follows no redirect;
  on a person's own computer plain `http` and the home network are allowed, for
  the Assistant too.

`connect` lists the key's models, asks one short question, and saves only if the
service answers; out of credit or busy, it saves and says so. The model list
comes from the service (kept ten minutes), without those that cannot write text;
`models:` in `config/models.yaml` only says which are tested.

Services refuse different settings. `src/ai/adapt.js` reads a 400 or 422, drops
or renames the setting it names (`max_tokens`, `temperature`,
`response_format`, …), lowers a limit that is too high, asks again, and keeps
what it learnt for that service and model. The writer (`cloudChat`) and the
Assistant (`model-provider.js`) share it.

Routes: `GET`, `PUT`, `DELETE /api/connection` and `PUT /api/connection/model`.
None of them ever returns the key, only its last four characters.

### BYOK spending guard

BYOK bypasses the operator's Auto quota but not safety enforcement.
`src/byok-budget.js` owns a per-user rolling 24-hour budget stored through
`user_prefs.byok_daily_tokens` and `byok_events`; the shipped default is 500,000
tokens. The enforcement point is `cloudChat`, after routing has identified a
non-Auto provider and before each `fetch`. This covers both local and hosted
deployment and every caller above the transport, including retries and repair
passes. Reservations are atomic SQLite transactions, then settle to reported
usage or a prompt/response estimate. Failed attempts remain reserved because a
provider may complete after the client times out.

The transport independently limits a BYOK response to 12,000 tokens, disables
automatic length-cap doubling and permits at most one transport retry. The key
save endpoint requires a cost-responsibility acknowledgement and records its
timestamp in `user_prefs.byok_terms_accepted_at`. Profile shows the rolling
usage, remaining budget and a typical-deck estimate, and lets the key owner set
the ceiling. The Assistant's calls on the account's own key count here too
(`account-host-policy.js`). This is not monetary accounting: provider price, cache discount,
tax, currency and invoice remain external, so the UI and Terms direct the user
to set a hard billing cap with the provider.

### The auth gate — local single-install accounts

Accounts are deliberately NOT a multi-user system: they exist so the Cloud-key
section can be gated (the key is the one sensitive thing on the box) and to
have a place for future hosting. The deck/report/preset workspaces require a
session. Everything else — themes, models, identity GET — is open.

**Per-user deck access is one policy.** `canAccessDeck(user, owner)` in
`src/auth.js` is the single decision used by the deck list, the per-slug
detail/render/report gate, the content search and the sweep: owned decks belong
to their owner; ownerless decks (legacy folders, headless CLI runs) are the
operator's — visible and editable only by an admin account, so a fresh account
does not see a stranger's CLI decks as its own. The admin is the seed account
(created by `seedAdmin` with a `role: "admin"`), with `FORGE_ADMIN_EMAIL`
matching as a fallback for accounts minted before roles existed. The CLI is
unaffected — it runs headless and never goes through the server's auth.

`src/auth.js` owns the logic, `app/server` transports it. Passwords are hashed
with `crypto.scrypt` and a per-user random salt; the users file holds only
salt+hash, and the password is never logged, stored, or returned. Sessions are
opaque random bearer tokens held server-side in a gitignored sessions file —
the browser only ever sees the token, and tokens idle-expire after
`FORGE_SESSION_TTL_DAYS` (default 30), refreshed on use and pruned when dead.
`POST /api/auth/login` mints a session. Hosted registration returns the user
without a token and the visitor signs in explicitly, so ordinary registration
never silently logs anyone in. Private local-owner setup is intentionally
different: `registerLocalOwner()` atomically creates the first verified admin
under `BEGIN IMMEDIATE`, starts its session, and refuses every later setup
attempt. `POST /api/auth/logout`
and `GET /api/auth/me` back the header's account entry. The key
routes return 401 without a session. The AuthModal — reachable from
the landing's Log in / Sign up actions and from the shell — is the register/
login surface (the full-screen LoginScreen was retired when the landing became
the front door); both `config/users.json` and `config/sessions.json` are
gitignored.

**Registration has two explicit postures.** The normal root Compose bundle is a
personal install: `GET /api/auth/registration` reports `localOwner` and whether
an owner exists, so the browser shows one setup action on a fresh volume and a
login action afterwards. `FORGE_LOCAL_MULTI_USER=1` restores ordinary trusted
local registration for legacy shared-machine use. Hosted mode follows
`FORGE_OPEN_REGISTRATION`; when closed, the owner's account is seeded at boot
from `FORGE_ADMIN_EMAIL` + `FORGE_ADMIN_PASSWORD` (idempotent — a restart never
errors). The browser does not infer any of these states from SMTP availability.

**Destructive and config-writing endpoints are gated.** `PUT /api/identity`, brand
`POST`/`DELETE` and `PUT /api/cloud/routing` all require a session — an
unauthenticated visitor cannot deface the identity or brand.
The render endpoints run behind a
one-at-a-time mutex so a home box with a single CPU never stacks concurrent
LibreOffice/Chrome jobs. Slugs are format-validated (`^[a-z0-9][a-z0-9_-]{0,99}$`)
before the
img-tag exemptions, closing the traversal class in one place.

**Uploads are raster-only and verified.** SVG was dropped from the deck and
brand upload allowlists (an SVG can carry a script into the token-in-localStorage
origin), and every upload is checked against its magic bytes, so a smuggled
HTML file named `.png` is refused. Served assets carry a `sandbox` CSP.

**Headers.** The served UI gets a strict CSP (`default-src 'self'` + inline
styles); API JSON does not. With no `FORGE_UI_ORIGIN` configured, no CORS
headers are emitted at all. `FORGE_TRUST_PROXY=1` opts a reverse proxy into
`X-Forwarded-For` handling for the rate limiter.

### Account recovery and address confirmation

Two gaps that a stranger hits on day one and a demo never shows: a forgotten
password with no way back, and an address nobody can reach. Both are answered by
one token store, because they are the same job — prove you can read this inbox —
differing only in lifetime and in what spending a token does.

**One table, `auth_tokens`, holding hashes.** `token_hash` is the SHA-256 of the
token; the plaintext exists only in the email. A reset token is a bearer
credential for an account, so a database that leaks must not be a list of live
password resets. Two near-identical token implementations is how one of them
ends up missing the single-use check, so `issueAuthToken` / `consumeAuthToken`
take a `purpose` (`reset` | `verify`) and everything else is shared. Issuing
drops any outstanding token of the same purpose — two live reset links doubles
the window an intercepted message is useful in. Consuming is a conditional
`UPDATE … WHERE used_at IS NULL` and checks the row count, not a read followed
by a write: two requests arriving together on one token would both pass a read
check, and a single use that two callers can satisfy is not a single use.

**A completed reset kills every session for the account** (`resetPassword` in
`src/auth.js`). A reset is what someone does when they believe they have lost
control of the account; leaving alive the sessions that prompted it answers the
wrong half of the problem. It also proves the address, so it confirms an
unconfirmed account.

**`POST /api/auth/forgot` answers identically whatever the truth is.** Whether
the address has an account, whether that account signs in with Google and has no
password to reset, and whether the message was accepted are all invisible —
otherwise the endpoint is an account-enumeration oracle for a box that never
listed its users. The send is dispatched rather than awaited for the same
reason: an SMTP dialogue takes seconds, and awaiting it makes a real address
measurably slower than an unknown one. A per-address throttle sits beside the
per-IP limiter: the IP limiter stops a dictionary attack and does nothing about
one inbox being mailbombed from a botnet.

**`POST /api/auth/verify` does not start a session.** A link sitting in an inbox
should confirm an address, not be a way into the account.

**Confirmation is enforced only where a message can be delivered.**
`verificationRequired()` is `mailConfigured()`. An install with no SMTP marks
accounts verified at creation, because a gate whose only key is an email nobody
can send is a locked door with no handle. Google accounts arrive confirmed —
`verifyGoogleIdToken` already refuses a token whose `email_verified` is false,
so reaching `findOrCreateGoogleUser` *is* the proof the email flow exists to
obtain. Rows that predate the `verified_at` column are backfilled as confirmed:
those accounts registered when nothing was asked of them, and a migration that
locks all of them out of their own decks is a worse failure than the one
confirmation prevents.

**The gate is default-deny by method, at the workspace entrance.**
`verifiedRequestOnly({ method, path })` lives beside `canAccessDeck` in
`src/auth.js` — reading is free, changing anything is not, `DELETE` stays open
so someone who cannot generate can still clear up, and `POST /search` is a local
filter that spends nothing. Stated that way, a route added later is covered
without anybody remembering to cover it; a list of the routes that currently
spend something goes stale on the sixteenth.

It sits at the workspace rather than on the Auto tier even though Auto is what
costs the operator money, for two reasons. Routing resolves per request in
`src/cloud.js` and falls back, so "your own key may generate, the shared one may
not" would leak the moment a preference resolved to Auto. And the key is not the
only cost: a deck is 5–15 MB of rasters and two LibreOffice passes on the
operator's machine whoever's key paid for the words. What an unconfirmed account
keeps is everything that spends nothing — signing in, browsing, Settings, its
own BYOK key, identity and brand.

The refusal carries `code: "email_unverified"` so the UI can turn it into a
resend prompt rather than the generic message it shows for everything else. The
composer is disabled ahead of it: the briefing runs entirely in the browser, so
without that the person answers five questions about a deck the server will
refuse to create.

**`src/mail.js` takes a recipient per message.** It began as "mail the operator
on sweep day", so `FORGE_SMTP_TO` was the only address it could reach; that is
now the sweep's destination alone. `mailConfigured()` asks whether outbound mail
works at all, `sweepMailConfigured()` whether the sweep has somewhere to report.
Links are built from `FORGE_PUBLIC_URL` and carry the token in the URL fragment,
which is never sent to the server, never lands in an access log, and is not
forwarded in a `Referer` when the page loads its own assets. `#/reset/<token>`
and `#/verify/<token>` render above the auth gate in `App.jsx`, because someone
resetting a password cannot log in by definition.

`#/verify` spends its token on mount, which makes it the one screen where React
running an effect twice is a correctness bug rather than a wasted request: the
first call spent the token, the second was told it was already used, and the
panel reported a dead link for an address it had just confirmed. It now goes
through `singleFlight` (`app/web/src/lib/singleflight.js`) — one call per
token, the promise shared so every run reads the same outcome. `#/reset` is
submit-driven and never had the problem.

**`mailConfigured()` is load-bearing beyond sending in normal/hosted auth.** It also decides whether
address confirmation is enforced: with no SMTP, accounts are verified on
creation, since a gate whose only key is an email nobody can send is a locked
door with no handle. The consequence for development is that these flows do not
run at all on a box without SMTP — not a weaker version of them, none of them.
`npm run dev:mail` starts `tools/mailsink.mjs` beside the app so they can be
exercised; it speaks the dialogue `src/mail.js` sends and prints each message
with its link. Personal local-owner mode bypasses that ambiguity entirely:
registration state explicitly reports no mail or verification, and the Google,
forgot, reset, verify and resend routes are unavailable.

### The report donor is a server state, not a runtime surprise

The institutional `.docx` is gitignored and excluded from the build context. A
fresh box had none until 2026-12-26, so every report route failed while the
rest of the product looked healthy; now it falls back to the plain template.
`donorStatus(refDir)` in `src/report.js` names the three
states — missing, ambiguous (several present, and `resolveDonor` refuses to
guess), or serving one — and is read in three places: the boot log, the admin
System tab, and `createReport`.

`createReport` checks it **before the research pass**. That run is a web
research pass, a full model write and then a render, so reaching the donor only
at the render meant the failure landed after every minute of that and after the
account's Auto budget was gone — to report something knowable before the first
request went out. The check is in the pipeline rather than the route, so the CLI
is covered too. `POST /api/decks/:slug/report/render` answers 503 with
`code: "no_donor"` instead of a 500 from the renderer: a server that is not
fully installed is not a broken request.

`donorStatus` takes its directory as a parameter rather than reading the
constant, which is what let the donor become per account without changing
shape. `donorDirFor(owner)` picks an account's own directory when it holds a
template and falls through to the install-wide one otherwise;
`donorDirForDeck(deckDir)` reads `meta.owner` and is what every render passes
through, so `renderReport(reportFile)` resolves the right template with no
caller threading a user through — the same trick as `loadIdentity(deckDir)`.
The bare `donorStatus()` still answers for the operator's default, which is
what the boot log and the admin panel want.

### The cloud surface — opt-in hosted models

The app is local-first by default and stays that way: nothing calls a hosted
provider unless the user attaches one. `config/models.yaml` already allowed a
role to opt into an `openai-compatible` provider; the shell now makes that
usable end-to-end.

- **`src/cloud.js`** owns provider resolution and the credential surface. Shared
  operator keys resolve from the environment before the encrypted global vault;
  personal keys live encrypted per account in SQLite and override the shared key
  for that account. No code path returns a key value: status is booleans and labels,
  and the connection test reports success/failure text only. A provider's
  model list is the static `models:` array when declared, otherwise it is
  fetched live from `GET {baseURL}/models` (key-gated, best-effort, both the
  `{data:[{id}]}` and string-array shapes) — so a hosted box whose provider
  does not curate a list still gets a working picker.
- **The account window** connects, changes and removes the account's one AI
  connection (*The AI connection*). Hosted storage is disabled with an
  actionable message until `FORGE_KEY_PEPPER` is configured; local installs
  retain the development-only vault default.
- **Routing.** A `model` override in a request that names one of a cloud
  provider's `models:` list routes that request to the provider instead of a
  (likely absent) local pull — that is how picking `deepseek-v4-flash` in the
  prompt, chat or report picker sends the work to OpenCode Go. The model picker
  lists the cloud models as a labelled group only when a key is present.
- **Routing preference.** `config/local.yaml` also holds `routing.default`
  (`local` or `cloud`), set from the header's LOCAL/CLOUD toggle or the Cloud
  panel. It decides what "auto" means in every picker: the default label
  reflects it, and an unpicked model routes the *author* role to the attached
  provider's first model. Research, utility and critic stay on their configured
  backends — the toggle moves the user's work, not the plumbing. Cloud research
  is therefore a role-level choice: giving the research role a `provider:`
  switches its depth profile to the deeper cloud budgets (see the per-transport
  split above).
- **The connection test is an authenticated probe.** `/models` lists are public
  on some providers and prove nothing about a key, so the test issues a one-token
  completion against the first configured model, choosing `/responses` when the
  provider declares that transport and `/chat/completions` otherwise. A dummy
  key fails with the provider's status; a real key reports the authenticated
  model.
- **Cloud structured output.** OpenAI-compatible providers reject
  `response_format: json_object` unless the prompt contains the word "json",
  and guarantee only that output parses — never that it matches the schema
  (unlike Ollama's grammar). The cloud transport prepends a system message
  stating the schema contract verbatim, so every constrained call spells out
  its keys and a strong model can hold the small per-call schemas in context.

### The brand surface — institutional marks, uploaded not committed

`brand/logos/` and `brand/generated/` are gitignored because institutional
marks are trademarks. The Brand marks section of the Settings modal's Identity
panel uploads crest, banner and watermark directly: the server writes the file
into `brand/logos/`
(replacing any earlier extension of that asset), then calls the same
`normalizeBrand()` the `npm run brand` CLI uses — one implementation, two
callers. Remove falls back to placeholders. The report renderer needs nothing
extra: it preserves the donor `.docx`'s own VML watermark byte-for-byte, so
reports already carry the institution's mark.

The three-layer rule is unaffected: the shell is human-owned chrome, and
`decks/<slug>/report.yaml` is written by the report generator exactly as
`deck.yaml` is — nothing in the UI ever specifies geometry.

### Saved briefing formats — presets

`src/presets.js` stores the reusable half of a briefing per user
(`config/presets/<user>.json`, gitignored): team, guide, academic context,
theme, density, branding and slides-per-member. The briefing's first question
offers them, and picking one pre-fills those fields and skips their questions
while the changing bits (title, subject, teacher) stay answerable. The server
CRUDs them behind the same session gate as the deck workspace; "Save as
preset" lives on the briefing's summary card. The skip logic is a client-side
walk over the per-kind question list (`effectiveBriefStep` in
`lib/briefing.js`), and a "change" click on a preset-fixed question un-skips
it for that deck.

### Deployment — the home-server path

The app is built to run on a friend's old Linux box. A Dockerfile (Node 24 +
LibreOffice + Chrome) and `docker/docker-compose.app.yml` pair the app
container with the bundled SearXNG; the API serves the built UI and SPA
fallback from one port; the stateful directories are env-pointed at a named
volume. The monthly sweep (`src/sweep.js`) deletes decks older than
`FORGE_SWEEP_DAYS` unless `meta.keep: true`, runs daily at `FORGE_SWEEP_HOUR`
from the server's own scheduler (env-gated — no env, no sweep), and emails the
owner via `src/mail.js`, a dependency-free SMTP client. Light hardening for a
public box: secure headers, a CORS allow-list (`FORGE_UI_ORIGIN`), rate-limited
auth endpoints, and validated uploads (extension + size) for brand marks.
`npm run sweep` runs the sweep by hand.

## The design system, and the landing page

The web UI paints from one token set with a single thesis: **the interface is
achromatic; the decks are the colour.** Thirty-four themes carry every hue this
product owns, so the shell stays ink-on-paper and never competes with the thing
it is rendering.

`app/web/src/styles.css` defines light on `:root` and redefines the same names
under `[data-theme="dark"]`. The accent is near-black in light and near-white
in dark — an inversion, not a hue change — which is why every surface that
paints ON a filled ground reads `--color-on-accent` or `--color-on-danger`
rather than assuming white. A white foreground on an inverted accent is
invisible, not merely wrong, and that is how the whole app looked the first
time a dark mode existed.

Three text levels and the three status colours are chosen against the WORST
ground they appear on — the sunken and hover surfaces, and their own 10%
washes — not against white. A ramp picked against white alone puts tertiary
text at 2.56:1 and `amber` at 1.94:1, which is not a colour, it is a
suggestion.

`lib/appearance.js` is the only thing that decides which theme is in force.
Three modes, not two: "system" has to be reachable, or the preference stops
tracking a machine that changes at sunset. The resolved theme lands on
`data-theme` and the mode on `data-appearance`, because "light" the preference
and "light" the outcome are different facts. **The pre-paint script in
index.html duplicates that read deliberately** — a module that resolves after
first paint flashes the wrong ground on every load.

### Landing scenes

Rebuilt 2026-11-29 for the Ember brand (roadmap F5). The landing is a run of
scroll-driven scenes, each telling a step of how a deck is made:
1. **Hero:** Anton and Instrument Serif lines rise in, with three real
   slides fanned at the foot.
2. **Plan scene:** a topic types itself, the outline lands, and a check mark
   draws for the approval.
3. **Cast scene:** outline cards heat to ember and cool into their slides,
   which close into a fanned deck.
4. **Theme scene:** one slide wipes through ten themes, with a heat line on
   the wipe's edge.
5. **Editor scene:** the headline is selected and restyled, as an edit to a
   copy of the compiled scene.
6. **Export scene:** the three files fly out of the deck.
7. **Closing:** one line and the ember button.

**Two rules keep pins and React apart:**
- **Every pinned scene sits in a wrapper `div` that `Home` owns.** A pin
  moves its section into a spacer element. Without the wrapper, React
  inserting a scene that rendered late (its slides arrived) looks for a
  sibling that has moved, and the page unmounts.
- **`useScrollScene` sorts every trigger into page order before it
  re-measures.** ScrollTrigger measures in creation order, so a scene
  built late would otherwise be measured after the scenes below it, and
  the two would pin over each other.

`lib/landingMotion.js` runs Lenis smooth scrolling and GSAP ScrollTrigger from
one ticker, so both agree on where the page is. `useScrollScene(ref, build,
deps)` runs a section's timeline in a GSAP context that is reverted on
unmount. Leaving the page removes every pin and the smooth scroll.

The earlier landing used CSS `position: sticky` instead of GSAP pins. Pins
were thought to break on resize, zoom and touch flings. The scenes now need
scrubbed timelines (typing, clip-path wipes, a deck closing up), which sticky
alone cannot drive. The resize concern is met as follows:
- ScrollTrigger re-measures on every window resize;
- each scene's moving values are functions of layout read from
  `offsetTop`/`offsetLeft`, which ignore transforms, with
  `invalidateOnRefresh`;
- a scene built after the ones above it (its slides arrived late) refreshes
  every trigger.

**Every scene's markup is authored in its finished state.** Motion only sets
the starting states. A visitor with reduced motion, or a page whose script
fails, still sees the whole story:
- reduced motion makes no pins;
- the topic shows in full and every slide is visible;
- the theme scene becomes a grid of every theme.

A pinned frame is one viewport tall, so a scene's content has to fit one. The
cast grid's width is capped by the viewport height for that reason.

### Landing imagery

The slides on the landing are **real compiled scenes drawn as SVG** by the
editor's renderer (`sceneToSvg`), never screenshots. `npm run landing:scenes`
(`tools/landing-scenes.mjs`) does three things:
- compiles `decks/_public/landing/deck.yaml` with the V2 compiler in ten
  showcase themes;
- writes the scenes and the deck's outline to
  `app/gallery/landing/scenes.json` (committed, about 100 kB), served from
  `/api/landing/`;
- skips a theme whose scenes need a stored asset, such as a plate
  background, because asset routes are owner-checked and a visitor could not
  load them.

The page loads each theme's fonts (`ensureDeckFonts`) before drawing.

The README's film and pictures are in `docs/media/`, not here: `app/` goes into
the Docker image. GitHub plays a video in a README only from its own
attachments, so the README holds the address of an uploaded copy of
`docs/media/short.mp4`, and `published/README.md` that of `demo.mp4` (10 MB at
most each): after changing a film, upload it in GitHub's editor and put the new
address in. A plain link to such an address answers 404 to a visitor who is not
signed in; it has to stand on its own line, where GitHub turns it into a player.

The same tool compiles **the neutral specimen**
(`decks/_public/specimen/deck.yaml`, words about no topic) in every theme.
It writes `themes-gallery.json` for the theme page (`#/tour-themes`) and
the sign-in panel (about 250 kB, 11 kB compressed), and every thumbnail
`app/gallery/<theme>.png` (title and figures slides side by side, read by
the app's theme pickers), all from the same V2 scenes. A theme that paints its background carries it as an image
inside the scene, megabytes each. Those themes are listed without scenes,
and the page shows their rendered picture (`app/gallery/<theme>.png`)
instead.

## Multi-tenancy — what one account can reach

**Deleting an account takes its work with it.** `deleteUserAccount` (in
`src/auth.js`) first removes the account's V2 projects through the
selected project store; every project table cascades from `v2_projects`.
It then removes the account's legacy deck folders, and only then the
account. Tables keyed by the user cascade from `users`: sessions, keys,
preferences and usage. A failure part-way leaves the account in place to
retry, never an account gone with its work orphaned. The admin's bulk
cleanup still refuses any account that owns work: that is one person's
decision, not a filter's.

The account system began as a gate on the operator's cloud key, and for a while
several surfaces stayed install-wide while looking per-user. On a hosted box
that is not a hardening detail, it is a correctness bug: two students from
different colleges get each other's institution on their slides.

Five things are now per account, and one deliberately is not.

**Identity** (`src/ai/identity.js`) resolves in four layers: the committed
template, the operator's `config/identity.yaml`, the account's own overrides,
then the deck's `meta.yaml`. The account layer needs no plumbing — the deck
folder already records `meta.owner`, so the same read that supplies the last
layer identifies the third. A deck therefore renders with the identity of
whoever owns it, whatever anyone else has since changed in Settings.

**Brand marks** follow identity. Each account normalises into
`brand/users/<hash>/` and its identity points at those paths; an account that
has uploaded nothing falls through to the operator's marks rather than getting
placeholders. `normalizeBrand({ srcDir, outDir, placeholders })` is the one
implementation, called with different directories.

**The report donor** follows the same rule and was the last to get there. It
supplies the headers, margins, footer and watermark a report is graded on, so
an install-wide one puts one college's letterhead on another's submission —
and nothing fails while it does: the `.docx` renders, it is simply the wrong
document. An account uploads its own through `POST /api/donor` (Settings →
Identity); `GET /api/donor` reports `own` and `effective` separately because
they differ in the ordinary case, not a broken one. The admin route stays for
the install-wide default.

**BYOK keys** were the sharpest edge: they were stored encrypted per user and
then never read, because the model client resolved `env:NAME` against the
install-wide config. Every "bring your own key" generation actually billed the
operator. An account's key is now read only for the service it belongs to (*The
AI connection*).

**Routing** (Auto vs Cloud) is per account in `user_prefs`, with the
`config/local.yaml` value as the default for accounts that have never chosen —
and as the whole answer for the CLI, which has no account.

**The shared gateway key is deliberately install-wide.** It is the operator's
key, billed to the operator and rate-limited per user by `src/limits.js`. Only
an admin may set it.

### How the account reaches the model client

`chat()` sits five or six calls below the HTTP layer, and the CLI must keep
working with no account at all. Threading a user id through `pipeline` →
`generate` → `turn` → `chat` → `resolveRole` would put a parameter nobody else
needs into every signature.

`src/account.js` uses `AsyncLocalStorage` instead: one middleware makes the
caller ambient for the request, and anything underneath asks
`currentUserId()`. A detached generation task started inside a handler inherits
the context, which is what makes a multi-minute SSE run resolve the right key.
Outside a request there is no account and every lookup falls back to the
install-wide configuration — exactly the old behaviour.

### Admin is a role, never an address

`isAdmin()` reads `user.role` and nothing else. It used to also return true for
a hardcoded email and for `FORGE_ADMIN_EMAIL`, but registration does not verify
email ownership, so on a public box whoever signed up with that address first
owned the instance. The env var still designates the operator — at boot, where
`seedAdmin()` creates the account or `promoteToAdmin()` promotes an existing
one, and where nothing reachable over HTTP can interfere.

### Media URLs authenticate; they are not public

Rasters, downloads and uploaded assets used to skip authentication entirely,
because an `<img>` tag cannot send an `Authorization` header and the slug was
assumed undiscoverable. A slug is `slugify(title)`, so it was guessable, and
the whole deck store was readable by anyone who could guess a title.

They now authenticate with an httpOnly cookie carrying the same session token,
scoped to `Path=/api/decks` and accepted *only* on those media paths. Every
state-changing route still reads the bearer header and ignores the cookie, so
broadening the credential cannot broaden CSRF exposure. Ownership is then
checked exactly as it is for the deck itself. The cookie is marked `Secure` on
an HTTPS request, which is why the deployment terminates TLS.

An owned deck's slug now carries a random four-character token, which makes it
harder to guess — and that is a side effect, not the reason. `uniqueSlug` mints
it because the *collision counter* was the leak: appending `-2`, `-4` against
the one flat `decks/` namespace reported how many other accounts held the same
title. The token is unconditional so that its presence says nothing either, and
it is still not a credential: `assertDeckAccess` is. Ownerless decks — the CLI,
the tests, a single-operator install — keep the readable counter, because there
is no second account to leak to and `decks/<topic>` is the name every sweep and
`--deck` flag refers to.

## Data locations

| Path | Committed | Notes |
|---|---|---|
| `themes/`, `schema/`, `src/`, `app/` | yes | source |
| `config/identity.yaml` | no | the OPERATOR's install-wide identity default; per-account overrides sit above it. `identityStatus()` reports it as missing / template / incomplete / ok at boot and in Admin, because an unset default is wrong silently — the deck renders, under the wrong institution |
| `config/identities/<hash>.yaml` | no | one account's identity overrides — institution, guide, brand paths |
| `config/local.yaml` | no | the install-wide provider key + the fallback `routing.default`; per-account keys live encrypted in the DB |
| `config/forge.db` | no | accounts, sessions, per-user BYOK keys (AES-GCM), routing, saved themes, Auto usage, BYOK budgets/usage and cost-acceptance timestamps — and since V2-6A the `v2_projects` table: durable V2 project documents (versioned scene envelopes + save revision), the one store the editor persists through — with its revisions, assets, sources, intents, files, saved layouts and documents (report specs) beside it; the same tables in Postgres when `FORGE_PROJECTS_BACKEND=postgres` |
| `config/users.json`, `config/sessions.json` | no | local accounts (scrypt hashes) and their bearer-token sessions — the auth gate |
| `config/presets/` | no | saved briefing formats, one file per user |
| `config/uploads/` | no | staged briefing documents — upload-only research mode; short-lived (swept after the TTL), resolved by token at planning |
| `brand/logos/` | no | the operator's raw marks — trademarks stay local |
| `brand/users/<hash>/logos`, `.../generated` | no | one account's own marks, uploaded via the Brand panel |
| `brand/generated/`, `brand/fonts/` | no | reproducible via tools |
| `decks/<slug>/deck.yaml`, `meta.yaml` | yes | the deck |
| `decks/<slug>/plan.yaml` | yes | the approved outline |
| `decks/<slug>/research/` | yes | the shared research pass (notes.md + sources.json) both artefacts draw from |
| `decks/<slug>/out/` | no | rendered artefacts |
| `decks/<slug>/assets/` | no | pictures found for its slides (gitignored, referenced as `assets/<file>`) |
| `decks/.specimen-cache/` | no | scratch renders of the checking tools |
| `.plate-cache/` | no | headless-Chrome plate PNGs, keyed by content hash |
| `decks/<slug>/report.yaml` | yes | the report content (sibling of deck.yaml) |
| `reference/` | no | the report donor `.docx`; gitignored because it carries third-party names, and `FORGE_REFERENCE_DIR` points it at the volume on a hosted box where an admin uploads it. `reference/users/<hash>/` holds an account's own template, which overrides it |

## Repository development continuity

`AGENTS.md` is the one working agreement (`CLAUDE.md` imports it). The roadmap's
Finish line is the order of work and the only work registry, commits are the
record, and `docs/HANDOFF.md` is the current state. The gated protocol that
used to sit here — contracts, evidence packets, review records, a state index
and its checker — was removed at the start of the finish line (F0); its
per-slice records are kept in `docs/history/` as explanation, not procedure.

### V2-8A headless tool/context foundation

The accepted tools/agent/skill foundation binds scoped semantic content tools to
the existing live command engine and compose bounded model input from filtered
reads. No provider, Assistant UI, durable run or new document/store is introduced.
[The as-built boundary](history/V2-8-AGENT-ARCHITECTURE.md) records schemas, authority,
projection, preservation, error and budget contracts. Current validation/review
state is recorded in the roadmap.

### V2-8B durable semantic execution

The backend-injected run core and headless CLI extend the accepted tool boundary
with project-scoped persisted plans, attempts, leases/fencing, cancellation and
checkpoints. Project scenes, existing history and concise edit receipts share one
SQLite/PostgreSQL transaction. No browser lifetime, live provider or new UI owns
execution. The [as-built contract](history/V2-8-AGENT-ARCHITECTURE.md#v2-8b-durable-run-core)
describes distinct revisions, exact ownership, recovery and limits. Source1fb39ff
is independently accepted; exact review/validation remain indexed in
the roadmap.


### V2-8C provider exchange boundary

The typed provider profile/preparation/parser in packages/agent is separate from
credential-owning HTTP transport in src/agent/model-provider.js. Distinct Chat
Completions and Anthropic Messages protocols produce validated semantic proposals;
canonical tools and durable project transactions retain editing authority. See
[the as-built exchange contract](history/V2-8-AGENT-ARCHITECTURE.md#v2-8c-provider-exchange-boundary)
and [evidence](history/V2-8C-EVAL.md). Source `e41d509` is independently
accepted. No Assistant or provider loop is introduced
by this boundary.

V2-8G hardens that same model HTTP adapter with response-byte-bounded storage,
monotonic deadlines, periodic yielding and cancellation before reader release.
Both protocols and their authority/privacy/usage/configuration contracts remain
unchanged. Exact source `f3e784a` is independently accepted;
[the evaluation](history/V2-8G-EVAL.md) records complete fixture/native/visual validation,
sampled retained-memory bounds and the live-quality/peak-memory limitations.


### V2-8D provider-backed run preparation

The backend/provider-injected preparation boundary composes scoped context from
current exact-owner project snapshots and keeps network exchanges outside local
transactions. Canonical atomic preflight produces opaque immutable proposals;
an explicit host action queues their private semantic plan through the accepted
run core with fresh revision and commit-time cancellation/deadline guards.
No prompt/transcript store, public route or new UI is introduced.
[The as-built contract](history/V2-8-AGENT-ARCHITECTURE.md#v2-8d-provider-backed-run-preparation)
and [evaluation](history/V2-8D-EVAL.md) identify exact source8c1e5c4 and its independent
acceptance.


### V2-8E bounded tool-conversation preparation

The provider runner's `converse` operation reuses the accepted scoped preparation/
explicit queue path, adding bounded read-result exchanges and metadata-only traces.
Provider adapters translate canonical read rounds into their own message protocols;
network work remains outside project transactions. No public surface or durable
conversation store is added. [The as-built contract](history/V2-8-AGENT-ARCHITECTURE.md#v2-8e-bounded-tool-conversation-preparation)
and [evaluation](history/V2-8E-EVAL.md) identify source `c71d65e` and its independent
acceptance. Its historical exports retain the inherited
[nonvisual shape-ID limitation](ROADMAP.md#native-pptx-shape-id-uniqueness), now
addressed separately by V2-PPTX-ID above. Interactive Microsoft PowerPoint
consumer behavior remains unverified.


### Web search for the Assistant (removed)

The Assistant cannot search the web. A search provider (V2-8F) and a granted
research run (V2-8J-1) were built and accepted, but nothing in the product ever
called them, and they were removed on 2026-12-24 with their tests; both are in
the Git history before that day. Research for a new deck is separate and works:
it lives in `src/ai/research.js`.

### V2-8H durable visible conversations and approval

The backend-injected headless turn service persists bounded owner/project-linked
visible chat, canonical pending proposals and content-free provider-attempt metadata
in existing project child tables. Explicit generation/revision bindings, expiring
preparation leases, atomic approval plus the existing run queue, and conservative
provider recovery make cross-host decisions durable. Clear preserves committed deck
history while fencing preparations and cancelling linked nonterminal runs.
`agent-chat` provides CLI parity; no Assistant surface or HTTP route is added.
Exact source `22e7c97` is independently accepted
for this headless boundary. Saved visible chat is not automatic cross-turn provider
context; later authenticated orchestration and the visible Assistant retain their roadmap gates.
The [as-built boundary](history/V2-8-AGENT-ARCHITECTURE.md#v2-8h-durable-visible-conversations-and-approval)
and [evaluation](history/V2-8H-EVAL.md) distinguish implemented behavior from executed evidence.


### V2-8I-1 authenticated conversation lifecycle transport

The thin Express module `app/server/v2-conversation-routes.js` exposes read/export,
stored decision, cancel and clear through the existing H turn service. It resolves
the current project/session owner on each request and deliberately omits the
administrator project-CRUD bypass for private conversations. H rechecks current
project ownership transactionally. Session revocation takes effect on the next
request; an atomic in-flight logout fence is not claimed.

Conversation JSON has an 8 KiB prefix parser before the global parser. Fixed JSON
failures and private/no-store headers cover malformed bodies, backend errors and
parameter-decoding failures that precede route execution. Pagination and mutation
queries are strict; export names derive from validated project IDs. No transport
accepts client edits, provider configuration or worker execution. Queueing/replay,
revision conflicts, cancellation and clear remain H domain operations with CLI
parity. The [I1 evaluation](history/V2-8I-1-EVAL.md) and
separate exact-source acceptance record complete
validation and cleanup. Public orchestration and the visible Assistant retain
their separate roadmap scope.


### V2-8I-2 bounded explicit-turn worker

The backend-injected `packages/agent/turn-worker.ts` composes H's exact-turn
`inspect`/`prepare` with B's claim/advance/renew operations. Work takes a copied
trusted project binding and exact generation/turn/worker IDs, derives linked run
authority from storage, waits for explicit approval and caps each invocation at
eight advance calls. The result explicitly projects metadata from a final owner/
generation-checked read; request/reply/proposal/tool/provider bodies are omitted.
Unexpected errors are replaced by fixed messages and known bounded codes.

The `agent-chat work` adapter uses the same worker and existing operator provider
configuration only for submitted turns. Approved execution and observation skip
unused provider-file loading. Scoped CLI signals abort preparation through H or
yield between approved run operations; an entered transaction retains existing B
fences and may commit. No imported module starts a daemon, queue, HTTP worker or
provider call. There is no new persistence authority.

The internal `turn-work-execution.ts` loop delegates only to B. H still accepts
one edit batch per proposal; the eight-call cap is defensive and is tested with
actual standalone B multistep plans, without widening H. The CLI returns1 for
refused/failed work and unfinished busy/lost-lease/aborted/capped work, while final
persisted run success wins a completion race. Waiting for explicit approval and
settled observation return0. A shutdown after an entered one-batch commit can
therefore report success; shutdown does not invent user cancellation.

Exact source `58662ec` is independently accepted.
[I2's contract/evaluation](history/V2-8I-2-EVAL.md) records completed validation, native
inspection, cleanup and remaining qualification limits. Later integration lives
only in the roadmap.

### V2-8I-3 authenticated turn submission

`POST /api/v2/projects/:id/conversation/turns` delegates to H submit through the
existing private conversation transport. The session and project path supply the
owner binding; administrator project access does not bypass private chat ownership.
The accepted submission schema and transaction retain request identity/replay,
generation and revision checks, active-turn admission, storage reservations and
deadlines. A matching key returns its current saved turn; this response does not
claim that submission invoked a provider or executed an edit.

Only the exact Express-matching submission POST receives a 262,144-byte parser
before the existing 8 KiB private prefix parser. It accepts UTF-8 application/json
with absent/identity encoding, rejects ambiguous parameters/other charsets/
compression and verifies actual UTF-8 bytes before decoding. The route also checks
serialized UTF-8 size. Other methods and private paths keep the old admission cap.
Parser/URI/backend refusals remain fixed private JSON; H busy, conflicting request
and storage admission map to409. No provider, queue, scene or history authority is
added; existing CLI submission remains the headless equivalent.

Source `2ba82cb` is implemented, behaviorally validated and independently
accepted; exact evidence and limits are in
[the I3 evaluation](history/V2-8I-3-EVAL.md). It leaves the visible
Assistant and host execution policy at their roadmap boundaries.


### V2-8I-4 owner-scoped work discovery

`createTurnDiscovery` snapshots an exact trusted owner and bounded keyset input,
then consumes a purpose-built metadata statement in either project store. SQL
compares owner/project/turn identifiers in explicit binary order, applies the owner
predicate before limit+1 and byte-bounds every selected text field with invalid
NULL sentinels. SQLite selects capped BLOBs and fatal-decodes every non-null field
with BOM identity preserved before exposing text rows; malformed UTF-8 cannot be
replaced by the driver. It joins operational header/turn rows without loading project,
private-chat, proposal or run bodies. The domain validates header/turn identities
and returns submitted/preparing/approved potential-work hints. Every scanned row
advances pagination, including filtered terminal/waiting rows; empty items do not
imply EOF. The serialized envelope has a131072-byte cap.

`agent-chat discover --input FILE [--owner OWNER]` exposes the same read to the
trusted operator, with discovery-only fatal UTF-8 decoding and fixed private errors.
It accepts no project/provider flag and performs no reconciliation, claim, provider
resolution, dispatch, approval or execution. Existing runtime-table initialization
is retained without new DDL/indexes. Existing indexes may require physical scans
and sorting; row/output bounds are not a hard database work/time guarantee.
Returned hints must re-enter I2 for current ownership/generation/lease/approval
checks. Exact source8378a20 is independently accepted;
[the evaluation](history/V2-8I-4-EVAL.md) records actual validation, focused independent
review and the unavailable pre-removal service-count provenance. Hosted/UI policy
remains in the roadmap.

### V2-8I-5 explicit Auto host policy and pickup (accepted at5cf5b5c)

The backend-injected pickup loop in packages/agent/turn-pickup.ts reads one I4 row
at a time and delegates inspection/work to H/I2. A completed position advances;
busy/aborted/unfinished positions remain resumable. Scan/work/elapsed and complete
output caps bound one sequential invocation. Canonical post-reconciliation state,
not a raw discovery hint, selects preparation or approved execution.

The server-side Auto policy binds exact project owner email to a current account
ID, requires explicit hosted enablement and pinned local Auto configuration, and
resolves only the operator Auto secret. Per-exchange account admission precedes
network; normalized known usage updates the existing event/lifetime counters in
one transaction, while unknown/aborted or failed settlement retains its estimate.
Actual-over-estimate usage closes further provider dispatch. Account admission is
for the existing single-account-database deployment, not shared-host quota control.
Trusted configuration is config/agent-host.json (version1, an explicitly listed
Auto model and canonical capability limits), alongside the existing models.yaml
Auto profile. Both files are bounded local reads; no model discovery occurs.
FORGE_AGENT_HOST_ENABLED=1 and hosted mode are required; this slice created no
activation configuration. Operator agent-chat pickup exposes the headless boundary
with truthful bounded continuation/failure exits. No server auto-start, HTTP/UI, queue/schema or renderer
change. [The evaluation](history/V2-8I-5-EVAL.md) records focused execution and the separate
exact-source acceptance. The bridge stays disabled.


### V2-8I-6 authenticated finite wake (accepted at dce5628)

POST /api/v2/agent/wake is an explicit private Bearer-only owner-wide wake hint,
separately disabled by default. A private sessions.user_id/user-row snapshot supplies
immutable numeric/email identity; public user data and existing submit/decision
routes are unchanged. Prefix JSON admission is1024bytes, fatal UTF-8/identity encoded,
exact{} with no query overrides. Responses expose only fixed202 accepted/coalesced
or sanitized refusal; no transient job capability or private work results.

The dependency-injected host coordinator limits two admitting/running owners,
128cooldown records, one job per owner, five-second admission cooldown, one dirty
bit and two sequential I5 pickup cycles within110seconds. Pinned Auto sessions
reuse I5 account admission and H/I2 authority under empty account/meter contexts.
No second durable queue, automatic startup/submit/approval trigger or browser-owned
worker. Completed-position cursors exist only in the finite job; later wakes restart
from null, and no complete-drain guarantee is made. Pending admission is refused
after close/expiry while an unabortable opening retains its bounded slot until settled.

Owned close aborts preparation and reports drained:false after a bounded observation
if necessary. HTTP close notification uses that helper; existing global signals and
other jobs remain unchanged. Restart requires another explicit wake, with canonical
ambiguity/replay fences. Approved terminal history can consume the finite prefix
before later work; wake does not guarantee owner-wide progress.
[Evaluation](history/V2-8I-6-EVAL.md) and independent acceptance
record exact source, focused tests and limitations. No production activation or
live model qualification occurred.

### V2-8I-7 exact-turn wake (accepted at3da0801)

The project-scoped POST /api/v2/projects/:id/conversation/wake accepts exact
{generation,turnId} under the same private Bearer account snapshot, eligibility
and default-off host/wake flags. Its2048-byte strict UTF-8/identity parser precedes
I1 and generic parsing; its handler precedes the conversation fallback. The shared
I6 singleton snapshots an optional immutable target. Owner-wide/targeted work
shares all slots, cooldowns, deadline and close behavior. Only identical mode and
project/generation/turn coalesces; a different active target returns busy without
replacing work or setting dirty. There is no waiting target list.

First admission reserves capacity/deadline before policy opening and H inspection.
Pending identical callers share that outcome. An already-admitted coalesced202
acknowledges an earlier bounded hint, not current validity or dispatch. The pinned
Auto target adapter reinspects/re-authorizes every invocation and calls I2 directly,
without I4 discovery. Submitted state alone selects I5 provider lookup; approved
and terminal states need none. A bounded completion envelope has no discovery
cursor and permits at most one dirty follow-up after definitive completed work.
Refused, interrupted, erroneous or unfinished results stop. H/I2 still owns every
durable effect, approval, revision/lease and cancellation fence.

Operator agent-chat work-auto --owner OWNER --project ID --input FILE uses the
same adapter, exact2048-byte generation/turnId JSON, trusted numeric account lookup,
110second cancellation, cleanup and workExitCode. Provider/run/worker/budget
overrides are refused. Independent CLI processes rely on canonical leases and
shared account admission, not HTTP-local caps. No schema/query, UI or renderer
change; owner-wide wake remains finite. [Evaluation](history/V2-8I-7-EVAL.md) records focused
execution, earlier harness/timing uncertainty and the separate
independent acceptance.


### V2-8I-8 existing-deck browser Assistant (accepted at b9c2d20)

The embedded project editor's existing right-rail tab contains AssistantPanel.
Framework-free v2assistant/assistantController modules own captured private HTTP
requests, bounded current-slide/selection semantic scope, one mutation lane,
finite status observation and explicit retry. Saved chat is reference material;
only the current request and canonical semantic reads enter the bounded turn.
Proposals display text and chart/table data with explicit Approve/Reject. Send
submits through H, then asks I7 to wake the exact generation/turn. Approval uses
its clicked stored revisions and the same target wake. Neither opening nor
polling dispatches work. Cancel supersedes a pending UI wake lane and calls H;
browser lifetime never owns durable work. Existing host flags remain default-off.

SceneViewer supplies the editor bridge. Send/Approve pin credential/document/
project at intent, commit accepted pending inline text, wait/save current engine
state, then capture durable revision and recheck drafts/identity. Grid editors stay
mounted across tabs, so their Apply-only drafts block rather than vanish. Title
drafts and pending title writes also block. Old proposals cannot be rebound after
a human save. Composer navigation guards disclose unsent-message loss explicitly.

A succeeded run is loaded from the authoritative project, with the same captured
credential. Async document preparation ends in a final synchronous current/clean
revision guard before detach/attach. Selection, current slide, zoom, scroll and
connected focus are preserved where valid. Local edits/drafts/save activity defer
replacement; explicit Load saved changes remains available after blocked or failed
loading, including grid/title drafts. Dirty documents use existing save-copy and
explicit discard/load choices. Loading clears session undo; the panel discloses
Version history restoration rather than replaying server changes locally.
Account/foreign/auth expiry latches private state closed against late callbacks.
Availability/export/page reads have owned aborts on expiry/disposal; these abort
UI requests and do not cancel durable work.

The availability helper exposes only {ok,version,enabled}, owner-checked before
and after asynchronous store access and matched to numeric account identity.
GET /api/v2/projects/:id/conversation/availability and agent-chat availability
share it; neither resolves a provider/secret nor claims work. HTTP remains thin,
private/no-store, Bearer-only, strict about authority inputs, with no admin bypass.
The narrow rail is a modal overlay with topmost-dialog Escape, focus return and
mutually exclusive left/right rails. Inactive panels are hidden and cannot focus.
No model, compiler, renderer, store schema/query or canonical H/I2/I5/I7 authority
changed. Contract/evidence and independent review status are indexed in
[V2-8I-8-EVAL.md](history/V2-8I-8-EVAL.md).

### V2-8J-2 immutable project web-source registry

Independently accepted at frozen source
`6d51cd409945e94266e23596b57f925553e62e31`.

`src/projects/sources.js` exposes headless inspect/register/resolve/list/clear over
the canonical owner-checked project transaction. Explicitly selected normalized
web snippets live in `v2_project_sources`; `v2_project_source_catalog` holds private
generation/revision/capacity/policy counters. Both adapters initialize these
project-child tables under their established schema setup. Canonical project
deletion cascades them, retaining its existing owner/admin policy. New source
operations accept exact owner bindings with no admin override.

`packages/tools/web-source.ts` uses the existing canonical result's strict WebSource
definition and shares F/J1 hash/project/URL/retrieval validation. First retained
provider/retrieval metadata survives exact semantic repeats; absent/empty
publication labels preserve existing identity. Data remains untrusted and private.
Registration requires current saved-project and catalog snapshots. Independent
catalog revisions change on insertion; clear advances generation/revision even
when empty, fencing old registration. It changes no scene, deck revision/history
or H counters. Chat clear/history restore preserve sources; source clear is not
restored by Version history. Unknown source IDs resolve as missing within the
authorized project, with no global lookup or network fetch.

Adapter-bound SQL caps actual UTF-8 sizes before returning strings. SQLite uses
capped BLOB projections and fatal decoding preserving BOM bytes. A bounded513-row
metadata check enforces catalog integrity without materializing all retained
content; at most24 selected bodies are canonicalized/hash-validated. Binary/C
keyset cursors bind catalog snapshots. Clear deliberately skips body/aggregate
validation with valid catalog authority so corrupt private bodies can be removed.
Malformed catalog authority refuses, leaving canonical project deletion as final
recovery. Capacity is512sources/4MiB,16KiB per source and384KiB complete DTO.

The source-only PostgreSQL wrapper retains deliberate domain errors privately,
throws an existing fencing sentinel through canonical rollback and restores the
original outside the transaction. H's generic error policy/interface is unchanged.
No new operation deadline or cancellation semantics are claimed; existing lock
waits remain. No source-aware scene attachments, verified locators/claims, public
surface, automatic J1/H/Assistant registration, model/search call or activation is
added. The approved policy keeps selected snippets until source clear or canonical
project deletion, with existing backup/media limits. [Contract](history/V2-8J-2-PLAN.md),
[evaluation](history/V2-8J-2-EVAL.md) and state distinguish source, evidence and acceptance.

### V2-8J-3 headless citation-reference observations

Independently accepted at frozen source
`edda5ec7c2105bebff4a429a04b3fbe5b09048b4`.

`src/projects/citation-references.js` exposes `createCitationReferenceChecker(backend)`
with one `check(binding, request)` method. The approved headless domain checks the
current exact owner's saved slide/element targets and J2 retained sources in one
canonical parent-locked transaction. A narrow `withCitationReadTransaction` adapter
projection carries the full saved document, actual dialect and internal query
capability, without scene-save or H approval hooks. Existing source/runtime shapes
stay unchanged. PostgreSQL shares the rollback-preserving private-domain refusal
bridge with J2; `source-read.js` supplies the same catalog/body validators to both
domains, without nested transactions or a second SQL implementation.

The complete binding/request is strict-cloned before awaits. Expected saved project
revision and source generation/revision fence the complete read. At most24 requested
references/sources reuse J2's capped SQL and selected-body validation; outputs are
bounded384KiB, deeply frozen and contain only snapshot counters and per-input
observations. Targets use exact live slide and recursive element IDs, never
semanticRef/tombstone fallback. An iterative walk visits each requested element-
target slide once, with10000 total elements and128 child levels; overflow refuses
the complete request. Duplicate element IDs are ambiguous rather than first-match.
Hidden/locked/group/chrome existence grants no edit authority.

`snippet-locator.js` validates optional excerpt-relative half-open UTF-8 ranges and
exact scalar quotes. No trimming/normalization/BOM removal or page/URL interpretation
occurs. Absent locator always reports not-requested; a requested locator with a
missing source reports unavailable. Retained lone-surrogate excerpts report
unsupported-excerpt before encoding; actual byte/code-point bounds precede exact
mismatch/match. Valid literal replacement and supplementary characters are supported.
Target presence, retained source and locator status are independent; claimSupport
is always not-assessed. No URL/title/excerpt/quote or unrelated scene is returned.

No retained content, catalog/document/history/chat write, scene schema/command,
provider context, public route/CLI/UI, renderer change or activation is added. These
are current-snapshot observations, not attached citations or reusable approval;
later writes must re-enter canonical authority after save/restore/clear/delete.
Existing adapter lock waits remain; cardinality/traversal limits do not establish
a new deadline or cancellation guarantee. [Contract](history/V2-8J-3-PLAN.md),
[evaluation](history/V2-8J-3-EVAL.md) and state distinguish implementation from acceptance.

### V2-8J-4 revisioned scene citation lifecycle

Independently accepted at exact source
`665cd0459b0f267b32e808a59046e3d0b914e74f`, after explicit bounded metadata/history
and copy/export containment approval. Validation/review evidence is in
[evaluation](history/V2-8J-4-EVAL.md).

Optional scene-owned `citations` contain versioned citation/target/source IDs,
source generation, optional excerpt-relative UTF-8 byte ranges and a versioned
content digest. They contain no source body, quote, claim or saved trust flag.
Shape/byte/capacity/tuple checks and project-wide ID uniqueness cover engine/raw
scene ingress and canonical document save/restore; source.projectId must match
the canonical document. Unresolved or fabricated same-project records remain
unverified data, allowing exact session undo after durable payload pruning and
source clear without another ledger or document.

`src/projects/citations.js` exposes headless `createProjectCitations(backend)` with
attach, remove and inspect. Strict captured owner bindings have no admin bypass.
Attach/inspect fence current project/catalog snapshots and reuse J2 transaction-
local catalog/body validators; attach verifies exact target/protection and any
transient scalar quote. The narrow `withCitationTransaction` adapter projects
canonical saveScenes/history with actual dialect and private rollback semantics;
existing H/source/read-only transaction shapes remain unchanged. Attach/remove
apply validated human citation.put/remove batches and commit one canonical revision
and history entry. Complete replacement no-ops preserve bytes and counters. Removal
needs no catalog/body access and can remove orphaned/protected-target metadata.

Shared `packages/model/citation-targets.ts` indexes exact identities with aggregate
10000-node/128-depth bounds and protected ancestor/group scopes. J3 uses the same
index without changing its slide-existence semantics. Browser-safe content
projections and WebCrypto hashes cover authored text/chart/table/image/group/slide
content, explicit absent payloads and lossless JSON-escaped Unicode. They exclude
geometry/style/chrome/IDs/citations; aggregate projection input is capped384KiB.
Inspection separates target, content equality, current retained/stale-generation
source and range validity; claimSupport is always not-assessed. A stored range has
no quote and cannot report quote-matched. Old generations never revive after clear.

Normal edits retain anchors; deletion leaves element orphans. Duplicate remapping
uses a cardinality-aware exact ID map and deterministic citation IDs; unresolved
targets remain scope-mismatched. Recompile carries arrays verbatim and detached
scenes stay authoritative. Canonical undo/history restore exact metadata without
restoring sources. Agent payloads cannot introduce citation commands or cited raw
slide inserts; ordinary edits and engine-owned duplicate/undo effects preserve
records. Existing tool catalogs and provider projections gain no citation data.

Generic cited new-project creation/import refuses before writes. J5 below adds
a separately accepted qualified source-aware copy seam. Canonical
PPTX preflight refuses any nonempty citation array before producing native bytes,
including hidden/stale/orphan targets, without private source resolution. Uncited
projects/exports retain existing behaviour. Portable citation presentation remains
separately gated in the [roadmap](ROADMAP.md#assistant-search-source-integrity).
No new route/CLI/UI, model/search call, source retention, activation or deployment
is supplied by this headless implementation.


## Source-aware project copy — accepted J5

`src/projects/copy.js` captures the complete bounded JSON request/binding before
awaiting, validates live scenes, and qualifies referenced immutable sources in one
exact-owner parent transaction. Copy-only adapter callbacks insert the destination
project and canonical create-history row with its selected catalog/bodies; runtime,
source and citation callbacks gain no destination-write capability. Reuse J2's
bounded catalog scan and24-body chunks, source identity and canonical byte limits.
Source IDs/project/generation are rebound; all other scene/citation data and original
retrieval provenance survive. Missing/stale/corrupt/foreign sources refuse the whole
copy. Each destination retains snippets independently until its own clear/delete;
no chat, run, approval, original history or unrelated source is copied.

Private HTTP `POST /api/v2/projects/:id/copy` and `npm run copy-project -- <id>
--input <file|->` share the headless authority. CLI uses FORGE_PROJECT_TOKEN;
supplied invalid sessions cannot downgrade to local owner-null access, and admin
CRUD grants no source-copy override. Explicit copies have no automatic retry or
exactly-once promise. Lost commit acknowledgement reports an unknown complete-copy
outcome; confirmed rollback leaves no partial destination.

Existing Save-as-new controls use captured auth/document/route/viewport and draft
checks, pending-save dispatch fences and restore coordination. A successful guarded
transfer installs returned scenes in a fresh engine with empty session undo and a
new route/query identity. Route history writes precede source release; new edits,
Assistant/grid/title drafts, viewport/navigation/session drift defer or suppress
adoption. The committed copy remains available independently. Generic cited create/
import and central native export refusal remain; no provider/research authority or
host activation is added. Exact source `f6487737` is independently
accepted; [evaluation](history/V2-8J-5-EVAL.md) retains
focused execution, visual/response limits and cleanup. Later direction/authority
remains solely in the [roadmap](ROADMAP.md#assistant-citation-native-presentation).

### J6-1 owner-qualified citation speaker notes (accepted ecf82d3f)

`src/projects/citation-export.js` exposes metadata-only `inspect` and exact-owner
`render` over the canonical citation read transaction. Each render captures a strict
revision/generation/disclosure request before awaiting storage, validates the complete
saved document/catalog, resolves referenced sources in24-item pages and checks
unique same-slide targets, current content anchors and optional UTF-8 range bounds.
Visibility follows J4's anchored non-chrome scope; ordinary visible locks are allowed.
The immutable title/URL projection leaves the parent lock before native generation.
`renderUncited` independently refuses any citations, preserving the existing consent-free
path without silently discarding metadata. No scene, catalog, chat or history write occurs.

The renderer's trusted callback factory owns a private single-use prepared handle;
raw JSON/options cannot issue one. `source-notes.ts` assigns portable Selection Pane
names in native draw order and verifies actual OOXML objects, unique native IDs,
slide relationships and complete notes text after normalization. Title/URL fields
are reversible quoted literals with visible control/bidi escapes. No excerpt,
appended Forge identifier, range, hash or provider field enters notes. Authored
scene asset embedding retains its inherited policy; notes never fetch sources.
Complete bounded Notes-editor text is preserved; printed notes-page fit is not
promised. A cleared/deleted source cannot revoke a captured or downloaded file.

`npm run export-project -- <id> --output <new-path> --include-source-notes` binds
`FORGE_PROJECT_TOKEN` once, observes counters, then renders that exact snapshot
without retry/admin override. Uncited output needs no flag. `export-file.js` writes
owned0700/0600 temporary resources on the output filesystem, flushes/closes complete
bytes and exclusively hard-links the final name. It never overwrites an existing
target or publishes partial bytes; unsupported publication refuses and a failed
post-publication acknowledgement reports an unknown complete-file outcome.
Existing unqualified saved GET, raw and file renderers still refuse cited scenes.
The separately qualified browser interaction is described below. Further presentation scope remains solely in the
[roadmap](ROADMAP.md#assistant-citation-native-presentation).


### J6-2 browser citation notes export (accepted6068a2a7)

`app/server/v2-native-export-routes.js` exposes metadata GET and explicit qualified
POST over the accepted J6-1 facade. Strict shared trusted-token verification binds
one exact owner, including credential-free local-null only; admin/cookie fallback
cannot reveal sources. Raw-family private headers precede CORS, a2KiB identity
UTF-8 JSON parser precedes the global parser, and late failures remain bounded and
static. CORS OPTIONS is a non-disclosing exception. Both operations share process
admission2host/1owner through actual work settlement, including disconnected callers.
Only notes POST has the new64MiB complete-artifact ceiling; no renderer/cache/job,
source fetch or document mutation is added. The ordinary uncited GET retains CRUD
permissions and size behavior, adding saved-revision/no-store metadata and a stable
cited-refusal code/header. That refusal cannot grant qualified export authority.

`nativeExport.js` coordinates one captured flow per Workspace/SceneViewer scope.
A saved-revision match, captured token/session epoch, route/navigation generation,
mount/document identity and live clean-state checks guard every awaited stage and
link activation. Metadata/errors are strict8KiB actual UTF-8 responses, notes bytes
are bounded64MiB; uncited Blob behavior remains inherited. Fresh explicit modal
consent sends exact counters once. Cancel/unmount/route/session changes and actual
AI approval/reload invalidate late delivery. Blob anchors are removed and clicked
URLs revoked after a bounded1second grace; cancellation cannot revoke an already
requested download or interrupt settled server-library work.

`ProjectExports.jsx` owns the topmost portal/focus trap, initial Cancel focus,
Escape/backdrop cancellation even while rendering, scrollable disclosure and
return focus. Whole-dialog scrolling preserves readable disclosure and reachable
actions when short/zoomed viewports cannot fit all content. Editor pointer guards preserve unapplied inline/data/title drafts;
engine/saved revisions and pending save/copy/restore/reload refs require clean
saved state even in Done. No implicit commit/save/discard/reload occurs. Browser
UI shows only revision/count and the disclosure, never a retained source preview.
The three existing controls share this coordinator. See [focused evidence and
current review status](history/V2-8J-6-2-EVAL.md); all later work is in the roadmap.

### J6-3 saved Sources inspector (accepted8d34c95f)

`src/projects/citation-view.js` projects one owner-qualified saved document/catalog
transaction into strict title/URL-only pages. It shares J4 target/content/source/
range observations, reads only selected current-generation bodies, and binds
opaque24-row cursors to project revision, catalog generation/revision and scope.
Missing targets and cleared sources remain separate unverified observations;
claim support is always not-assessed. No excerpts, digests or source/provider bodies
enter the shared browser DTO. There are no source/document/history writes.

GET `citation-view` has an early private raw-family boundary before CORS/global
parsers, strict Bearer-owner authority and2host/1owner admission held through
actual settlement even after abort. Query/cursor/success/error bounds are8KiB/
512bytes/256KiB/8KiB. `inspect-project-sources` uses the same domain facade and
owner session; no HTTP-only authority or store/SQL change is added.

`SavedSources.jsx` is an explicitly opened, read-only section in the bound editor
Inspector. It shows the saved revision, complete literal title/URL and separate
statuses, with no link, preview or automatic fetch. Pointer-only focusout capture
preserves title/inline drafts while retaining native source text selection. Buttons
also preserve grid drafts. Keyboard editing behavior stays inherited. The client
retains one transient read, fixed bounded response storage, periodic event-loop
yielding and a15second body deadline with non-awaited cancellation. That deadline
does not bound server SQL locks or fetch-header delivery. Session epochs, current
scope/document/navigation and authoritative save/copy/restore/reload invalidate
private rows and late reads. Closed/inactive views do not poll or retain pages.
See [focused evidence and review status](history/V2-8J-6-3-EVAL.md).

### J6-4 headless editable References appendix (source under review)

`source-appendix.js` captures exact owner/project/theme/request before awaiting,
then reuses one `withCitationReadTransaction` for metadata-only preview or
`withCitationTransaction` for consented apply. Shared `citation-qualification.js`
extracts the accepted notes export's saved target/content/visibility/catalog/range
checks without adding export capability. Both operations refuse unresolved
associations completely. Equal URLs alone never merge distinct retained IDs;
first occurrence and saved containing-slide ordinals determine the reference list.

`packages/compiler/source-appendix.ts` owns all page geometry and typography.
Normalized design roles supply resolved native text; explicit measured lines
preserve ordinary word boundaries and split long values only at graphemes.
Readable floors, repeated headings/continuation labels/support notice, complete
value preservation and finite project/page/byte/node bounds fail closed. Collision
checking reserves one revision-bound namespace against all existing scene/element
identities. No provider sees layout controls or raw theme data through this path.

One human engine batch inserts pages and sets them detached; `saveScenes` writes
one new durable revision/history row with existing pruning and atomic rollback.
Existing scene content/order/ownership/citations and source catalog remain intact.
No manifest, source excerpt, stored consent or second authoritative document is
added. Unknown save acknowledgement never retries; current history must be inspected.

`add-project-references` previews only counters/counts/design fingerprint/notice.
Apply requires explicit counters/fingerprint and `--include-source-text`; strict
owner tokens cannot downgrade or use admin source override. Returned JSON/errors
never echo retained values. Full titles/URLs are deliberately copied into ordinary
scene/history text: normal project/admin/copy/export and later scoped AI-read rules
apply, independently of source/chat clear. Source registry privacy is unchanged.
An existing editor keeps drafts and stale-save protection until deliberate reopen;
no live adoption/browser control/scheduler/provider dispatch is introduced. Existing
qualified notes export is required for a cited project and retains its consent/
preflight guards. See [evidence and review status](history/V2-8J-6-4-EVAL.md).
