# Handoff — 2026-12-26 (evening)

On `main`, everything pushed. The internals, the front end, level and pictures,
other AI apps with their sign-in, the README and the film are done. What is left
is putting it online and telling people.

**Next, in order**

1. **The film's voice.** Kokoro sounds flat however the lines are written
   (pitch spread 7.5 semitones, 8.0 with livelier lines). The owner chooses:
   keep it, another speech model, or their own voice. Lines are in
   `out/film/voice/lines2.json`; `out/film/cut.mjs` joins the film and
   `out/film/check/sync.py` measures each line against its caption. Run it after
   every cut.
2. **Hosting.** The Docker image was built and used from a fresh clone on
   2026-12-26: account, deck over MCP, themes, PowerPoint, PDF, bundle, report.
   Not tried there: a deck written by a model (the trial had no key). It needs the
   owner's server, name and mail account; steps in `out/launch/hosting.md`.
3. **On the hosted site:** sign in from claude.ai and ChatGPT (`/mcp`), which
   only reach a public address.
4. **Release v0.2.0** and the GitHub description, which still says 34 themes.
   Both need the owner's go-ahead. Notes are in `out/launch/release.md`.
5. **Posts**, by the owner: `out/launch/posts.md`, `out/launch/spread.md`.

**Known and not fixed** is in ROADMAP, *Level and pictures*. The one people may
meet: a headline edited until it wraps covers the line under it.
