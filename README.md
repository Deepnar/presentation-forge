<p align="center">
  <img src="app/web/public/logo.svg" width="88" height="88" alt="" />
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/name-dark.svg" />
    <img src="docs/assets/name-light.svg" width="700" alt="Presentation Forge" />
  </picture>
</p>

<h2 align="center">Bring the topic. <i>Leave with the deck.</i></h2>

<p align="center">
  Slides you can edit, the Word report, and what to say on each slide.<br />
  Open source. Runs on your computer, with your own AI key or a local model.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-242424?style=flat-square" alt="MIT license" /></a>
  <a href="https://github.com/Deepnar/presentation-forge/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Deepnar/presentation-forge/ci.yml?branch=main&style=flat-square&label=tests&labelColor=242424" alt="Test status" /></a>
  <img src="https://img.shields.io/badge/themes-68-242424?style=flat-square" alt="68 themes" />
  <img src="https://img.shields.io/badge/slide%20types-73-242424?style=flat-square" alt="73 slide types" />
  <img src="https://img.shields.io/badge/exports-PowerPoint%20%2B%20Word-242424?style=flat-square" alt="Exports PowerPoint and Word files" />
</p>

<p align="center">
  <a href="docs/media/demo.mp4"><img src="docs/media/demo.gif" width="860" alt="A topic typed into Presentation Forge becomes a finished deck, which is then edited, restyled and presented" /></a>
</p>

<p align="center">
  <a href="docs/media/demo.mp4"><b>Watch the full demo</b></a> (2 min, with sound) ·
  <a href="#run-it">Run it</a> ·
  <a href="#real-output">See real output</a> ·
  <a href="https://github.com/Deepnar/presentation-forge/discussions">Ask something</a>
</p>

## Run it

