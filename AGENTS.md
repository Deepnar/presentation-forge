# Working on Presentation Forge

For people and coding tools. How it is built is in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); how to send a change is in
[CONTRIBUTING.md](CONTRIBUTING.md).

Node 24, ES modules. The packages are strict TypeScript that Node runs as it is;
the rest is JavaScript, and the interface is React.

## The one rule

**The model never writes layout.** It writes content that is checked against a
schema. The compiler decides where things go, and the renderers draw what the
compiler decided. Content that carries a coordinate, a colour or a font name is
a fault. If a slide needs a layout that does not exist, add a layout.

## Commands

```bash
npm install
npm run fonts          # the theme fonts; without them everything is measured wrong
npm run dev            # API on 5174, interface on 5173
npm run dev:mail       # the same, with a mailbox that catches what is sent
npm run typecheck
npm run types:generate # after a change to a schema in packages/model
npm test               # everything
npm run test:core      # without a browser
npm run test:browser   # one at a time; they share the built interface
npm run forge -- new "<topic>" --research   # a deck without the interface
npm run forge -- generate <name>
```

Settings come from `.env` (`.env.example` lists them). PostgreSQL tests are
skipped when there is no server.

## Checking a slide

A `.pptx` that was written is not a slide that looks right. Make pictures of it
and look:

```bash
npm run render decks/<name>/deck.yaml
npm run preview decks/<name>/out/deck.pptx
npm run drawcheck      # was every field drawn
npm run themematrix    # does the text fit, in every theme
npm run textcheck      # did the text survive
```

## Where things are

| Folder | What is in it |
|---|---|
| `packages/model` | what a presentation is: schemas, types, and the commands that change it |
| `packages/compiler` | content to placed slides |
| `packages/editor` | drawing and editing a slide in the browser |
| `packages/renderer-pptx`, `renderer-docx` | PowerPoint and Word |
| `packages/agent`, `tools`, `skill` | the Assistant |
| `packages/brief` | what was asked for |
| `src/ai` | research, outline, slides, report and script |
| `src/projects` | saved presentations, SQLite and PostgreSQL |
| `src/mcp` | other AI apps |
| `app/server` | the API: thin, everything it does the command line can do |
| `app/web` | the interface; `app/web/site` is the public page and its trial |
| `themes` | 68 themes |
| `tools` | checks and generators |

## Habits

- A comment says why, never what.
- Nothing about one school or company belongs in the code; it is a setting.
- What one account can reach is tested in `test/tenancy.test.js`. Keep it so.
- [docs/TRAPS.md](docs/TRAPS.md) lists mistakes that were already made once.
