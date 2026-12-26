# Handoff — 2026-12-26 (night)

On `main`, everything pushed. **Version 1.0.0 is the first full release.** The
landing page and a trial of the whole app are public at
<https://deepnar.github.io/presentation-forge/>, published by GitHub Pages from
every push to `main` (ARCHITECTURE, *The public site*). The trial has no server:
its AI answers are one recorded run, and it says so.

Installing needs one file and no build. `.github/workflows/install.yml` tries the
install page's own lines after every new image: Linux on Intel and ARM, a Mac
(through Colima), Windows (Docker inside WSL2), and the public setup of
`docs/DEPLOY.md` with HTTPS, PostgreSQL, a shared model, backup and restart.
Docker Desktop's own installer was never tried.

**Next, in order**

1. **Posts**, by the owner: `out/launch/posts.md` (texts with both links) and
   `out/launch/spread.md`. awesome-selfhosted only from 6 January 2027, sent by a
   person.
2. **A real site** may come from a friend's server: `out/launch/HOST-FORGE.md` is
   the page to give them. The owner has no credit card. Once it is up, sign in
   from claude.ai and ChatGPT (`/mcp`), which only reach a public address.
3. **A pair of volcano decks nobody had to correct.** The two in `published/`
   were edited by hand, and the page says so. Write them again when there are AI
   calls. ROADMAP step 8 of the release list has the faults to look for.
4. **Answer what people report.**

When the app gains a request to the API, `test/public-site.test.js` fails until
the trial answers it too (`app/web/site/server/`).

**Known and not fixed** is in ROADMAP, *Level and pictures*. The one people may
meet: a headline edited until it wraps covers the line under it.
