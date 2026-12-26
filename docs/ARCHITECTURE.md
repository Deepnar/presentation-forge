# How it is built

Presentation Forge turns a topic, or your own material, into a slide deck you can
edit, and a report and a speaker script that match it. One core in `src/` and
`packages/` serves three front ends: a command line (`src/ai/pipeline.js`), an
API (`app/server/`) and a web page (`app/web/`).

```
brief → research → story → outline → you approve → slides → project in the editor
                                                       ↘ report · script · .pptx .pdf .docx
```

## The model never writes layout

Asked to write slide code, a model has to do coordinate arithmetic and guess how
wide text is, and every rewrite moves everything. So layout is out of its reach:

| Layer | Holds | Made by |
|---|---|---|
| **Intent** | what a slide says and how its parts relate | the model, checked against `packages/model/intent.schema.json` |
| **Compiler** | arrangement, sizes, fit | `packages/compiler/`, from the theme's values |
| **Scene** | the exact objects on the slide | the compiler, then a person's edits through the command engine |

The browser (SVG) and PowerPoint (`packages/renderer-pptx/`) draw the same scene.
There are no screenshots of slides with text laid over them.

Choosing another layout changes the intent (`packages/compiler/layout-choice.js`),
not coordinates. What a person edited, deleted or moved survives when a slide is
compiled again (`carryEdits`).

A theme (`themes/*.yaml`) has two halves that never meet. `tokens` are exact
values, read only by the renderers. `voice` is tone, read only by the model. A
model that sees a hex colour starts inventing them.

## From a topic to a deck

1. **Brief.** `src/ai/understand.js` reads the message and the files once and
   fills in a brief (`packages/brief/`). What it guessed is marked as a guess,
   and the chat asks only for what is missing.
2. **Research.** `src/ai/research.js` searches the web, or reads only your files,
   or both. Links and papers you name are read first (`src/ai/readings.js`).
   Pages are judged for being about the subject.
3. **Story.** `src/ai/talk.js` thinks the whole talk through before anything is
   written: what each slide proves, and with what. The deck, the report and the
   script are all written from it. The listeners' level
   (`packages/brief/levels.js`) sets what is searched for, how it is explained
   and in what order.
4. **Outline.** You change it and approve it. Nothing is written before that.
5. **Slides.** One call for each slide (`src/ai/generate.js`), with a grammar that
   fits its type. Every slide is saved as it lands, so a lost connection picks up
   where it stopped.
6. **Checks.** Claims are looked for in the sources (`grounding.js`), slides that
   do not serve the subject are found (`coherence.js`), and text that is too long
   is rewritten, never cut (`fieldlength.js`).
7. **Project.** `finalizeDeck` makes the project you edit. The deck's YAML stays
   as the source it was made from.

Pictures: the model describes one, and the app looks for it in free libraries,
keeps its credit, and leaves an empty frame when nothing fits
(`src/ai/images.js`). The model never supplies an address.

## The project

A project is one document of scenes with a revision number
(`packages/projects/`). Every change is a command (`packages/model/commands.ts`)
applied by one engine (`engine.ts`), whether it comes from the mouse, the
Assistant or another app, so undo, history and autosave treat all of them alike.
A save names the revision it was made on and is refused if that is no longer the
last one.

SQLite is the default store; PostgreSQL is chosen with `FORGE_PROJECTS_BACKEND`.
Both pass the same tests (`src/projects/store.js`, `store-postgres.js`).
Pictures are kept by the hash of their bytes. Text from your sources stays with
the project and never enters a deck or an export unless you say so.

The report (`src/projects/report.js`, `packages/renderer-docx/`) and the script
(`src/projects/script.js`) belong to the project. A report can be written into a
college's own Word template: the template's file is opened and its body replaced,
so its styles, header and margins are kept. Without one, a plain template is used.

## The Assistant

It reads the open slide, what is selected and what you wrote, and answers with a
proposal made of the same commands (`packages/tools/`). You approve it, then the
engine applies it. A turn is saved, so it survives a closed page
(`packages/agent/`). The model never supplies ids, owners or revisions.

## Models

`config/models.yaml` lists the jobs (writer, research, critic and so on), and
`src/ai/ollama.js` sends each one to Ollama or to any service that speaks the
OpenAI format. Ollama is given the schema as a grammar. A service gets the schema
as an instruction, and the answer is checked here.

An account has one connection: a service, a key and a model (`src/connection.js`).
A key goes to its own service and to no other, is stored encrypted, and is never
sent back to the page. A daily token limit is checked before every call.

There is no model of our own. Whoever runs a server can share one
(`FORGE_AUTO_API_KEY`).

## Other apps

An app that speaks the Model Context Protocol can work on your presentations at
`/mcp` (`src/mcp/`), with a key from Settings or by signing in (OAuth 2.1). Its
model does the writing. It sends a kind of slide and its words; there is no way to
send a position, a colour or HTML. Each change is a revision that History can take
back.

## The web page

React and Vite. `App.jsx` is the shell, `SceneViewer.jsx` the editor, and drawing
is in `packages/editor/`, which knows nothing about React. Views and the drawing
code load when they are needed.

`app/web/site/` builds the public page with a trial of the app and no server. It
is the same app; `site/server/` answers its requests inside the page. What needs
a model is played back from one recorded run, and it says so.
`test/public-site.test.js` fails when the app asks for something the trial does
not answer.

## Accounts

One switch, `FORGE_HOSTED`, separates a server for other people from a private
install. On a shared server everybody brings a key and Ollama is off.

- An administrator is a role, never an address.
- Identity, logos, keys and themes belong to one account.
- Pictures and downloads take the session cookie, for reading only. Everything
  that changes something takes the bearer token.
- A setting in `config/` that is not kept per account is for administrators.
- Deleting an account deletes its projects and decks first.

`test/tenancy.test.js` holds all of this in place.

## Checks

A `.pptx` that was written proves only that it was written. Four questions, in
order:

1. Is the box on the slide? Watched inside every render (`src/geometry.js`).
2. Was the field drawn? `npm run drawcheck`
3. Does the text fit? `npm run themematrix`, `node tools/capfit.mjs`
4. Did it survive the render? `npm run textcheck`

Then look at the pictures. No check replaces that.

## Where data lives

| Place | What |
|---|---|
| `config/forge.db` | accounts, keys (encrypted), projects, history, pictures, files |
| `decks/<name>/` | the YAML a deck was made from, its research and its renders |
| `config/identity.yaml`, `config/identities/` | names and institution, for the install and for each account |
| `brand/logos/`, `brand/users/` | logos |
| `reference/` | a college's own report template |
| `.plate-cache/`, `decks/.specimen-cache/` | can be deleted at any time |

None of these are committed. `src/paths.js` lists the variables that move them,
and in Docker they are on one volume.

It needs a program that keeps running and a disk: writing a deck takes minutes,
and LibreOffice, Poppler and Chrome are used. It does not fit serverless hosting.
[DEPLOY.md](DEPLOY.md) has the setups that were tried.
