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
  An open-source AI presentation maker, and a free alternative to Gamma.<br/>
  You get slides you can edit, the Word report and the speaker script.
</p>

<p align="center">
  <a href="https://deepnar.github.io/presentation-forge/"><img src="docs/assets/try.svg" height="44" alt="Try it in your browser" /></a>&nbsp;
  <a href="#run-it-at-home"><img src="docs/assets/run.svg" height="44" alt="Run it at home" /></a>
</p>

https://github.com/user-attachments/assets/be25845a-0a28-470e-83e1-7a351b980e54

<p align="center">
  Nobody tidied that deck up. <a href="published">Open the PowerPoint, the report and the script</a>.
</p>

## What you get

- **Slides you can edit**, here and in PowerPoint: real text and charts, not pictures.
- **Sources you can check**, on the slide and in the reference list.
- **Your own material**: links, papers, PDF, Word, CSV or an old `.pptx`.
- **Your say.** You approve the plan first, and every edit the Assistant suggests.
- **Any AI**: your own key, a free model, or one on your computer.

### 74 kinds of slide, 68 themes, one click between them

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/themes.webp" />
  <img src="docs/media/looks.webp" width="100%" alt="Nine slides, one after another, each of another kind and in another theme: a cover with a photo, a bar chart, a timeline, a big number, a pyramid, two overlapping circles, a four-box grid, steps and a comparison" />
</picture>

### Say who is listening

Both decks answer "How do volcanoes erupt?". The level changes the sources, the
facts and the order, not only the words. Click one to download its PowerPoint.
(Both were edited by hand afterwards, as you would before a talk.)

<table>
  <tr>
    <th width="50%">For the young and curious</th>
    <th width="50%">For people who know it well</th>
  </tr>
  <tr>
    <td><a href="published/volcano-curious.pptx?raw=true"><img src="docs/media/volcano-curious.webp" alt="Slide: Is it runny or sticky? Runny magma, like cooking oil, lets gas bubbles out. Sticky magma, like peanut butter, traps them." /></a></td>
    <td><a href="published/volcano-deep.pptx?raw=true"><img src="docs/media/volcano-deep.webp" alt="Slide: Fragmentation does not have to end in an explosion. The usual view beside viscous shear near the conduit wall." /></a></td>
  </tr>
  <tr>
    <td align="center"><a href="published/volcano-curious.pptx?raw=true">PowerPoint</a> · <a href="published/volcano-curious.pdf">look inside</a></td>
    <td align="center"><a href="published/volcano-deep.pptx?raw=true">PowerPoint</a> · <a href="published/volcano-deep.pdf">look inside</a></td>
  </tr>
</table>

## Run it at home

On Windows, Mac or Linux, with [Docker](https://docs.docker.com/get-docker/):

```bash
curl -fsSLO https://raw.githubusercontent.com/Deepnar/presentation-forge/main/compose.yaml
docker compose up -d --wait
```

Open <http://localhost:8090> and add a key from OpenAI, Anthropic, Gemini, Groq
or OpenRouter (which has free models), or use a local model through
[Ollama](https://ollama.com). In Windows PowerShell, type `curl.exe`.
[Every step, one at a time](https://deepnar.github.io/presentation-forge/#/install).

Your files stay on your computer. Only model requests and web research leave it.
Claude Code, Cursor, VS Code and Gemini can work on your decks too, over MCP.

The [trial](https://deepnar.github.io/presentation-forge/) is the same app with the AI's part
played back from a recorded run, so your own topics need the real one. A model
can still be wrong: check the facts before you present.

## More

**Using it:** [Setup help](LOCAL_SETUP.md) · [Ask something](https://github.com/Deepnar/presentation-forge/discussions) · [Report a bug](https://github.com/Deepnar/presentation-forge/issues)

**Working on it:** [How it is built](docs/ARCHITECTURE.md) · [Host it for others](docs/DEPLOY.md) · [What is next](docs/ROADMAP.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md)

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
