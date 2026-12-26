# Handoff — 2026-12-26

Branch `level-and-pictures`, pull request 16. Merge it when CI is green.

**Next, in order**

1. **A part named in the topic can go missing.** "Trees, white roofs and water"
   gave no part on white roofs: `covered()` in `src/ai/understand.js` leaves the
   named parts out of `cover` because the topic already holds them, so the
   planner's check of what was asked never sees them. When a topic names two or
   more parts, hand them to the planner.
2. **Demo film.** The first half is recorded in `out/film/a2`, with voice marks.
   `out/film/partB.mjs` (the editor half) ran dry end to end; it needs a project
   made from the fixed code, with a report. Re-sync with `out/film/sync.sh`
   first. Join with `out/film/cut.mjs`.
3. **README.** Rewritten and uncommitted: it points at `docs/media/*`, which
   does not exist yet. Make the pictures, then commit both together.
4. Hosting, promotion, release v0.2.0 and the GitHub description (the last two
   need the owner's go-ahead). Drafts are in `out/launch/`.
