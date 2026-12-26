# Handoff — 2026-12-26 (evening)

On `main`, everything pushed. The internals, the front end, level and pictures,
other AI apps with their sign-in, the README and the film are done. What is left
is putting it online and telling people.

The README is short and opens on a 33-second film; the two-minute one plays in
`published/`. The owner accepted the film's voice; it stays. Installing needs one
file and no build: GitHub publishes the image after every green `main`
(`.github/workflows/image.yml`).

**Next, in order**

1. **Two more sample decks** for `published/`, when there are AI calls (the free
   ones ran out on 2026-12-26). Read ROADMAP step 8 of the release list first:
   seven decks were turned down there, with the faults to look for.
2. **Hosting.** The Docker image was built and used from a fresh clone on
   2026-12-26: account, deck over MCP, themes, PowerPoint, PDF, bundle, report.
   Not tried there: a deck written by a model. The owner wants it to cost
   nothing, for the owner and for the people using it: `docs/DEPLOY.md`, *Where to
   host it free*, has what is free today and the catches. The owner has no
   credit card, so Oracle is out; what is left without one is GitHub Codespaces
   (a copy each visitor starts on their own free hours), the owner's own PC
   behind Tailscale Funnel, a college server, or Azure for Students. Steps in
   `out/launch/hosting.md`.
3. **On the hosted site:** sign in from claude.ai and ChatGPT (`/mcp`), which
   only reach a public address.
4. **Release v0.2.0** and the GitHub description. Both need the owner's
   go-ahead. Notes are in `out/launch/release.md`.
5. **Posts**, by the owner: `out/launch/posts.md`, `out/launch/spread.md`.

**Known and not fixed** is in ROADMAP, *Level and pictures*. The one people may
meet: a headline edited until it wraps covers the line under it.
