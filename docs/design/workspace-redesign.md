# The workspace redesign

The audit of 2026-12-23 and what is built from it. Work still to do is in
[`ROADMAP.md`](../ROADMAP.md), *Front end, after it*.

**Scope** (owner, 2026-12-23): every screen a signed-in person works in is
redesigned: chat, projects, the editor, themes, settings, profile, report,
research, script, admin. The landing page and the pages in its footer (Guide,
Usage, Contact, Privacy, Terms) stay as they are, and so do the colours.

## What was found

| | Counted or seen |
|---|---|
| Text | 26 sizes written about 30 ways; 67 % of them under 13 px |
| Shape | 13 corner radii, 12 shadows |
| Buttons | 251 written by hand beside 109 of the shared one; the same for 79 inputs and 22 selects |
| Waiting | shown six ways: the word "Loading…", spinners, pulses, a skeleton in three places |
| Screens | each has its own width, left edge and heading; most carry a paragraph under the title |
| Menu | open on arrival, on every screen |
| Admin | five tabs of statistics; what is broken is on the last one, among ten panels |
| Editor | 106 buttons with a 24-slide deck; the tools are words that run off the edge; the side panel covers the slide on a laptop; on a phone the slide is cut off |
| Movement | none between screens |

## The rules

1. **One frame.** A narrow rail of labelled icons, at the foot of the screen on
   a phone. Lists open over the work and close again. Nothing is open that was
   not asked for. The editor has the whole window.
2. **One heading.** `Page`: the name on the left, actions on the right,
   nothing under it. All pages share one width and one left edge.
3. **Say it once, where it is needed.** No subtitles. An explanation belongs
   in an empty state, beside a choice that would otherwise be a guess, or
   behind a hint.
4. **Six text sizes:** `caption` 12, `ui` 13, `sm` 14, `body` 15, `title` 18,
   `heading` 28. `caption` is for facts beside something, never for something
   to act on; it also names the icons of a rail.
5. **Three shapes:** controls (`rounded-md`, 10 px), cards and dialogs
   (`rounded-card`, 16 px), pills. All soft, and so is every slide thumbnail:
   a cover, a filmstrip slide, a layout or theme preview (owner, 2026-12-23).
6. **One of each part**, in `components/ui.jsx`: `Button`, `IconButton`,
   `Segmented`, `Menu`, `Field`, `Toggle`, `Dialog`, `Skeleton`, `Empty`.
7. **One primary button** to a screen, in ember.
8. **Waiting keeps the shape** of what is coming (`Skeleton`); a button that is
   working shows its spinner in place. No page says "Loading…".
9. **One thing leads into the next** (owner, 2026-12-23: the whole site should
   feel like an experience, alive to the touch). A click always has a visible
   answer, and what appears grows out of what was pressed:
   - pressing: controls give a little; a choice that is made changes colour and
     its mark slides to the new place instead of blinking there;
   - opening: a menu grows from its button, a panel comes from its edge, a row
     unfolds; closing is the same movement back, quicker;
   - arriving: lists settle in one after another, once, not on every visit;
   - going somewhere: a project's cover becomes its editor and shrinks back
     into its card; other screens cross over;
   - finishing: something made, saved or added is shown where it landed.
   Movement never delays the next click, runs on opacity and transform, stays
   under about 300 ms, and is gone when reduced motion is asked for.
10. **A finger is 44 px.** Controls grow on a touch screen.
