# Handoff, 2026-12-24

Work on `main`; a large job gets a short branch and a pull request. The work
left is under **Finish line** at the top of [ROADMAP.md](ROADMAP.md#finish-line).
Earlier handoffs are in Git history.

## Where things stand

- **The product is built.** A topic, a document or a PowerPoint becomes a deck
  that opens in the editor, with a report and a speaker script. The owner
  approved the front end on 2026-12-24 ("satisfied with all the front end"):
  do not restyle it.
- **Branch `theme-pairs`, pull request 15** holds the latest work and all of
  pull requests 13 and 14: every theme in light and dark, honest slides,
  faster first load, tests in three parts plus PostgreSQL, the new README and
  its film. Once 15 is merged, close 13 and 14. Merging waits for the owner.
- **A real run is in the README's film.** Made with Nemotron 3.5 Lightning, free
  on OpenRouter: about 80 calls and ten minutes for ten topic slides, a report
  and a script. The film is `docs/media/demo.mp4`.
- **What that run taught** is in the roadmap (*Release*, 5) and in
  [TRAPS.md](TRAPS.md), last three entries.

## Next

1. Hosting. [BLOCKED.md](BLOCKED.md), section 1, says what is needed from the
   owner; [DEPLOY.md](DEPLOY.md) has the steps. Generation inside the Docker
   image has not been run.
2. A new release on GitHub. The only one is `v0.1.0`, the old product.
3. Launch posts. Drafts are in `out/launch/` on the owner's machine, not in
   Git. Only the owner posts them. awesome-selfhosted takes the project from
   2027-01-06 on, and only from a person.
4. Not tried on a real model: a deck from an uploaded document, "this report
   is the truth, this PowerPoint is the look", a report on its own.
5. Sharing: ask the owner how before building it.

## Good to know

- One free call can hang for five minutes before the app gives up and asks
  again. The screen keeps naming the slide it was on.
- `/api/v1/key` on OpenRouter tells how many of the day's 1,000 calls are used.
  Another project uses the same key.
- `v2-live-chrome-4f` failed once in CI because Chrome closed in the middle of
  it, and two test servers can pick the same port when many run at once. Both
  pass alone.