You need [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/Deepnar/presentation-forge.git
cd presentation-forge
docker compose up -d --build --wait
```

Open <http://localhost:8090> and pick where the AI comes from:

| | What you do | What it costs |
|---|---|---|
| **Your own key** | Settings → AI connection. OpenAI, Anthropic, Gemini, OpenRouter, Groq, or any address that speaks the OpenAI format | What your provider charges. OpenRouter has free models |
| **A local model** | Install [Ollama](https://ollama.com), then `ollama pull qwen3:4b` | Nothing, and nothing leaves your computer |

The demo above was made with a free model, Nemotron 3.5 Lightning on OpenRouter.
A very small model gives thin slides. macOS, Windows, Linux and
troubleshooting: [LOCAL_SETUP.md](LOCAL_SETUP.md).

## What it does

<table>
  <tr>
    <td width="50%"><img src="docs/media/ask.webp" alt="The request read back as a short list: topic, audience, length, look and sources" /></td>
    <td width="50%"><img src="docs/media/plan.webp" alt="The plan of the talk, slide by slide, waiting for approval" /></td>
  </tr>
  <tr>
    <td><b>It reads the request back.</b> Topic, length, who speaks, links and papers to read. It asks only for what is missing, and you can change any line.</td>
    <td><b>You approve the plan.</b> It researches the web, papers and your own files, then shows the outline. No slide is written until you say so.</td>
  </tr>
  <tr>
    <td><img src="docs/media/editor.webp" alt="The slide editor with a finished deck open" /></td>
    <td><img src="docs/media/assistant.webp" alt="The Assistant proposing a change to a slide, with Approve and Reject" /></td>
  </tr>
  <tr>
    <td><b>A real editor.</b> Text, pictures, shapes, charts, tables, icons, layers, guides, notes, history. Every object stays an object in PowerPoint.</td>
    <td><b>An Assistant that asks first.</b> It proposes a rewrite, a new slide or another layout. Nothing changes until you approve it.</td>
  </tr>
  <tr>
    <td><img src="docs/media/themes.gif" alt="One slide changing through eight themes" /></td>
    <td><img src="docs/media/report.webp" alt="The report made from the same talk, open for reading, ready to download as Word" /></td>
  </tr>
  <tr>
    <td><b>68 themes, one click.</b> 34 designs, each in light and dark. Or take the look from your own PowerPoint.</td>
    <td><b>The report and the script too.</b> A Word report in your college's own template, and what to say on each slide, from the same facts.</td>
  </tr>
</table>

**It pitches the talk at the people in the room.** Five levels, from *Young and
curious* to *Knows it well* and *Here to decide*. The level changes which sources
are read, which facts are picked and how the talk is built, not only the words.

Also: open and edit any `.pptx`, upload PDF, Word, Markdown or CSV as the
source of truth, leave room and a link for a picture you want to add yourself,
split a talk between speakers, keep references per slide, save your own layouts,
and present with a speaker window.

## Why not just ask a chat app for slides?

You can, and for a rough five slides it is quicker. The trouble starts with the
second change: you ask again, get a new file, and lose what you had fixed.

| | A chat app | Presentation Forge |
|---|---|---|
| Fix one word | ask again, or open PowerPoint | click it and type |
| Change the look | ask again and hope the text still fits | one click, and everything is fitted again |
| Where a fact came from | sometimes a link in the chat | a source on the slide, and a reference list |
| Report and speaker notes | separate requests that drift apart | made from the same facts as the slides |
| Where it all lives | in a chat | in one project, with its history and files |

You do not have to choose. **Settings → Connected apps** gives you a key, and
Claude Code, Claude Desktop, Cursor, VS Code and Gemini can then make and change
your presentations here over MCP, while you keep the editor.

## Why the slides hold together

When a model places things itself, text runs off and boxes collide.

**Here the model never writes layout.** It cannot name a position, a colour or a
font, because those fields do not exist in what it is allowed to answer.

| | Decides | Written by |
|---|---|---|
| **Content** | what a slide says and what kind of slide it is | the model, checked against a schema |
| **Layout** | where everything goes and how large it is | code, which measures the text first |
| **Theme** | colours, fonts, shape | people |

So a theme change never breaks a slide, your edits survive a rewrite, and the
`.pptx` is native text and charts, not pictures of slides.

## Real output

Three decks from an earlier version, each with its report and script. Click a slide for the PDF.

| Mixed-mode HPC | First impressions | Perovskite solar cells |
|:---:|:---:|:---:|
| [<img src="published/previews/mixed-mode-programming.webp" width="280" alt="Mixed-mode programming deck in the Sci-Fi HUD theme" />](published/mixed-mode-programming-presentation.pdf) | [<img src="published/previews/first-impressions.webp" width="280" alt="First impressions deck in the Letterpress theme" />](published/first-impressions-presentation.pdf) | [<img src="published/previews/perovskite-solar-cells.webp" width="280" alt="Perovskite solar cells deck in the Academic theme" />](published/perovskite-solar-cells-presentation.pdf) |
| [PPTX](published/mixed-mode-programming-presentation.pptx) · [report](published/mixed-mode-programming-report.docx) · [script](published/mixed-mode-programming-script.md) | [PPTX](published/first-impressions-presentation.pptx) · [report](published/first-impressions-report.docx) · [script](published/first-impressions-script.md) | [PPTX](published/perovskite-solar-cells-presentation.pptx) · [report](published/perovskite-solar-cells-report.docx) · [script](published/perovskite-solar-cells-script.md) |

## Your data

Projects, files, accounts and keys live in one SQLite file on your machine, and
keys are encrypted. Only model requests and web research leave it. With Ollama,
model requests do not either. Check the facts before you present: a model can
still be wrong, and every claim keeps its source so you can look.

## Work on it

Node 24. Everything the app does also runs from the command line.

```bash
npm install && npm run fonts && npm run brand
npm run dev                                 # http://localhost:5173
npm run forge -- new "<topic>" --research   # outline
npm run forge -- generate <slug>            # deck
npm run test:core
```

| Read | For |
|---|---|
| [LOCAL_SETUP](LOCAL_SETUP.md) | what a source install needs, and troubleshooting |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | how it is built |
| [DEPLOY](docs/DEPLOY.md) | running it for a lab, a class or the public |
| [ROADMAP](docs/ROADMAP.md) | what is done and what is next |
| [CONTRIBUTING](CONTRIBUTING.md) | how to send a change |

Questions go to [Discussions](https://github.com/Deepnar/presentation-forge/discussions),
bugs to [Issues](https://github.com/Deepnar/presentation-forge/issues), security
problems [privately](SECURITY.md).

If it saved you an evening, a star helps other people find it.

<p align="center">
  <a href="https://www.star-history.com/#Deepnar/presentation-forge&Date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Deepnar/presentation-forge&type=Date&theme=dark" />
      <img alt="Star history" width="600" src="https://api.star-history.com/svg?repos=Deepnar/presentation-forge&type=Date" />
    </picture>
  </a>
</p>

[MIT](LICENSE). Logos, college templates and files you add stay yours.
