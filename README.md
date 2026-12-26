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
  The open-source AI presentation maker. A free alternative to Gamma that runs on your computer.
</p>

<p align="center">
  <b><a href="https://deepnar.github.io/presentation-forge/">Try it in your browser</a></b> ·
  <b><a href="#run-it">Run it</a></b> ·
  <a href="published">Samples</a> ·
  <a href="LOCAL_SETUP.md">Setup help</a> ·
  <a href="https://github.com/Deepnar/presentation-forge/discussions">Ask something</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-242424?style=flat-square" alt="MIT license" /></a>
  <a href="https://github.com/Deepnar/presentation-forge/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Deepnar/presentation-forge/ci.yml?branch=main&style=flat-square&label=tests&labelColor=242424" alt="Test status" /></a>
</p>

https://github.com/user-attachments/assets/be25845a-0a28-470e-83e1-7a351b980e54

<p align="center">
  <b>That deck, as it came out:</b>
  <a href="published/heatwave.pptx">PowerPoint</a> ·
  <a href="published/heatwave.pdf">PDF</a> ·
  <a href="published/heatwave-report.docx">Word report</a> ·
  <a href="published/heatwave-script.docx">speaker script</a> ·
  <a href="published#the-full-film">the full film (2 min)</a>
</p>

## What you get

- **Slides you can edit.** Click a word and type. In PowerPoint, too: real text and charts, not pictures.
- **The Word report and the speaker script**, written with the deck.
- **Sources you can check**, on the slide and in the reference list.
- **74 kinds of slide, 68 themes.** Change the whole look in one click.
- **Your own material.** Links, papers, PDF, Word, CSV or an old `.pptx`.
- **Your say.** You approve the plan first, and every edit the Assistant suggests.
- **Any AI.** Your own key, a free model, or one on your computer.
- **Your files at home.** Only model requests and web research leave your machine.

<img src="docs/media/themes.webp" alt="Nine kinds of slide, each in a different theme: a cover with a photo, a bar chart, a timeline, a big number, a pyramid, two overlapping circles, a four-box grid, steps and a comparison" />

## Run it

With [Docker](https://docs.docker.com/get-docker/), nothing to build:

```bash
curl -fsSLO https://raw.githubusercontent.com/Deepnar/presentation-forge/main/compose.yaml
docker compose up -d --wait
```

Open <http://localhost:8090>, then add a key from OpenAI, Anthropic, Gemini,
Groq or OpenRouter (which has free models), or use a local model through
[Ollama](https://ollama.com). Stuck? [LOCAL_SETUP.md](LOCAL_SETUP.md).

On Windows, type `curl.exe` instead of `curl`. The steps for
[Windows, Mac and Linux](https://deepnar.github.io/presentation-forge/#/install), one at a time.

The [trial](https://deepnar.github.io/presentation-forge/) needs none of this: the real editor, themes and downloads,
with the AI's part played back from a recorded run.

Already use Claude Code, Claude Desktop, Cursor, VS Code or Gemini? They can
work on your decks over MCP.

## Same question, different room

"How volcanoes erupt", once for *Young and curious*, once for *Knows it well*.
The level changes the sources, the facts and the order, not only the words.

<p align="center">
  <img src="docs/media/levels.webp" width="640" alt="Two opening slides on volcanoes. For the young and curious: Why do volcanoes erupt? For people who know it well: Shallow fragmentation triggers monogenetic eruptions." />
</p>

A model can still be wrong. Check the facts before you present.

## More

[How it is built](docs/ARCHITECTURE.md) · [Host it for others](docs/DEPLOY.md) · [What is next](docs/ROADMAP.md) · [Contribute](CONTRIBUTING.md) · [Report a bug](https://github.com/Deepnar/presentation-forge/issues) · [Security](SECURITY.md)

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
