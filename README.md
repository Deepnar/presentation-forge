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
  Free, open source, and it runs on your computer.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-242424?style=flat-square" alt="MIT license" /></a>
  <a href="https://github.com/Deepnar/presentation-forge/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Deepnar/presentation-forge/ci.yml?branch=main&style=flat-square&label=tests&labelColor=242424" alt="Test status" /></a>
</p>

https://github.com/user-attachments/assets/03ef67c6-c27e-4871-bde8-5323a43d7ccc

<p align="center">
  <b>Open the deck from the film:</b>
  <a href="published/heatwave.pptx">PowerPoint</a> ·
  <a href="published/heatwave.pdf">PDF</a> ·
  <a href="published/heatwave-report.docx">Word report</a> ·
  <a href="published/heatwave-script.docx">speaker script</a>
</p>

## Run it

With [Docker](https://docs.docker.com/get-docker/):

```bash
git clone https://github.com/Deepnar/presentation-forge.git
cd presentation-forge
docker compose up -d --build --wait
```

Open <http://localhost:8090>, then add a key from OpenAI, Anthropic, Gemini,
Groq or OpenRouter (which has free models), or use a local model through
[Ollama](https://ollama.com). Stuck? [LOCAL_SETUP.md](LOCAL_SETUP.md).

## Same question, different room

"How volcanoes erupt", asked twice: once for *Young and curious*, once for
*Knows it well*. The level changes the sources, the facts and the order, not
only the words.

<img src="docs/media/levels.webp" alt="Two opening slides on volcanoes. For the young and curious: Why do volcanoes erupt? For people who know it well: Shallow fragmentation triggers monogenetic eruptions." />

## One slide, nine of the 68 themes

One click, and every slide is measured and fitted again. The AI never places
anything itself, so text does not run off the page.

<img src="docs/media/themes.webp" alt="The same slide in nine themes, light and dark" />

## Why not just ask a chat app?

For five rough slides, do. The trouble starts at the second change: you ask
again, get a new file, and lose what you had fixed. Here you click the word and
type.

- **It stays yours.** Real text and charts in PowerPoint, not pictures of slides.
- **Facts keep their source**, on the slide and in the reference list.
- **Start from what you have:** links, papers, PDF, Word, CSV or an old `.pptx`.
- **Nothing changes behind your back.** You approve the plan, and every edit the Assistant suggests.
- **Use your own AI app too.** Claude Code, Claude Desktop, Cursor, VS Code and Gemini can work on your decks over MCP.
- **Your files stay on your machine.** Only model requests and web research leave it.

A model can still be wrong. Check the facts before you present.

## More

[How it is built](docs/ARCHITECTURE.md) · [Host it for others](docs/DEPLOY.md) · [What is next](docs/ROADMAP.md) · [Contribute](CONTRIBUTING.md) · [Ask something](https://github.com/Deepnar/presentation-forge/discussions) · [Report a bug](https://github.com/Deepnar/presentation-forge/issues) · [Security](SECURITY.md)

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
