# Identity review: why it looks like every other site, and what to do

Written 2026-12-22, after the owner said the site is "conventionally good
looking" but has "the look of multiple different websites with the same look".
The redesign is the **last** item before release (owner, same day). Until then
new screens are built plain, so this lands as a re-skin and not a rebuild.

## The verdict

The owner is right, and the causes can be named. Seen fresh at 1440x900:

| On the page | Why it reads as generated |
|---|---|
| Cream ground, near-black ink, one orange | The default palette of the last two years of generated sites |
| A huge condensed capital headline, one phrase in coloured serif italic | The default "designed" headline |
| `01 - TYPE A TOPIC` in small spaced monospace | The default section label |
| Three slides tilted in a fan | The default product shot |
| Pill buttons, one orange and one outlined | The default pair |
| White cards, 12px corners, a soft shadow, on every screen | The default container |
| Pinned scroll scenes that explain one step each | The default landing structure |

None is wrong alone. Together they are the average of what a model produces when
asked for something distinctive, and Ember was chosen that way: a palette and
type picked from a list of directions, then applied. **Nothing in it comes from
the product.** Swap the wordmark and it could sell anything.

Two deeper faults, which a new palette would not fix:

- **The site talks about slides more than it shows them.** The product draws
  finished slides in 34 designs. The landing shows a handful, small, of one
  topic.
- **The app and the landing are two sites.** The landing has the brand; the
  screens people use have small grey text in boxes.

## What only this product can do

It turns one set of words into 34 finished designs, live, in the browser, from
the same code that writes the PowerPoint. No template gallery does that, and no
other site can fake it. That is the identity.

## The proposed direction: the site wears the deck

The interface has no style of its own beyond a quiet frame. **Its colour and
display type come from the theme in play.**

- **Landing:** no hero illustration. The first screen is one real slide, edge to
  edge, and it is the headline. Pick another theme and the whole page changes
  into it: ground, type, buttons, footer. Type a topic and the words on that
  slide are yours. The demonstration is the page.
- **Workspace:** a wall of slides on neutral grey, as on a light table. No
  cards. Built this way on 2026-12-22.
- **Editor:** neutral grey frame; the deck's own theme colours the few places
  the interface needs an accent (selection, the active slide).
- **Between them** one continuous object: the slide clicked in the workspace
  becomes the slide in the editor.
- **What stays the same everywhere:** the mark, one text face, and a strict set
  of parts: square slide edges, one small radius for controls, hairlines, no
  shadows, no pills.

What it costs: the theme tokens already exist and are contrast-checked, and the
scene renderer already runs in the browser. The work is a mapping from theme to
interface tokens with checks for all 34, and a landing rebuilt around one slide.

What it risks: some themes make poor interfaces (neubrutalist, HUD). The frame
takes ground, ink, accent and display face only, and falls back to neutral where
contrast fails.

## Rules for whatever is chosen

1. Every decision answers "why this product?" If the answer fits any site, drop it.
2. Not used: cream and orange; a serif italic word in a sans headline; numbered
   monospace labels; tilted fans; pills; soft-shadowed white cards; gradient
   text; a dark section for contrast's sake.
3. Real slides, large, never screenshots and never placeholder words.
4. Judge it beside five current AI products with the names covered. If ours
   cannot be picked out, it is not done.
5. Two directions are built as real pages and compared before one is applied:
   this one, and one from outside it to keep it honest.

## Decisions for the owner

- The mark: the molten F was the owner's choice and belongs to Ember. In this
  direction it is drawn flat, in the page's ink. Keep it, or redraw?
- Whether the forge theme (heat, "Forge a deck") survives at all.
