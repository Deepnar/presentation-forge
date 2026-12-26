# Roadmap

Status of every feature, and what was learned building it. The **Learned**
entries are the point of this file — they record things that were not obvious
beforehand and would otherwise be rediscovered the expensive way.

Legend: `[x]` done · `[~]` in progress · `[ ]` not started

> **V2 is merged; work happens on `main`** (2026-12-22, M1 below). Entries that
> name branch `v2` or `origin/v2` record how a slice was built at the time.

---

> **Every future work item lives in this file.** [`PRODUCTION.md`](PRODUCTION.md)
> is a launch-readiness snapshot, [`BLOCKED.md`](BLOCKED.md) says why an item
> cannot move, and the other documentation explains the system as it is. None
> of them is a second to-do list.

<a id="finish-line"></a>

## 0. Finish line — the order the product gets finished in

Agreed 2026-11-01: finish the whole V2 product, nothing cut, with the gated
slice protocol dropped (see `AGENTS.md` → Development workflow). This list is
the order of work; the numbered sections below keep the history and the detail
each item points at. Each item is complete when its *done when* is true in the
running app, not when its code exists.

Decisions taken with this list, so nobody re-litigates them:

- **Hosting stays Express + Vite in a long-running container**
  (`docker/`), not Next.js on Vercel. Generation is a multi-minute stream that
  shells out to LibreOffice and Chrome; it is not serverless work. §12's V2-6/V2-7
  "on Vercel" done-whens are replaced by F9 below.
- **The Assistant runs on whichever provider the account has** — Auto, a BYOK
  key or local Ollama — not only on an operator-enabled Auto host.
- **The editor is where a deck lives.** Every finished generation lands there;
  the legacy deck page and its server routes are gone (F11, 2026-12-23).
- **Core before the front end** (owner, 2026-11-11). The pipeline, the
  project model and the editor's behaviour are finished before any visual
  redesign starts: F1g, F1h, F2, F3, F4 (with F4b), F7, F8 and F9 come first.
  F5 then redesigns the whole site in one pass, together with F6 and F10
  (which are surfaces), and removes what F11 would remove instead of
  redesigning it. An editing behaviour that feels broken is core, not
  front end, and is fixed when found.

**The short list first** (owner, 2026-12-22): finish the text-fit task, R1,
the signed-in screens (F5, F6), F10, F11 and a release. The admin redesign,
plugins (F12) and the extra public pages follow after it. Several steps a
session; model runs go through the owner's OpenRouter key.

**Internals, the front end, speed, then the release** (owner, 2026-12-22,
replacing the order in the short list above). Screens designed before the internals settle are
designed twice, and the old deck page is deleted, not restyled.

- *Internals, in order:*
  1. **[x] the rest of R1** on the real model, fixing what breaks (2026-12-23,
     see R1, *Run 4*);
  2. **[x] the content faults under R1** (2026-12-23; what is left is listed
     there);
  3. **[x] one home for a deck** (2026-12-23). A deck's address opens the
     editor by itself and the old deck page is gone. The editor names who
     presents a slide or shares the slides out, changes the amount of text,
     links the research, report and script, and downloads a PDF, Markdown or a
     zip; the projects page duplicates a project and can delete what it was
     written with. A deck that cannot convert says why, and a project follows
     its deck when the deck is rewritten (ARCHITECTURE).
     A chat message about a finished deck goes to the Assistant in the editor
     since F10. The server routes only the old page used went with F11;
  4. F10, one AI connection. Its first part, **[x] running out of tokens
     partway** (2026-12-23), came from the owner's own use of the old version:
     a deck stopped before its last slides, looked stuck, said nothing, and
     raising the limit did not help. All of it was still in the code:
     - a provider out of credit refused every remaining slide, each became an
       empty placeholder, and the deck counted as written. Writing now stops
       at that slide and keeps the reason with the deck; *Write the rest*
       goes on from there;
     - a stopped deck opens in the editor as it is, takes slides of the
       person's own, and gets the rest written around them later. A blank
       slide they had added was dropped by that step before;
     - refused by the daily limit, a run never ended: it stayed "Queued…" and
       every later try joined it, whatever the limit was by then;
     - coming back to a chat whose run then ended left it busy for good;
     - the limit is picked from a list that says how many decks each is worth,
       in the account and in the window that asks when it is reached;
     - work that finishes or stops while the person is elsewhere says so in a
       corner of the app;
     - usage is shown by what it was for, and the Assistant's calls on a
       person's own key, never counted before, now are;
     - names, guide, course and slide preferences come back in the next
       briefing (`src/briefing-defaults.js`); they were never kept;
     - choosing an option in the briefing no longer scrolls the chat down, and
       the button that starts the work is in view when the questions end;
     - the chat said "on this machine" while a cloud provider was in use. It
       now names where the topic is sent.
     Its second part, **[x] one connection for any provider's key**
     (2026-12-23), and its third, **[x] the Assistant takes over chat
     edits** (2026-12-23), are described under F10 below;
  5. **[x] F6b, My themes** (2026-12-23), described under F10 below;
  6. **[x] F11, remove the legacy surfaces** (2026-12-23; item 12 below);
  7. **[x] three browser tests that failed now and then** (2026-12-23). Two
     were one real fault: the "Saved projects" window was centred, so it grew
     when its list arrived and its buttons moved 13 px a row; a click aimed at
     "Save current deck" landed beside it. It hangs from the top now. The
     third, a project card saying "Preview unavailable", was never reproduced:
     a passing fault is now tried once more by itself, and the card names its
     fault (`data-cover-code`) in the test's message if it comes back.
     `FORGE_CPU_THROTTLE=8` runs any browser test as slow as a CI runner.
  8. **[x] one talk, not a pile of slides** (owner, 2026-12-23: "not having
     such level of uniformity and back to back topic connection and
     coherence"). Read end to end, the owner's SKIC deck (*First Impressions &
     Student Networking*, 22 slides, September) and the newest one (*solar*,
     December) fail the same way:
     - slides 1 to 8 of the SKIC deck make one point, that people judge before
       a word is spoken; slides 12 and 14 carry the same sentence. The solar
       deck says where pumped hydro can be built, and how long it takes, on
       three slides running;
     - 8 of the SKIC deck's 22 slides are dividers, most of them opening a
       single slide and restating it;
     - parts do not lead to each other: introductions turn into pitching with
       no word of why; the solar deck compares its three answers before
       explaining two of them, leaves hydrogen out, and never compares again;
     - sources off the subject ("Topic Modelling Meets Deep Neural Networks"
       under first impressions), and a vendor's sales line in the ending.

     Why, in `src/ai/generate.js` and `coherence.js`: the writer sees the
     *headlines* of earlier slides, not what they said, and nothing of what
     comes next; a divider's whole instruction is "Open the part on X"; a
     filler slide is told to make "a point its other slides do not make"
     without being shown them; the review reads each slide's first three items
     and asks about topic and framing, never whether one slide follows from the
     last. To build:
     1. **think the whole talk through once, and keep it** (owner, same day:
        "it should get the whole context first"). Every call to the model
        starts blank, and the outline passes on one line a slide, so what was
        worked out from the research is lost before writing starts. After the
        research, one call writes the argument: the question the talk answers,
        what each part answers, how it leads to the next, what is said where
        and the figure that proves it. It is saved with the deck, shown at the
        outline step, and goes with every later call.
        *Everything passes through it before anything is built* (owner, same
        day): the topic, audience and takeaway, the number of slides, the
        people and who takes which part, the research, and whatever the person
        brought (documents, an existing report, a PowerPoint). The deck, the
        report and the script are then all built from this one plan, so they
        argue the same thing in the same order. Not a longer prompt on the
        outline: its own step, with its own schema, checked before use;
     2. the outline follows it: one point per slide, checked for repeats
        *before* anything is written; comparisons come after what they compare;
        the writer is given what the slides before said, and the point of the
        next one, and opens from the one and hands over to the other. Where a
        model can hold it, a whole part is written in one conversation;
     3. dividers only where a part has enough under it, for every deck and not
        only a team's fixed split, saying what the part answers;
     4. the review reads whole slides in order and is asked for repeats,
        breaks and order; the same for sources off the subject;
     5. one treatment for one kind of slide through a deck, so variety comes
        from the content and not from a rule against `bullets`;
     6. **every point earns its place and has a source** (owner, 2026-12-23:
        "proper references for each topic", and no points stated "randomly for
        the sake of making the slide"). Today sources are matched afterwards,
        by looking for a slide's *numbers* in the pages read
        (`provenance.js`), so a slide without a figure never gets one, and an
        unrelated page that shares a number can. Instead the plan picks each
        point *from* the notes and carries its source along: the slide shows a
        small mark for it, the References slide groups sources by part and
        links to them, and the report and script cite the same ones. A point
        that proves nothing its slide claims is left out, and a slide with too
        little to say is merged, not padded;
     7. **pictures and diagrams where they explain something** (same day). No
        deck on this machine holds a picture, eight with automatic images on
        among them: only 2 of the 74 slide types may ask for one, the planner
        is told to avoid the rest, and the setting is off by default. The plan
        decides which points need a picture, a diagram or a chart, and says
        what it has to show; plain lists may take a picture beside them, which
        `seatImage` already allows; found pictures stay freely licensed and
        credited, and are checked against the point; when none suits, a
        diagram drawn from the content, never a decoration;
     8. measure it: a repeat-and-link score in `deckscore`, before and after,
        on the SKIC and solar briefs with the same model, and read aloud;
     9. **an empty frame that says what goes in it** (owner, same day): where
        no picture can be found or drawn, the slide keeps a dashed frame, "Put
        a picture here: …"; for a person's own report it names their figure,
        "Put Figure 3.1 from your document here: System architecture…";
     10. **the source behind the report** (owner, same day: a "three-way
        pointer reference"). A point taken from a sentence of the person's
        report that cites a source is credited to that source, and the
        reference says where it was found, "(ref. 4 in report.docx)".

     > **Learned.** Built as described in ARCHITECTURE, *The talk: thought
     > through once*. What decided the quality was not the writing:
     > - bad pages in, bad talk out. One batch judgement let an airline page
     >   through; a verdict page by page did not;
     > - asked for a whole plan and its proof at once, a small model does
     >   neither. Story first, then a few claims at a time against the passages
     >   about them;
     > - a half of the topic nothing proved was silently dropped. It is
     >   searched for by its own claims before it may go;
     > - a report's plan was made of its first pages and left out its results.
     >   How it was built and what came of it are now asked for by code;
     > - slides rewritten side by side by the last review took each other's
     >   lines: a deck that scored 96 before came out at 79 on the next run. A
     >   rewrite is now used only if the deck repeats itself no more for it;
     > - a small model hands back what it is shown: the schema's descriptions
     >   and the prompt's one example turned up in the notes. Both are cut;
     > - figures, sources and reference numbers are placed by code. The model
     >   ignored the first and invents the last.
     >
     > Not done: pictures are not lifted out of an uploaded Word file or PDF,
     > the frame only names them (8b, built since); step 2's whole part in one
     > conversation was not needed.
  8c. **[x] what the drawn deck still shows** (the first-impressions deck as a
     `.pptx`, looked at on 2026-12-23). The owner's word on it, same day:
     better than before and fine, not amazing, still flawed.
     - [x] the title slide printed its title again under itself. It now takes
       the question the talk answers, or the answer, where the talk wrote no
       line of its own;
     - [x] "before/after" was used for two things that are not before and
       after. The facts have to speak of a change now, else the slide is cards
       or bullets; a comparison needs two things to compare;
     - [x] short text was set no larger than 18 points and a lone figure sat in
       a card half the slide tall. Text and cards go up to 20, and figures with
       nothing below them take the room;
     - [x] a list's points sat as close together as the lines inside one point.
       They have space between them now where the slide has room, in the
       editor, in PowerPoint and back from an imported file
       (`spaceBefore` on a scene paragraph);
     - [x] a short list stood in the middle of its slide and a longer one at the
       top. Every content slide starts under its title now, texts one under
       another follow each other instead of floating in halves, and the title
       has one style however little the slide says (the large one is for covers
       and section slides);
     - [x] cards were as tall as the slide however little they said. They are as
       tall as what they hold, with as much space above the text as below;
     - [x] the deck was made again and read (2026-12-24, 18 slides, 81 calls,
       7 minutes, Nemotron 3.5 Lightning on OpenRouter). It is even and tidy.
       It still said things twice: two slides carried the same cards under the
       same line. A card or a line another slide has shown is left out now.
       The review had seen it, and its rewrites were thrown away: told to write
       one slide again, the model removed it and put a new one in. It is only
       offered writing it again now, and a slide taken out and put back counts
       as that;
     - [ ] thirteen of fourteen slides were lists or cards although the research
       held 68 figures. The planner is told of figures it can chart, and this
       model still did not choose one: see "does each slide say something?"
       under Release.
     > **Learned.** 24 points filled the slides better and read worse: it
     > rivalled the 30-point headings and made neighbouring slides look like
     > two decks. Evenness was worth more than a full page.
  8b. **[x] fill the frame from the document itself** (2026-12-23). The
     captioned pictures of an uploaded Word file or PDF are kept with the deck;
     opening an empty frame that names one shows it, to use or to replace
     (ARCHITECTURE, *Pictures from the person's document*). Tried on two real
     college reports, all six figures right, and in the editor.
     > **Learned.** Every page of a college PDF can carry a watermark, and
     > laying the page out unpacks it each time: 13 seconds for nine pages.
     > Only pages with a caption are opened now, after the upload has answered.
     > Trying it by hand found that three server calls in the editor had never
     > worked: `api` there is the viewer. "Save as my theme" and bringing
     > rewritten slides into an open project failed on the click; a test now
     > keeps the two apart. Two Word files uploaded at once also shared one
     > folder and could swap texts; each has its own now.
- *Front end, after it* (started 2026-12-23, told to the owner first).
  **Built and approved by the owner on 2026-12-24** ("satisfied with all the
  front end"), all but item 6 and sharing (item 5, step 11). How it works now
  is in ARCHITECTURE, *The web shell* and *The editor*. The
  audit, the scope and the rules every screen follows are in
  [`design/workspace-redesign.md`](history/workspace-redesign.md). The landing
  page and its footer pages stay; every working screen is redesigned. From the
  owner, 2026-12-23: the menu is closed on arrival, explanations leave the
  working area, and the admin screen, never touched before, is cut to what an
  admin acts on. Thumbnails are rounded and smooth, and using the site is an
  experience: opening, closing, choosing and adding all move, and one thing
  leads into the next. The editor takes the best of PowerPoint, Canva and
  Figma.
  1. **[x] one shape everywhere, and it is the soft one** (owner, 2026-12-23):
     the projects page and the editor are the two sharp-edged screens; they
     take the rounded corners of all the others, with one set of buttons,
     fields and menus. This replaces "square slide edges, small radii" in
     earlier notes;
  2. [x] the editor, completely (F5): an icon toolbar, fewer words, side panels
     a newcomer understands, easier adding and re-laying out of slides;
  3. [x] chat and creation: the briefing, the outline, watching a deck being
     made; theme names there are cut to "B…". The options themselves need a
     better look and feel, not only the list of them (owner, 2026-12-23).
     Also from the owner, 2026-12-23:
     - the chat bar is redrawn to look much more modern than it does now: the
       box, its buttons, the model choice and the send button together;
     - the model selector shows **every model the person's API key can use**,
       not the few written in `config/models.yaml`. With hundreds on some
       providers it needs a search, the ones that suit Forge first, and free
       ones marked. The list itself is fetched from the provider in F10;
     - **one start for everything.** No separate deck chat and report chat:
       one box, one set of questions, and the person says there whether they
       want slides, a report, a script or all of them;
     - **the chat understands first and asks only what is missing.** Today a
       topic is answered with ten or eleven fixed questions in a row, filled in
       like a form, whatever the person already said. Instead they write
       anything, as long as they like, and attach any number of documents. The
       model reads all of it, fills in what it can (topic, audience, length,
       people and who takes which part, theme, what to make), and asks only for
       what it could not find, in the shape that suits each: buttons for a
       choice, a number for a length, a small table for a team. How it should
       behave:
       1. what was understood is shown on one card, each line editable and
          marked as said by the person or assumed, before anything runs;
       2. at most two or three questions, together, and "start with this"
          always there; what is not answered takes its default;
       3. the model returns the same checked fields the form fills today, never
          free text that code has to guess at; a name, a roll number or a
          count it did not find in the person's words is asked for, not made
          up;
       4. it may also ask questions of its own, about this one talk, that no
          form has: a card with a question, two to four choices it wrote, the
          one it suggests first, more than one allowed where that makes sense,
          and always room to type another answer ("Your report has three
          results. Which one is the talk about?"). Only when the answer would
          change the deck, and counted in the two or three of step 2. The
          model fills a fixed question shape; the app draws it;
       5. today's fixed questions stay behind the card, as its editor and for
          when the model is unreachable or its answer fails the check.
       Core first: one call, words and documents in, brief fields and open
       questions out, tested without a screen. `thinkTalk` then takes the brief
       as it does now. All from the owner, 2026-12-23;
       **Core built 2026-12-23** (ARCHITECTURE, *What was asked for, read
       once*): `understand` reads the message and up to twelve files in one
       call, `brief.js` holds the fields, the questions and the answers, and
       the pipeline takes several files, files plus the web, and who covers
       what. `npm run forge -- read "<anything>" --upload <file>` shows what
       it makes of a message. **Tried only with a stand-in model**: read
       messages and files of the owner's kind with a real one next (one call
       each), above all for the questions it invents and whether its quotes
       are exact. Left for the screen: the box, the card, the question cards,
       and running a report and a script beside the deck when `makes` has
       them. An assignment sheet under 40 words is refused at upload as too
       little to write from; the box should let one in;
  4. [x] settings, themes, sign-in and small faults across the site. Seen on the
     way: a project opens at 100 %, not fitted, so on a laptop the side panel
     covers the right of the slide; the way back from the editor to the chat
     a deck came from is not marked; a project whose outline is not yet
     approved opens at `#/deck/<slug>` under the title "Loading…" and never
     gets its name. The Themes page speaks of YAML files,
     and its cards do not fill their column on a narrow window. The title
     slide could take a strong colour of the theme (F6b, *Learned*);
  5. **[~] what people expect a presentation maker to be able to do** (steps
     0–10 built 2026-12-24; gradients and step 11 open) (owner,
     2026-12-23, from a set of Canva screenshots: "these are far more than the
     look, they are common features"). Built one step at a time, each finished
     and usable before the next, starting now (owner, 2026-12-23) with the
     colour panel, and the remaining screens of 1–4 between them. Each step
     carries its engine command, undo, `carryEdits`, the browser drawing
     and the native PowerPoint export together; a thing that shows on screen
     and is lost in the `.pptx` is not finished.
     0. **one colour panel for every colour a person can change**: text, fill,
        outline, background, table and chart. The theme's colours first, then
        those already in the deck, those taken from its pictures, a plain set,
        a full picker with an eyedropper, and a box that takes "blue" or a hex
        code. Gradients come after it: a scene fill is one flat colour today,
        so they need the model, the browser drawing and the export;
     1. **the menus everybody knows.** Right-click on an object: icons and
        shortcuts, lock, copy style and paste style, one step forward and
        back, describe the picture (alt text). Right-click on the slide or its
        thumbnail: copy, paste, duplicate, delete, add a slide after, notes,
        download this slide. Full screen, and a list of the shortcuts;
     2. **text.** Strikethrough, capitals, bulleted and numbered lists, line
        and letter spacing, links; "Text" offers a heading, a subheading and
        body text in the theme's own type;
     3. **the slide itself.** Its background colour or picture (no command
        exists), hide a slide when presenting, lock a slide;
     4. **pictures.** A panel of every picture uploaded to the project, used
        again by a click or a drag; crop, flip, rounded corners, outline,
        see-through, shadow;
     5. **elements in one panel**, with a search and what was used last: more
        shapes (triangle, star, arrows, callouts), lines with arrowheads,
        icons, emoji, picture frames and grids of frames, dragged on;
     6. **charts and tables chosen by their picture**: bars, rows, stacked,
        lines, areas, pie and ring, scatter; and "start with data", pasted
        from a sheet or read from a CSV;
     7. **movement.** A transition between slides and a simple entrance for an
        object, plain and few, played when presenting and written into the
        `.pptx`;
     8. **presenting.** A timer, a pointer and a pen, and the next slide with
        the notes in a second window;
     9. **writing help on the selection**: shorter, simpler, longer, translate,
        through the Assistant's propose-and-approve;
     10. **finding things.** Find and replace over every slide (Ctrl+F), the
         notes included, as one undo;
     11. **sharing**: a link that only shows the deck, then comments, then
        people with access. It changes who can see a person's work, so the
        owner decides how before it is built.
     **Looking and measuring** (owner, 2026-12-23), built the same day: a View
     menu with the slides one at a time, beside their list, one under another
     or all at once; rulers in centimetres, guides pulled out of them (Shift+R)
     and the theme's margins, which moved things catch on. Guides are kept in
     the browser, not in the presentation, so they do not follow it to another
     computer or into the `.pptx`.
     Left out unless asked for: video, audio, AI voices, captions, 3D, mockups,
     whiteboards, resizing into posters and an app store. Canva spends half its
     menu on them and a talk needs none. **Also seen there:** an exported PDF
     opened in Canva had lost the spaces in its subtitles
     ("Thin-slicingisthebrain'sfastread…") while other lines kept theirs. Check
     the PDF's own text before blaming the import;
     **Smaller things asked for on 2026-12-23**, done with the screen each
     belongs to:
     - *editor*: opening or closing a panel moves everything smoothly. Today
       the slide jumps to its new size when the left or a side panel goes; it
       should glide there with the panel, and so should whatever is inside;
     - *editor*: a layer is dragged up and down in the list to change what
       lies in front, besides the buttons;
     - *everywhere in the app*: the P opens a new chat, never the landing
       page. The landing page keeps its own address and is reached by a link
       of its own;
     - *the sidebar*: away until it is wanted. Only the P stands in the corner;
       pointed at, it turns into the opener and the list comes out over the
       work, and a press keeps it there. The opener never moves, as in
       Claude's (owner, 2026-12-24; this replaced a strip of icons).
     - *the open sidebar* (built; owner, 2026-12-24, comparing it with
       ChatGPT's): the site's **name written out** at the top left where only
       the mark stands now, so the open sidebar says whose site it is; search
       as a small button beside the close button instead of a row of its own;
       a long title fades out at the edge instead of ending in "…"; the
       projects themselves listed under their own heading, each with a folder,
       below pinned; and a quiet second line under the account's name.
     **Three notes from using the editor** (owner, 2026-12-24):
     - [x] *drag select is unreliable*: a box drawn over the slide sometimes
       picks nothing and sometimes far too much. Find out why first (what a
       press begins on, the slide's full-size shapes, what "touching" means),
       then make it behave as PowerPoint's and Canva's do;
     - [x] *the header and the emblem cannot be selected.* They are the
       institution's locked chrome, so a press on them does nothing and says
       nothing. They should select like anything else, say what they are, and
       offer what can be done: hide on this slide, change for the whole deck,
       or make it an ordinary part of this one slide;
     - [x] *a picture's colours can be turned round*: black to white and white
       to black, for a dark logo or diagram on a dark slide. Browser drawing
       and the PowerPoint file alike, undoable, kept through a recompile;
  6. **[x] no words are lost when a slide is too small for them** (built
     2026-12-24; ARCHITECTURE, *Words that did not fit*) (owner,
     2026-12-23; after step 5). While a deck is made, text that does not fit is
     sometimes cut ("…but face funding…") and the rest is gone. Instead:
     - the complete text is kept with the box it was written for, whenever the
       making of the deck shortens, cuts or leaves some of it out;
     - the slide carries a mark that text did not fit, on the thumbnail and at
       the box itself;
     - whoever opens that box gets the complete text beside it, to put back,
       shorten themselves or move to a new slide; settling it clears the mark.
     The editor's present "Text too long" only sees text that is still there
     and runs over its box; it knows nothing of what was already cut. Core
     first: where the pipeline and the fitter shorten, and a field that
     survives saving, recompiling and changes of theme;
  7. [x] the new identity: not needed. The look the front end ended with is the
     identity (owner, 2026-12-24). Dark is what a new visitor sees, light is a
     choice in Settings, and the landing page has no bar on top.

  Also asked for and built on the way, 2026-12-24: the chat box in a tray of
  its own with Project, Look and the model under it, and the dots round it;
  waiting screens that draw the thing being made with its real steps; only what
  was asked for is made; one job to each side panel; all 73 editable slide types
  to choose from; the report opened from its panel; the notes panel; wheel and
  scroll that turn to the next slide.

  > **Learned.** Clicking through what the tests called finished found two
  > faults no test had: an icon or a drawn shape jumped to the slide's corner
  > when it was pressed (a move's preview wiped the transform that places it),
  > and "Change icon" was refused by the engine every time. A command is
  > finished when somebody has used its button.

  Small things seen and left, none of them blocking:
  - [ ] a generated card and the words on it move together when dragged;
  - [ ] fills that run from one colour to another (the model, the drawing and
    the export each hold one flat colour today);
  - [ ] a swipe turns the slide on a phone;
  - [ ] the theme's own accent as the first colour offered for a new shape, and
    an empty picture frame that looks at home on a blue theme;
  - [ ] a blank presentation starts on the person's usual theme's ground.
- **[x]** *Speed, after the front end* (owner, 2026-12-22; done 2026-12-24), since what is drawn
  before the redesign would be tuned twice. Measure first, on a slow laptop
  and a phone as well as this machine, then fix what the numbers show:
  1. **[x] first load of every page**: what is sent, and how soon it can be used.
     Built 2026-12-22, uncompressed: shared code 271 kB, the editor 249 kB,
     the home page 160 kB, styles 86 kB. The app's own server sends files
     uncompressed, and does not tell the browser it may keep the ones whose
     names change with their content; check what the Docker proxy adds;
  2. **[x] the landing page**: pictures, fonts and scroll scenes, smooth on a
     weak machine and still when reduced motion is asked for;
  3. **[x] the workspace and the editor**: opening a project, a long deck's
     thumbnails, dragging, typing, saving, with 50 slides and with 50 projects;
  4. **[x] the server**: slow requests, repeated database reads, previews and
     exports, several people at once;
  5. **[x] making a deck**: where the minutes go between topic and editor, how
     many model calls a slide takes, and what can run side by side. Checking
     the talk hangs together is half of all tokens (28 calls and 107,000 of
     216,000 on a 15-slide deck). A report's pages are drawn by LibreOffice
     twice, about 10 seconds each. Each
     finished deck is also drawn through LibreOffice (6–10 s), and only the
     first thumbnail and the critic use the result;
  6. **[x] a budget for each**, checked in CI, so it stays fast.

  What it came to, cold, on a laptop slowed four times with 10 Mbit/s and a
  phone slowed six times with 1.6 Mbit/s (`npm run speed`):

  | page | sent before | sent now | laptop, s | phone, s |
  |---|---|---|---|---|
  | landing | 1,040 kB | 282 kB | 1.9 → 1.2 | 6.8 → 3.0 |
  | start of a chat | 1,024 kB | 196 kB | 1.4 → 1.0 | 6.2 → 2.1 |
  | projects | 1,006 kB | 363 kB | 1.6 → 1.2 | 7.0 → 3.9 |
  | themes | 902 kB | 241 kB | 1.1 → 0.8 | 6.1 → 2.2 |
  | editor, 50 slides | 1,386 kB | 494 kB | 1.8 → 1.4 | 8.6 → 4.7 |

  - The build is squeezed once and sent that way, files with a hash in their
    name are kept by the browser, and windows nobody has opened (settings,
    search, signing in, the drawing code) load when they are wanted.
  - In use (`-- --use`, 50 slides and 50 projects, the slowed laptop): turning
    slides, dragging, typing and scrolling drop no frames; letting go of a
    dragged object takes 0.1 s.
  - The server (`-- --server`) answers in 1 to 6 ms, saves fifty slides in 14
    and writes their PowerPoint in 67. The list of themes read 34 files each
    time and held everybody up (0.7 s for eight people at once); it is kept now.
  - Making a deck no longer waits for LibreOffice to draw pictures of every
    page (6 to 10 s): the one picture used is drawn when it is looked at. A
    deck without LibreOffice installed used to fail there. Looking at a report
    and then downloading it makes the file once. Rewrites the review asks for
    are no longer thrown away.
  - Left: the model itself is the rest of the seven minutes.

  > **Learned.** The old numbers for the editor were of a sample deck shown
  > before the project was read: 110 kB of slides every visitor downloaded to
  > see for a blink. A page is ready when what the person came for is there.
- *Release, last:* preparation (F9, [`BLOCKED.md`](BLOCKED.md) §1). The older
  sections of the roadmap were searched on 2026-12-23 for work that had
  dropped out of sight. Still true, and to be done before the release:
  1. **journeys nobody has run on a real model**: a deck from an uploaded
     document, "this report is the truth, this PowerPoint is the look", a deck
     made from a report, a report on its own, and generation inside the Docker
     image. F7, F8 and F9 are ticked but owe these;
  2. **an export opened in real Microsoft PowerPoint** and Google Slides. Only
     LibreOffice has ever opened one. Needs somebody's PowerPoint;
  3. **[x] PostgreSQL in CI** (2026-12-24). Every change is now checked against
     a real one. The tests without a browser run in three parts at once, and
     those that only checked unused code or compared with old recordings are
     gone: about sixty of them, with the Assistant's never-connected web search
     (V2-8F, V2-8J-1) and `packages/model/semantics.ts`;
  4. **[x] links on the References slide** ([below](#references-links));
  5. **does each slide say something?** A slide can fit and look right and
     still make no point ("Slides that look right but do not say anything");
     Better since 2026-12-24: one fact is one statement and not padded to a
     list, a claim numbers prove is shown as numbers, and a point that came
     back with one fact is looked up in the research again. On the same ten
     points that took them from one fact each to three or four.
     > **Learned.** A list that must hold three makes a model invent the
     > third. Ask for less and look for more: the notes had it all along;
  6. **a report template from a second college**: only TCET's was ever tried;
  7. **[x] small public pages** (2026-12-24): Questions, Accessibility and
     What's new, `app/web/src/views/Help.jsx`. *What's new* gets an entry with
     every change a person would notice;
  8. **[x] the README, a demo film and new pictures** (2026-12-24, both made
     again 2026-12-26 with a voice and captions): one film of the whole app
     made with a free model, cut from real runs, in `docs/media/`;
     Cut to a third on 2026-12-26: the film plays in the page, one slide in
     nine themes, one question at two levels, and the film's own deck to open
     in place of three from the old product. Two more decks are to be written
     when there are AI calls for them; seven were looked at and turned down, for
     these faults in the generated text: an instruction to the writer printed as
     a bullet ("Include speaker note field for each bullet", 24 December), a
     call to action naming a company from a source (23 December), a number slide
     with no number, and card lines cut mid-phrase (both 26 December, volcanoes
     for *Knows it well*). Check whether today's code still lets each through.
     Also: a base theme in its own dark mode (`aurora-mesh`, `glassmorphism`)
     draws pale text on pale cards. The app offers only the `-dark` themes,
     which are fine, so this reaches decks saved before those existed.
     A quote slide prints the word "Attribution" over the speaker's name
     (`legacy-conversion.js`), which nobody would write;
  9. **[x] a new version on GitHub**: `v1.0.0`, 2026-12-26. The image of a
     released commit gets its number (`release.yml`), so `FORGE_VERSION=v1.0.0`
     keeps an install there;
  10. **[x] a search that holds on a shared site** (2026-12-26). SearXNG asks
      the engines as a browser would, so an address that asks for many people
      is taken for a robot (Google and Brave refused, Bing answered with
      decoys). `src/search-keyed.js` asks Brave Search or Tavily first when the
      operator sets a key, and SearXNG behind it. Not tried against the real
      services: no key yet.
  11. **[x] an install without a clone or a build** (2026-12-26): GitHub builds
      and tries the image, `compose.yaml` alone starts it, in 80 seconds on a
      fast line. The README opens on a 33-second film of the product.
  12. **[x] a public page and trial for nothing** (2026-12-26):
      <https://deepnar.github.io/presentation-forge/>. The landing page and the
      whole app with no server; the AI's part is a recorded run (ARCHITECTURE,
      *The public site*). Real AI on that page is not possible: it has no server
      to search, read pages or keep a key.
  13. **[x] the install, tried as a stranger would** (2026-12-26):
      `.github/workflows/install.yml` pastes the install page's own lines on
      Linux (Intel and ARM), a Mac and Windows, and starts the public setup
      with HTTPS, after every new image. Windows runs Docker inside WSL2 there,
      as Docker Desktop does; Docker Desktop's own installer was not tried.
- *Level and pictures* (owner, 2026-12-26, **[x]**; ARCHITECTURE, *Level* and
  *Image supply*):
  - **[x] who the talk is for**: five levels, each explained and shown by a
    sample sentence where it is picked. All are equally full. Since the same
    day the level also sets what is searched for, which pages are used and the
    order of the talk;
  - **[x] their own links and papers** are read first (ARCHITECTURE, *What
    somebody asks to have read*);
  - **[x] the chat asks who will listen** when nobody said, and one question
    about a broad subject itself;
  - **[x] which model it is tested on** stands under the model list and on the
    Questions page;
  - **[x] pictures on any slide**, placed by the slide's own arrangement, with
    an empty frame and a link where no free one fits, and a choice of how many.
    Layout in the editor puts one on or takes it off;
  - **[x] short slides fill their page**; a number keeps its % or degree;
  - **[x] one tick for "everyone speaks"**, for a team of any size;
  - *seen on the way, not done:* a rounded figure that is not in the notes got
    past the grounding check once; the *Bands* layout is odd for a plain list;
    the old command
    line file has no cover picture;
  - *seen while filming the app, not done:* a headline edited until it wraps
    covers the line under it, since its neighbours do not move; the Assistant
    turned "was estimated to save" into "saved".

  > **Learned.** Easy subjects hide faults. Cooling cities and coral reefs came
  > out well for weeks; Raft, transformers and diatremes for geologists showed in
  > one evening that a talk could miss its subject, stand on one paper, take a
  > line of code for a fact and stop in the middle of a sentence. Test on
  > subjects of many fields and at the far ends of the levels.
  >
  > **Learned.** A finished layout looks poor when there is little in it, and
  > the fault is on both sides: ask for more facts first, then set what there
  > is larger. Judged from decks written by a real model, never from samples
  > typed by hand, which are always the right length.
  >
  > **Learned.** A server's `Retry-After` is a request, not an order. Openverse
  > asked for 85,313 seconds and a deck slept on it; a run's own stop signal had
  > also replaced the request's time limit instead of joining it (TRAPS).

- *The very last addition, after everything above* (owner, 2026-12-23):
  **[x] every theme in a light and a dark version** (2026-12-24): 34 became
  68. Each is a theme of its own wherever one is chosen, with its own picture,
  and Light / Dark moves a deck between the two. The old dark palettes were
  redrawn and the 7 dark themes got light ones. Covers and dividers now stand
  on the theme's own title and section colours in every theme; before, only
  the ten painted ones did.

  > **Learned.** A change of theme or layout put the slides' first notes back
  > in place of a script written since, because only words typed by hand were
  > marked as the person's. A recompile that is not about words must take the
  > notes from the slide it replaces (`keepNotes`), whoever wrote them.

1. **[x] F0 — Process reset.** Protocol machinery, review records and committed
   test evidence removed; browser suites write to `out/evidence/`.
2. **[x] F1 — Every generation lands in the editor.** Done; since 2026-12-24
   a deck's own address goes there too. As planned: When a deck finishes
   (UI or CLI), its saved V2 project is created in the same step and the UI
   opens it in the editor. Re-generation and retries reuse the same project
   and keep human edits (the import path already guarantees that). The chat
   thread links to the project. *Done when:* topic → briefing → generate ends
   in the editor with the deck, with no "Open in editor" click.

   Measured 2026-11-01: **none of the 18 decks on disk imports.** The
   converter refuses whole decks for academic identity, any image slide, any
   speaker note and 24 of 74 slide types, so landing in the editor first needs
   a faithful converter, in this order:
   - **[x] F1a** Speaker notes in the scene: schema field + `notesEdited`,
     `slide.setNotes` with undo, regeneration keeps human notes, native PPTX
     notes ahead of consented citation notes, conversion keeps them, and a
     notes panel under the editor canvas.
   - **[x] F1b** Project assets: content-addressed image storage per project
     (SQLite/Postgres), owner-checked `/api/v2/assets/:hash`, inlined for
     native export with real crop/letterbox; eight image slide types convert;
     captions draw. Length caps no longer refuse a deck (renderer parity).
   - **[x] F1c** Academic identity and brand marks: team, guide and
     subject/year as editable title-slide text; banner and crest as locked
     chrome assets; presenter fallback; undeclared fields dropped and reported.
   - **[x] F1d** Every slide type converts (2026-11-11): graphs for diagram,
     dependencies, hierarchy and branching-flow; radial frameworks; layered,
     funnel and pyramid bands; quadrants, lanes and venn; charts for progress
     bars, sparklines and journeys; icon cards; faithful data tables. Context
     lines (section, standfirst, on-slide note) no longer pick a slide's
     layout and draw under the title. Text that cannot fit at the readable
     floor imports with `fitWarnings` instead of refusing; plates are stored
     once as assets. `npm run import-coverage -- --import`: every finished
     deck on disk imports.
   - **[x] F1g** (2026-11-12) The editor marks overflowing slides live (an
     amber triangle per thumbnail, a pill by the counter that jumps to the
     next and selects its first box), and dense content gets a layout
     instead of overflow: crowded graphs and sequences fold bodies into the
     notes, long context lines take two lines, card grids, stat tiles and
     tiers size by what they hold, and the shared measure counts hard line
     breaks. Overflow warnings across every deck on disk: 113 → 24.
   - **[x] F1f** Claim citations (`cites`) become owner-private project
     sources and slide citations, created with the project in one transaction.
   - **[x] F1e** Import on completion (2026-11-11): `finalizeDeck` creates or
     reopens the editor project under the Open in editor request id; the chat
     opens it when the run finishes in view; the CLI prints it. Not yet: a
     deck regenerated after its content changed reports the project as stale
     instead of updating it with human edits kept — see F1h.
   - **[x] F1h** (2026-11-12) A regenerated deck updates its existing
     project as one revision, carrying the person's edits (`carryEdits`),
     keeping detached slides and touched slides the new deck dropped. A
     changed theme or appearance still refuses. Not yet: new cites are not
     added as project sources.
   **[x] M1 — Merge `v2` into `main`** (2026-12-22, on the owner's word,
   as a fast-forward after pull request 3 passed CI). `main` is where work
   happens now; a large job gets a short branch of its own.
   Checked first: every test file, browser and PostgreSQL ones included; the
   Docker image built, booted and rendering; a click-through of the workspace,
   editing, saving, undo, presenting, export and the old deck page. The full
   suite was not repeated locally after the fixes, only the files they
   touched; CI ran it whole. Generating a new deck was not part of the
   click-through (R1's open real run covers it).
   57 commits from November carry a co-author line the working agreement
   rules out. The owner chose to leave them: removing them means rewriting
   published history.

   > **Learned.** The run found one real fault, a token reservation that could
   > undo a project save in progress (TRAPS, *One SQLite connection, two
   > transactions*). The other failures were tests left behind by the editor:
   > a toolbar that scrolls, drags that snap, a reworded message. Browser
   > suites were only run when someone thought of them; CI now runs them on
   > every pull request, on machines of their own, because beside the other
   > tests on a small runner they starve and time out. A test that starts a
   > lease before its worker has booted passes here and fails there.
   > Not in CI yet: the PostgreSQL contracts, which skip without a server.

3. **[~] F2 — The Assistant works for every account.** Done 2026-11-12 apart
   from a real-model check: `createAccountHostPolicy` resolves an `assistant`
   role per account (Auto / BYOK / local Ollama on `/v1`), on by default
   (`FORGE_AGENT_WAKE_ENABLED=0` turns it off), gateway calls metered as
   before, and the panel states progress and failures in words. Proven with
   a fake OpenAI-compatible server end to end; still to do — ask a real
   local model to rewrite a slide and apply it, when local inference is
   allowed. Original entry: Run turns in-process on
   the account's resolved provider (Auto / BYOK / local), on by default whenever
   a provider is usable, with progress shown in the panel and errors stated
   plainly. Keep proposal → approve → apply. *Done when:* a local install with
   only Ollama can ask the Assistant to rewrite a slide and apply it.
4. **[~] F3 — The Assistant can create and restructure.** Done 2026-11-12:
   each project keeps its `DeckIntent` and a chrome recipe server-side
   (`v2_project_intents`, written by import and regenerated-deck updates), and
   a project can be recompiled in another theme or appearance with human
   edits kept (`src/projects/retheme.js`, the editor's Theme picker). The
   Assistant can propose a new slide (`add_slide`): content only, compiled
   by the host into an `insert_slide` plan step, applied on approval, its
   intent kept for later theme changes. It can also rewrite an existing slide
   (`rewrite_slide` → `replace_slide`): same id and place, the person's
   additions, locks and still-matching moves carried across. The done-when
   is met in code (proven with a fake model end to end). A slide's layout
   family changes (2026-11-14): **Layout ▾** in the editor's toolbar shows
   the slide's other arrangements as thumbnails (cards, side by side,
   steps, tiers, hub, bands, funnel, pyramid, quadrants, overlap), each its
   stored intent compiled again with the person's wording, styling and
   additions carried; only layouts that fit are offered, picking one is
   one undo, and the choice rides on the scene (`layoutChoice`) so a theme
   change keeps it. The Assistant has the same as `change_layout`
   (`src/projects/slide-layouts.js`). Rewriting a slide's content or
   regenerating the deck lays it out afresh. Several slides in one
   proposal (2026-11-16): `add_slide` takes `slides`, one to six in
   order (`followedBy` until 2026-12-22), so a run arrives in one call with parallel tool calls off,
   and one approval inserts them all. Left: the real-model check. Semantic proposals
   for add slide(s), regenerate a slide, change a slide's composition and
   rewrite across the deck, compiled deterministically, preserving human edits,
   tombstones and detached slides (§12 "Canonical semantic creation and
   regeneration tools"). *Done when:* "add a slide comparing X and Y after
   slide 4" produces an approved, compiled, editable slide.
5. **[x] F4 — Editor completeness.** Finished 2026-11-12 with icon insert;
   F4b's small leftovers (rotated selection frame, lines in groups) are listed
   there. Done 2026-11-11: speaker notes panel,
   insert picture (asset upload), chart, table and rule (styled from the
   slide), present mode with notes (N); added elements now land on top of
   compiled content. Theme change done 2026-11-12 (under F3). Left: insert
   icon. Theme change had moved to F3 because
   recompiling a project in another theme needs the project to keep its
   semantic intent, which it does not today (imports discard it after
   compiling, and no runtime path calls `recompileSlide`). *Done when:* a deck
   can be finished in the editor without returning to the legacy deck page.
   - **Editor scope — the owner's rule (2026-11-12).** The editor is not
     meant to match PowerPoint or Canva feature for feature. It should carry
     a deliberately small set of editing features, chosen so people can
     still do a lot within it — and because the set is small and is where
     the attention goes, every one of them must work without glitches.
     Before adding an editing feature, ask whether it belongs in that set;
     before calling one done, use it on real imported and generated decks.
     In the set (owner, 2026-11-14): **Delete / Backspace removes the
     selected object.** It was wired, but a text box only became selected
     when the click landed on a letter's stroke, so it seemed not to work;
     fixed the same day (text boxes and lines are now selectable anywhere).
     Fixed 2026-11-14 (owner's defect): a vertical text box on an imported
     deck moved glitchily — rotated elements previewed their drag in their
     own turned frame, and their frame, handles and snapping used the
     unturned box. All four now follow the rotation.
   - **[x] F4c Make a slide of your own layout.** Done 2026-11-14: a
     slide's menu has **Save as layout** (named after its largest text; the
     theme's locked marks stay out), and **+ Slide ▾ → Your layouts** inserts
     it after the current slide as a detached, human-owned slide with fresh
     ids, removable with ×. Kept per project (`v2_project_layouts`, 40 per
     project). Left: layouts shared across a person's projects.
   - **[x] F4b The editor behaves like a slide editor** (owner, 2026-11-11:
     "the editing things feel broken"). An edit that went through is never
     reported as a failure, and a gesture does what PowerPoint, Google Slides
     and Canva users expect. Done 2026-11-11:
     - a text box stops at its text when resized, grows to hold what is
       typed or a larger size (one undo); text that cannot fit even at the
       slide's edge is a plain notice with **Shrink text to fit** (one
       factor for every paragraph, 9pt floor);
     - snapping with pink guides to the slide's and other elements' edges
       and centres while moving and resizing (Alt turns it off); Shift
       keeps a drag on one axis and a corner in proportion; pictures keep
       their proportions by default;
     - Ctrl/Cmd+C, X, V, D, A; copies are human-owned with fresh ids;
     - drag on empty canvas to select (wholly-inside rule, Shift adds);
     - a right-click menu: clipboard, delete, front/back, align (glyphs),
       distribute, shrink to fit;
     - autosave keeps retrying through a lost connection (backoff, and at
       once on `online`) and says "Offline · will save when reconnected".
     Done 2026-11-12: paste a screenshot or drop an image file onto the
     slide (the newer of our copy and the system clipboard wins); Ctrl+G /
     Ctrl+Shift+G group and ungroup; a rotate knob (15° with Shift, settles
     on right angles); lines now move instead of stretching. Done
     2026-11-14: a rotated element's frame, handles, drag and resize follow
     its rotation. Done 2026-11-16: lines join groups — moving a group
     carries its lines' far ends (a slide point) and undo carries them
     back; pasting or duplicating a group, or saving a layout that holds
     one, failed validation because copies lost their members' order, and
     now works. Equal spacing (2026-11-16): a dragged box settles centred
     between its row or column neighbours, or one existing gap on, with
     pink gap marks while it holds (`snapMove` in `scene-arrange.js`).
     Nothing left in F4b's list. Owner, 2026-11-14:
     drag-to-select felt buggy and its box was hard to see in dark mode —
     fixed the same day: a sweep can start in the stage's margin (it could
     only start on empty slide, which dense slides barely have), a click
     there clears, what the box will select is outlined while dragging,
     and the box has a white outer ring so it reads on any ground.
6. **[x] F5 — Whole-site UI/UX redesign.** Finished 2026-12-24 and approved by
   the owner (*Front end*, above). As planned: see
   [the entry](#editor-ui-redesign). *Done when:* every page reads at a glance
   with little text — the editor as a slide editor (icon toolbar with
   tooltips, no internal vocabulary), and the workspace, chat, settings and
   admin pages to the same standard, each checked by looking at it.
   A new identity was planned
   ([`docs/history/identity-review.md`](history/identity-review.md)) and is not
   needed: the owner keeps the one the redesign ended with.
   **The workspace is rebuilt** (2026-12-22): every way to start is in view
   (a topic, a document, a PowerPoint, a layout with real previews, blank);
   projects are their first slide with one menu; a deck and the presentation
   made from it are one project; sorting; phones have a way to the menu; and
   a refresh inside a chat returns to it.
7. **[x] F6 — Create from the workspace.** Done 2026-12-24: one box is the
   start of everything, and Projects has the same ways in. As planned: "New presentation" offers prompt,
   upload-as-source and blank; the prompt path runs the briefing and generation
   and lands in the editor (F1). *Done when:* a new user never needs the chat
   page to make a deck.
8. **[x] F7 — Reports and notes in the project** (§12 V2-10). Done in code
   2026-11-16 (the real-model read of what the report and script say is
   still owed, with every other content-quality check). Started
   2026-11-14: a project writes its report from its own slides, speaker
   notes and files (source-of-truth first), keeps it
   (`v2_project_documents`) and renders it to .docx on the account's donor
   (`src/projects/report.js`, `app/server/v2-documents-routes.js`). The
   editor's slide panel has **Report** (write full or brief, earlier ones
   listed with "slides changed since", download .docx — checked on the real
   donor, pages rasterised) and **Speaker notes → Write for all slides**
   (the script writer per slide from the project's research, applied to
   the notes in one undo, the person's own notes kept unless they say
   otherwise; `src/projects/script.js`). Deck from report: a report row's
   **Sections to slides…** compiles chosen sections as slides (lead
   sentences, references, tables) and inserts them after the current slide
   in one undo (`src/projects/report-slides.js`). Generate the
   `.docx` report and the speaker script from a project, list them with its
   exports, sharing its sources. *Done when:* deck, report and script coexist
   and cross-derive in one project.
9. **[x] F8 — File intelligence and PPTX import** (§12 V2-9). Done in code
   2026-11-16 (the real-model check of "use this report as truth and this
   PPTX as reference" is owed with every other content check). A PPTX's
   look: Theme → **Use a PowerPoint's look…** reads the colour scheme and
   fonts of the theme its first master uses (`src/projects/pptx-look.js`),
   contrast-checked, fonts only when installed, and lays them over the
   project's theme as one revision, kept by later theme changes and slide
   compiles, removable. History restore now brings back a
   revision's theme and look with its slides (2026-11-22; before, a
   restore kept the current theme under older slides), and a
   regenerated deck re-imported into its project is drawn in the look
   (2026-11-23). Done
   2026-11-12: PPTX → editable project ("Import PowerPoint",
   `src/projects/pptx-import.js`): text, shapes, pictures, lines, tables,
   charts, groups, grounds and notes, warnings for the rest; round-trips the
   product's own export and imports all 18 legacy decks. Known: the editor's
   text measure flags some imported boxes as overflowing that PowerPoint
   fitted (6 on one 17-slide deck) — compare against LibreOffice before
   trusting those marks on imports. Files as project material (2026-11-14):
   PDF / Word / PowerPoint / Markdown / text / CSV added from the editor's
   Files section, kept as text with a role, and read by the Assistant
   (`list_files`, `read_file`; source-of-truth outranks the rest). Data
   into charts (2026-11-14): a chart's data panel fills from a project CSV
   or cells pasted from a spreadsheet (`packages/editor/chart-table.js`),
   naming any cell it cannot read. Left: the real-model check of "use this report as truth and this
   PPTX as reference, make a 12-slide deck". Original entry: Uploaded PDF, DOCX,
   PPTX, Markdown and CSV become project sources with roles; PPTX imports to an
   editable scene with explicit fallbacks. *Done when:* "use this report as
   truth and this PPTX as reference" makes a deck.
10. **[x] F9 — Hosted lifecycle** (§12 V2-6/V2-7, re-scoped). Started
    2026-11-16: the container image now carries `packages/` in both stages —
    neither had it, so the V2 image could not build its UI and its server
    would fail on the first V2 import; `test/docker-image.test.js` walks the
    import graph and keeps the Dockerfile honest. Done the same day:
    **F9b** the hosted compose runs on Postgres by default (the `db`
    service is always on; accounts stay in SQLite on the volume, which is
    sound for one instance) and `npm run projects:to-postgres` moves an
    install's projects across in one checked transaction — tested against
    a real Postgres and on a copy of the sandbox database, with the API
    then serving those projects from Postgres; **F9c** a project needs
    nothing from its deck's directory once imported, so the retention
    sweep is safe for projects (`test/v2-project-outlives-deck.test.js`);
    **F9d** DEPLOY.md covers V2 (Postgres, backups, migration) and names
    the three setups, with `compose.yaml` now configurable as a lab server.
    **F9a** done 2026-11-16: the V2 image builds (this machine needs
    `DOCKER_BUILDKIT=0` — no buildx), boots healthy with fonts, LibreOffice,
    Poppler and Chromium, and inside it a generated deck imports into a
    21-slide project, a slide's layouts compile, a PPTX imports and
    exports, a PowerPoint look applies and a plate theme renders through
    the container's Chromium. The lab-server setup ran end to end on
    2026-11-24 and found two deployment bugs, fixed: confirmation and
    reset links pointed at localhost because neither compose passed
    `FORGE_PUBLIC_URL` into the container, and a lab server had no
    administrator. Left: generation inside it (needs a model).
    PostgreSQL store
    as the hosted default, exports/previews on disk or object storage with
    expiry and regenerate-on-demand, idempotent cleanup, the container image
    and `docs/DEPLOY.md` updated for V2. *Done when:* a fresh container plus
    Postgres runs prompt → editor → export with no local-only path.
    Added 2026-11-14: three named self-host profiles are tested and written
    up in `DEPLOY.md` — **solo laptop** (Docker, Ollama, SQLite, localhost),
    **lab server** (BYOK or a LAN model server, Postgres, SMTP) and **public
    self-host** (BYOK, Postgres, Caddy + domain, SMTP); every other
    combination is listed as untested rather than discovered by the user
    ([PRODUCTION.md §0.3](PRODUCTION.md)).
11. **[ ] F10 — One AI connection** (§12 V2-12). Since 2026-11-30 also: the
    hosted Auto route points at the TCET gateway, which is gone; remove it
    from the hosted site, or repoint it, and say so in the account panel,
    Usage and the Terms, which all describe Auto. One place to connect a provider;
    model plumbing only under Advanced. *Done when:* a non-technical user
    connects once and never sees a model name. Added 2026-11-14 (owner):
    the hosted site is **bring your own key** — tested presets for OpenAI,
    Anthropic, Gemini, OpenRouter and any OpenAI-compatible endpoint — and
    shows **"Forge model — coming soon"** beside it as a visible, inert
    choice. Payments, plans and credits are not built; the provided model
    will take a long time to settle and stays a "coming" card until the
    owner decides otherwise ([PRODUCTION.md §0.1](PRODUCTION.md)).
    - **[x] A key goes only to its own provider** (found and fixed 2026-12-23).
      Nobody is asked whose key it is. `resolveUserSecret` answers for any
      provider, and `cloudProvider` takes the first one in `models.yaml` that
      lists models, so an OpenRouter key is tried at OpenAI, then used at
      OpenCode, which refuses it. Two companies see a key that is not theirs
      and the person is told their key is wrong. The preset chosen when the
      key is saved has to decide the address, the models and nothing else.
    - **[x] All of a key's models** (owner, 2026-12-23; built the same day): `providerModels` returns
      the list in `models.yaml` when there is one and never asks the provider.
      Ask it, keep the answer for a while, and use our list only to say which
      are tested. The selector that shows them is front-end work.
    - **[x] Any provider's key works** (owner, 2026-12-23; built the same day), not only the ones in
      `config/models.yaml`. The big ones are picked by name, and a key whose
      first letters give its provider away picks it by itself; any other
      service is connected by its web address, as long as it speaks the
      OpenAI format, which nearly all do. Its models are fetched and one short
      test call is made before the key is saved, so a wrong pair is refused
      with the reason. On the hosted site a typed address must be public
      `https`, never one inside the server's own network.
      > **Learned.** Thirteen services are known by name. OpenRouter was tried
      > with the real key (458 models listed, 18 free, a deck role answered);
      > the others only against made-up services that refuse what the real ones
      > document, because there is no key for them here. Services disagree on
      > settings more than on format, so the client learns from a refusal
      > instead of keeping a table per provider (`src/ai/adapt.js`).
    - **[x] No dead Auto route** (2026-12-23). A site with no model of its own
      no longer offers one: "Forge model" is shown as coming, the account's
      key is used whatever route was saved, and Usage, Terms and Privacy say
      the same. An operator can still put a shared model behind
      `FORGE_AUTO_API_KEY`; it appears when that is set.
    - **[x] The Assistant takes over chat edits** (2026-12-23). A message in
      the chat of a finished deck opens the editor, where the Assistant
      proposes the change and the person approves it. The chat's own slide
      pictures and slide picker are gone. For this the Assistant learned to
      work on the whole presentation, and on slides named by number ("slides
      3 to 5"); before, it only ever saw the open slide.
      > **Learned.** Measured on Nemotron 3.5 Lightning with eight requests on
      > two real decks (13 and 24 slides). Letting the model fetch slides one
      > by one used up its steps and most requests failed. Sending the whole
      > deck with the request, naming every paragraph and run by its index,
      > and saying why an edit was refused took it to one round and 2 to 20
      > seconds; the last run had six of the eight end well.
      >
      > **Still weak on this model:** cutting the text of all 24 slides at
      > once (it describes the change instead of making it), and now and then
      > an edit list written as broken text twice running. Friendlier or
      > shorter rewrites are plain, and can repeat a label. One proposal holds
      > 32 text edits, so a long deck needs a second request. Judge again on a
      > stronger model when there is a key for one.
    - **[ ] Try each big provider with a real key** before the release
      (OpenAI, Anthropic, Gemini, Groq): one connection and one short deck
      each. Needs the owner's keys or credit.
    - **[x] F6b — My themes** (gap found 2026-12-22; done 2026-12-23). A
      person keeps their own themes in their account: from a PowerPoint
      (*Themes → From a PowerPoint*), from colours and fonts picked by hand
      with two real slides drawn beside the form, or from a look one project
      already took (*Save as my theme* in the editor). Each sits over one of
      the 34, which gives it layout and tone.
      - It is listed first wherever a theme is chosen: the briefing, a saved
        format, the default theme, the editor's Theme picker, `/theme`. The
        command line takes `--look <file.pptx>`.
      - Text too close to its background is refused; a faint main colour is
        warned about. Fonts come from the installed list.
      - A deck and a project keep the copy they were drawn with. The editor
        offers *Take your theme's changes* after an edit. A deleted theme
        leaves the default, the last briefing and the saved formats.
      - Saved slide layouts are the account's, not one project's, with their
        own copies of the pictures they show. Older ones moved to their owner.
      > **Learned.** The person's colours over a theme that paints its own
      > backdrop gave their text a picture it was never checked against. Own
      > colours now switch off the backdrop, decoration, card fill and chart
      > colours of the theme underneath (`withLook`). And on a white
      > PowerPoint, white cards vanished; they are now a shade darker.
      >
      > **Left for the front end:** no flat theme draws its title slide in a
      > strong colour, so a college template's dark title slide comes out as a
      > plain one, and the form does not offer that colour. A template's
      > logos and layouts are not taken, only its colours and fonts. A slide
      > added from a saved layout keeps the colours it was saved in.
12. **[x] F11 — Remove legacy surfaces** (§12 V2-13, 2026-12-23). Briefing wizard leftovers,
    the old form editor and deck page, duplicate routes and pipeline code, once
    F1–F10 cover them; old decks still open through the import path.
    Gone: the old deck page's routes (render, versions, clone, bundle, export,
    insert, convert, deck pictures, specimens, templates, styles, the HTTP
    sweep, the old key routes), the old chat turn with `forge chat`, the
    briefing walk's leftovers, `npm run gallery`, `packages/model/legacy.ts`
    and unused exports. Still here on purpose: the legacy `deck.yaml` pipeline,
    which generates every deck, and `runTurn`, which its coherence pass and
    critic use.
    > **Learned.** Two checks still measured the old renderer and were wrong
    > about every deck: the deck score called a clean 16-slide deck 0% fitting
    > (47/100, now 79), and the picture check refused pictures that fit.
    > Scores from before 2026-12-23 cannot be compared with later ones.
    > Reading what nothing calls also showed two faults: deleting an account
    > left its saved formats, teammates' names included, on disk, and a saved
    > format forgot its number of parts. Both are fixed.

    **Every deck of the real install was then audited** (18 decks and one
    project, owner's request, same day). Caused by the app and fixed:
    finished decks refused for good over a checkpoint left behind, or offered
    "write the rest" after a person removed a slide (`src/projects/finished.js`;
    16 of 18 now open, the other two did stop after two slides); framework
    slides in type below the floor in five decks, now a column of parts on each
    side of the concept; a dot beside "1." and "✓" in lists; and the deck
    score taking the app's own source lines for cut sentences. *Left:*
    - words cut short in decks written before the caps were raised
      ("Indirect Sty", "Cannot Re") are in their text and need rewriting there;
    - a diagram of eight nodes, and a seven-part agenda in a wide typeface,
      still move their descriptions to the notes, which the slide does not say;
    - a chart whose series are longer than its categories is drawn without
      naming the rest (`solid-state-batteries-for-electric-vehicles`, slide 10);
    - a saved project keeps the drawing it was saved with, so none of these
      layout fixes reach it until it is made again.
13. **[~] F12 — Plugins: other AI apps** (§12 V2-11, widened 2026-11-14 by
    the owner). `/mcp` is one address for every app that speaks the Model
    Context Protocol; the app's own model writes, so nobody pays for ours.
    - **[x] the server** (2026-12-26): eleven tools over the same compiler,
      stores and exports, in the protocol of 2026-07-28 and the three before
      it. ARCHITECTURE, *Other apps*;
    - **[x] apps on a computer**: Claude Code, Claude Desktop, Cursor, VS Code
      and Gemini, with a key made under Settings, Connected apps;
    - **[~] apps in a browser**: claude.ai and ChatGPT take a sign-in and no
      key. The sign-in is built (2026-12-26; ARCHITECTURE, *Other apps*). Left:
      try each on the hosted site, since both only reach a public address, then
      their directories' listing and review;
    - **[ ] files from the other app** as pictures or sources for a deck.

    > **Learned.** Another model is a new kind of tester. It called a cover's
    > lines `title` and `subtitle`, which were dropped without a word, and wrote
    > a closing with only a heading, which was then drawn twice. Let a tool look
    > at what it made (`look_at_slide`), and look yourself.

14. **[ ] R1 — The whole product, end to end, on a fast real model**
    (owner, 2026-11-29). The GPU on this machine will be free soon. When
    the owner says it is, serve a fast model locally and run the complete
    product as a person would.
    - **What to run, through the UI** and then once through the CLI:
      1. topic → briefing → research → outline → approve → generate;
      2. the deck lands in the editor;
      3. the Assistant adds a run of slides, rewrites one,
         and changes one's layout, each approved;
      4. a theme change keeps the edits;
      5. write the report and the speaker script;
      6. export the `.pptx`, the report `.docx` and the script `.docx`,
         and open each.
    - **What it settles:** the real-model checks owed by F2, F3 and F7. The
      Assistant's tool calls, the add-slide runs, the report and the script
      have only met a fake model so far.
    - **What it records:** for every step, the time taken, any failure and
      its recovery, retries, and tokens per role (`meterSummary()`).
    - **What it also settles, since 2026-11-30:** content quality. With the
      gateway gone there is no hosted model, so the local model is the
      model the product is judged on. Every result names the model it came
      from.
    - **Done when:** every step above completes on the real model without a
      workaround, and each failure found is fixed or has its own entry.
    - **Started 2026-11-30, then paused** (the owner unplugged the laptop;
      timings on battery are not representative). The model is
      `qwen3.6:35b-a3b`, the hosted gateway's own family, so the failures
      found are ones hosted users would meet. Same prompt, on the charger:

      | Model | Load | Speed |
      |---|---|---|
      | `qwen3.6:35b-a3b` | 17.5 s | 59 tokens/s |
      | Nemotron 3.5 Lightning 30B-A3B | 12.3 s | 149 tokens/s |
      | `gpt-oss` | 8.9 s | 126 tokens/s |

      The first step (research and outline of an 8-slide deck) was
      researching when stopped. Rerun it from scratch, on the charger.
    - **Run 2, 2026-11-30, on Nemotron 3.5 Lightning** (chosen once the
      gateway was gone; the owner unplugged partway again).
      - **Timings, on the charger:**
        - research took under a minute;
        - the 8-content-slide outline was done 4½ minutes in;
        - generation wrote 11 slides in about 14 minutes (13:43 → 13:58);
        - the field-length and coherence passes then ran another 14 minutes
          and had not finished when stopped. Those passes are where the
          time goes; look at why.
      - **Fixed during the run:**
        - local Auto called the gone gateway (`fd62eccb`);
        - local Auto defaulted to the alphabetically first Ollama model
          (`13549434`);
        - a deck title was cut mid-phrase under a 52-character cap (prompt
          rule and `tidyTitle()` in `3c88b842`, cap raised to the deck's 90
          in `0dbec992`);
        - slide previews on the landing, gallery and Layout picker did not
          wrap text (`6a4540ef`).
      - **Found, open:**
        - research keeps irrelevant search results (sportskeeda.com,
          photoshop.com and text.com among the sources for a battery
          deck);
        - the outline made a whole section about one carmaker (GAC)
          because news about it dominated the results. Research needs a
          relevance filter, and the planner a rule against a section built
          on one vendor;
        - this machine's `utility` role names `qwen3:4b-instruct`, which
          is not installed (`qwen3:4b-instruct-bg` is). The sandbox copy
          was changed, the committed config was not;
        - failed `new` runs leave their deck folders; probably intended
          for `--resume`, which needs confirming.
      - **Finished 2026-11-30 after a restart.** `generate --resume` ran
        the remaining checks in 90 seconds (the coherence review found
        nothing to fix this time), rendered, and opened an editor project
        with no fit warnings.
      - **The deck, read slide by slide** (`out/r1/deck-sheet.png`, not
        committed): the text is the model's own and largely sound, with a
        clear roadmap, a correct mechanism slide and a sourced chart.
        - **Fixed** (`1f99e572`): slide-type names drawn as labels
          ("warning", "takeaway"); words cut into the icon field drawn as
          "Ene" and "Saf".
        - **Root cause recorded, not fixed:** text cut at a cap mid-word
          ("…raising energy d", "400 Wh/kg" → "400 Wh", "With over 400
          Wh ⁄"); see "Raise the caps" in F5.
        - **Open:**
          - slides 4, 9, 10 and 11 leave most of the slide empty, with the
            content sitting low;
          - the closing slide draws the section name in a box;
          - the references slide lists one source of many;
          - one carmaker dominates the deck.
      - **Next on the charger:**
        - project `p-f0033fa39bcf63dfae257289` in the sandbox (owner
          `sandbox@example.test`): the Assistant adds a run of slides,
          rewrites one and changes a layout, each approved;
        - a theme change;
        - the report and the script;
        - the three exports, each opened.
    - **Run 3, 2026-12-22, on `nvidia/nemotron-3.5-lightning:free` through
      OpenRouter.** A 22-slide deck on earthquake-safe bridges, in the app.

      | Step | Result |
      |---|---|
      | Assistant adds two slides | proposed, approved and applied |
      | Assistant rewrites a slide | applied; usable on the first ask 6 times in 8 after the fixes (0 in 8 before), a second ask covers the rest |
      | Assistant changes a layout | proposed in 2.5 s; 5 of 5 usable |
      | Theme change | half a second, edits kept |
      | Report, full | 143 s, **10 of 10 sections** on the fixed code (3 of 10 before) |
      | Speaker script | 24 of 24 slides in 105 s, no sign-offs |
      | `.pptx` | opened and looked at; its chart axis was wrong, fixed |
      | Report `.docx` | opened and looked at; sound |
      | Script `.docx` | built; opened and looked at; sound |

      - **Fixed:** the Assistant stuck on "Sent" with no usable model, and
        every rewrite refused; rejected rewrites returning on a theme
        change; card text hidden under its card after a layout change;
        report sections lost to a wrapped paragraph; exported charts not
        starting at zero; script sign-offs read aloud.
      - **[x] The speaker script as `.docx`** (`packages/renderer-docx/script.ts`),
        beside the script in the editor.
      - **Left:** the report was not run again after its last six faults were
        fixed (below); tests cover them, a real report has not been read since.
        A free host once held a request for minutes; since 2026-12-22 one
        that sends nothing for 60 s is dropped and asked again.
      - **The daily limit was small for one deck.** Measured on real runs: a
        report used 60,778 and 114,640 tokens, a 24-slide script 42,367; a
        22-slide deck with research is estimated at 134,600. A deck and its
        report did not fit in the old 180,000 default for a person's own key. The
        reservations are about right (66,100 for a full project report); an
        earlier note here called them far too high and was wrong.
        **Decided and done** (owner, 2026-12-22): the default is 500,000,
        which covers a deck, its report and its script in one day.
      - **Content, item 2, done 2026-12-22:**
        - figures in slide sentences and in report sections are held to the
          research; one second asking, then the sentence, list point or table
          that keeps one is dropped;
        - **citations are no longer written by the model.** Most in the decks
          on disk pointed at pages nobody had opened. A slide cites the pages
          that carry its facts, and the report's References come from those;
        - a report repeats no table, thanks only people it was given by name,
          and keeps headings, captions and rows together on the page;
        - an outline answers each part of the brief, comes near the length
          asked for, and has charts in at most a quarter of its slides.
      - **Run 4, 2026-12-23, same model: 3 people, 10 slides, three ways to
        store solar and wind energy, and its report.** It came back with 7
        slides, no batteries, and a report about one battery maker whose page
        was read first. Fixed:
        - "3 people, 10 slides" is read however it is said; "batteries, pumped
          hydro and hydrogen" is three things; a chosen length is reached;
        - a company the brief does not name is never what a report is about:
          the companies read from are known by their sites
          (`src/ai/publishers.js`), a plan or section about one is asked for
          again, and what still sells is cut;
        - a report's figures are held to the same strict check as a slide's;
        - it no longer says "the research notes indicate that".
        Written again, the report covers all three evenly (34 mentions of
        pumped, 30 of hydrogen, 56 of batteries; 29 of the seller before).
        The deck, planned again, has ten topic slides split 4, 3 and 3 over
        the three ways. Reading it found two more faults, both fixed: the
        review of repeated slides copied one slide over another, so a rewrite
        that says another slide again is refused (`sameSlide`); and the
        closing sent its audience to a battery seller (`withoutInvitations`).
        Written once more, both are gone. *Still weak in it:* only the
        battery slides cite a page, no slide shows data although the notes
        hold 344 figures (both planned charts were refused for figures the
        notes lack, and became bullets), and five list titles end in "…"
        because the model could not say them in 24 characters.
      - **Content, still open:**
        - decks imported before this keep the invented sources they came with
          (the bridges project does); generate or import again to replace them.
        - an outline that has to be filled up to its length gets slides with
          general purposes ("give a real example for this part"); they are
          written from the notes, but a specific outline is better;
        - **Done 2026-12-23**, from the 11-person deck written whole on
          Nemotron 3.5 Lightning (one slide each, 14 slides): a figure too long
          for its box is written shorter or gives its unit to the label, never
          cut ("₹90,0…"); a text cut to its cap is rewritten from what
          it said before; the first slide carries the talk's title; a line said
          twice is said once; a figure is vouched for only by one of its own
          kind and for its own sentence (8.5% and a state's 8,500 MW had vouched
          for 8.5 GW of batteries), and is checked once more after the last
          pass; the note about an unverified figure is kept once, in words;
        - a slide can still name things its notes never do (a slide on
          microkernels in a deck about this project, from a filler purpose
          that has since been reworded). Counting a slide's words that the
          notes lack does not tell it from honest rewording: 0.23 for that
          slide, up to 0.64 for sound ones;
        - sources for an Indian topic are often world-wide ones: a page has to
          share two of the subject's words, and "renewable energy" is two.
      - **[x] Any team, any length** (asked by the owner, 2026-12-22: 11
        people with a slide each, 3 people with 10 slides, one person with
        10, a deck from a project report). It was not so: ten slides for three
        people could come out 9, 1 and 1; two people of four could get none;
        a solo ten became nineteen. Code now counts the split
        (ARCHITECTURE, *The split is counted by code*), the brief's own words
        are enough ("we are 11 people, one slide each"), and an uploaded
        document is split by its own headings.
        - **Decided** (owner, 2026-12-22): the number chosen counts topic
          slides. The title, section and ending slides come on top; whoever
          does not want one deletes it. This is how it works today.
        - **For the front end:** a people count beside the names; the chat
          asks for each name today.
      - **For the front end:** the slide is not fitted again when the side
        panel opens, so its right edge is cut off; the thumbnail strip does
        not follow the current slide; a hub's centre text touches its oval.
      - **[x] README, once the new look is in** (2026-12-24): one film and new
        pictures in `docs/media/`. The September clips and the landing page's
        old raster pictures are gone, with the tool that made them.
    - **Then, on Nemotron 3.5 Lightning, locally:** the same run. If it handles the
      structured outputs and tool calls, it could become the recommended
      model for people who download Forge, at 2.5 times the speed.

Operator items that no code removes — a provider key, SMTP, a domain and a
host — stay in [`BLOCKED.md`](BLOCKED.md) §1.

<a id="editor-ui-redesign"></a>

### [x] Editor UI redesign — look like a slide editor, not a form

Widened 2026-11-11 by the owner to the **whole site**: "there is just too
much text everywhere in the entire site, small text everywhere,
unnecessary"; the inspector and the layers panel could not be understood;
"see how other people's websites do it" and make it all better, good
looking and intuitive, done "in a checking way". So the pass starts by
studying how Canva, Google Slides, PowerPoint for the web, Pitch and Gamma
lay out the same surfaces (toolbar, inspector, layers, slide rail, project
list, settings), writes down what to copy for each, and checks every page
by screenshot before and after — at desktop and narrow widths, light and
dark. Text that explains the UI is cut, not shrunk: if a control needs a
sentence, the control is wrong. Waits for the core items (see the finish
line's decisions).

**How the pass starts (owner, 2026-11-14).** Before designing anything,
study the tools people already find natural — Canva, Excalidraw,
PowerPoint (desktop and web), Gamma, Google Slides, Pitch, Figma and similar
— properly, not at a glance: how each lays out the canvas, toolbar,
insert menus, inspector, layers, slide rail, menus and keyboard use, and
what makes them feel accessible and natural. Write down what to take from
each. Then make Presentation Forge as good, as accessible and as natural
to use, adopting the features closely related to what it already does —
not all of their features (the editor-scope rule under F4b still holds).
Done in tandem with the Claude Design skill, as already agreed for the
landing page and the site's look.

Found 2026-11-14 by the owner: **the add-slide menu could not be found.**
It is the small "+ Slide ▾" at the top of the slide rail, under the
Slides/Layers tabs, and only in edit mode. Adding a slide is the most common
thing after typing; it needs the prominence Google Slides and PowerPoint
give it (a clear New slide control, and a "+" after the last thumbnail).

**The study** is written up in [`docs/history/editor-study.md`](history/editor-study.md):
Canva and Google Slides done 2026-11-25 (contextual toolbar, ranges,
keyboard reach and command search, hideable notes, drag onto a thumbnail,
layers as a list); PowerPoint and Excalidraw 2026-11-26 (New Slide and
Layout always in view, a mini toolbar at the selection, the Selection
pane, one key per tool, ? for shortcuts); Gamma, Pitch and Figma next.

**A brand identity of our own** (owner, 2026-11-28): the design pass is
free to change the entire look and feel — not restyle what is there, but
give Presentation Forge a distinct, unique identity that is recognisably
ours: name and mark, colour, type, the shape language of controls and
cards, motion, and the voice of the few words left on screen. It is set
once, with the Claude Design skill, before any page is rebuilt, and the
landing page, workspace and editor all carry it — light and dark designed
together, not one inverted from the other. The current mark, palette and
landing effects (the dots, the slow fade) are inputs to judge, not
constraints.

**The direction is Ember** (owner, 2026-11-28; chosen over "Ink and paper"
and "Blueprint"). Molten orange on charcoal, with light and dark designed
as a pair: charcoal `#14110E` / paper `#F5EFE6`. Ember `#FF5B1F` is the fill
in both modes, with charcoal on it (6.1:1). Text-grade ember is `#FF6A2E` on
dark and `#AD3404` on light, which clears 4.5:1 on every light ground; the
bright orange is 2.7:1 on paper.
Type is Anton for display, Instrument Serif italic for one accent phrase,
and Geist for body and every control: three families, one scale. The
forge metaphor is carried by **process, not pictures**:
- **Orange means heat, and heat means work.** Orange is reserved for the
  one primary action and for "Forge is working": a generating slide glows
  and cools to its theme colours when done. Not for decoration. A
  left-to-right cooling gradient is the only gradient in the brand.
- **The mark is a folded page that forms an F** (it reads as a P too, for
  Presentation). Its lower stroke is molten, gold at the tip cooling to
  deep red and then ink; the corner is turned back like a page.
  - Since 2026-11-29 the whole F is molten (the owner's pick of three
    tileless versions). It has no tile and reads on light and dark grounds
    alike. Only the phone home-screen icon puts it on #191919, because
    that icon must be opaque.
  - The owner chose it on 2026-11-29 from an image-generated reference,
    over earlier hot-edge slide and slide-deck marks.
  - It is traced into `app/web/public/logo.svg` with real gradients, so it
    stays sharp at every size.
  - It sits beside FORGE in Anton (`components/Brand.jsx`).
  - Heat belongs to the mark and to work in progress. Decoration still
    gets no flames, anvils or hammers.
- **Trademark check before public launch.** A generated mark can echo an
  existing one. Before the hosted product is public, run a reverse image
  search and a trademark search for a folded-page F or P.
- **The words use it once.** "Forge a deck" is the verb, with no puns
  elsewhere.
- **The landing tells the process by scroll** (after landonorris.com's
  motion, not its look):
  - smooth weighted scrolling (Lenis);
  - pinned, scrubbed scenes (GSAP ScrollTrigger);
  - giant type lines sliding sideways;
  - clip-path reveals;
  - a self-drawing line.

  The seven scenes are:
  1. a typed topic splits into outline cards;
  2. the outline pins and a check mark draws (the human gate);
  3. the cards cast into slides that fan into a deck;
  4. one slide re-themes through the eight covering themes as you scroll;
  5. the view zooms into the editor;
  6. the deck splits into `.pptx`, `.docx` and script;
  7. a closing line.

  The slides on the page are real compiler scenes as SVG, never screenshots,
  and reduced motion gets the same story as still frames.

Landed 2026-11-28:
- **The mark.** `app/web/public/logo.svg` and the favicons; two wordmarks
  with FORGE outlined from Anton, so no installed font is needed; `og.png`.
- **The shell tokens** (`app/web/src/styles.css`): warm grounds and ink, and
  ember tokens (`ember`, `on-ember`, `ember-ink`, `ember-glow`). The accent
  stays ink, because it is used in ~200 places (buttons, rings, selection)
  and orange there would mean nothing.
- **The fonts:** Geist for the interface, plus Anton and Instrument Serif.
  Every text token clears 4.5:1 on every ground in both modes.

Later the same day (owner: the app "looked brown" next to the sample):
- **Grounds.** The light ground is one paper colour (`#F7F3EC`) with white
  cards. Five stacked beige tones had turned muddy.
- **The dot field is gone** from every page.
- **Ember buttons.** `Button variant="primary"` and the landing CTA are
  ember. A new `ink` variant keeps repeated actions dark, so the one ember
  button on a screen stands out.

What still separates the app from the sample is type and shape: small
grey text and the old cards and toolbars. That is the page-by-page
rebuild, starting with the landing, then the editor.

> **Learned.** Warm grounds alone are not the brand. An ember-on-charcoal
> shell was tried on 2026-08-14 and replaced a week later. Applying only
> the neutrals of a direction, without its colour and type, reproduces
> that failure. Change the palette, the one colour and the type together,
> and check the result against the specimen, not only against contrast
> numbers.

> **Learned.** The old shell was cool slate against warm decks, and the hue
> difference was what showed a slide's edge. On a warm stage a
> paper-coloured slide vanished, so the editor now draws a one-pixel edge
> on the unscaled frame. Any later stage colour must be checked with a
> paper-coloured slide on it.

**The landing, rebuilt** (2026-11-29; owner: the old scenes were fine but
not awe-inspiring). Done:
- the hero;
- scenes 1–4: topic to outline, the approval, cards casting into slides,
  one slide through ten themes;
- a closing line.

All of it runs on Lenis and GSAP ScrollTrigger, and the slides are real
compiled scenes from `npm run landing:scenes`. Checked in the sandbox in
light and dark, at 1440 and 375 wide, with reduced motion, and on leaving
the page.

Landed later on 2026-11-29:
- **The editor scene:** the headline is selected and restyled, as a real
  edit to a copy of the compiled scene.
- **The export scene:** the `.pptx` deck, the `.docx` report and the
  `.docx` speaker script fly out of the deck.
- **Pointer tilt** on the hero fan.
- **The narrow-window fix:** the hero is full height only in landscape,
  and the fan is laid out in its own box.
- **The footer rebuilt as the forge floor:** charcoal, with a page-wide
  FORGE glowing at the bottom. Its hard-coded "All systems operational"
  was removed: it checked nothing.

Left on the landing: a look on a real phone. Touch flings under pins have
only been checked in emulation.

Also landed on 2026-11-29:
- **The closing holds.** It stays pinned for a moment so the button can be
  reached before the footer.
- **The mark's rim** is a sharp line that fades to the right.
- **The public pages are in the brand.** Privacy, Terms, Contact, Docs,
  Usage and the theme tour share an Anton title that fits a phone; the
  Privacy title had run past the edge. The theme tour dropped its YAML
  explanation and its internal ids.

**Dark mode is neutral** (owner, 2026-11-29): the dark ground is `#191919`
with neutral greys above it, instead of the warm charcoal `#14110E`. The
brown read muddy beside the slides and dulled the ember. Light mode stays
on warm paper.

**The help and legal pages, rewritten** (2026-11-29):
- **Docs is a Guide** for people making decks. The developer README is
  linked on GitHub instead.
- **Usage shows meters.** It had read fields the server never sends, so a
  signed-in person saw raw JSON.
- **Privacy is accurate to the code.** The admin pages show deck titles
  and owners, not only counts.
- **Contact** lost an address that could not receive mail.
- **The footer** is grouped as Product, Help, Legal and Open source.

**Deleting an account removes its work** (fixed 2026-11-29; it used to leave
the work behind). `deleteUserAccount` now removes, before the account
itself:
- the account's V2 projects, through the selected store, so their files,
  sources, intents, documents and Assistant history cascade with them;
- its legacy deck folders.

Ownership is matched exactly. Covered by `test/account-delete-work.test.js`.

**Also landed on 2026-11-29:**
- **Sign-in and sign-up redesigned:** the brand half with real slides; no
  Google button where Google is not set up; plain labels.
- **Autofill:** browser autofill no longer paints fields yellow.
- **The account panel:** plain words, readable sizes, and the AI model as
  two cards.
- **Disabled main button:** flat grey instead of muddy ember.
- **The theme page is a live gallery:** every theme drawn on the same
  four slides, Light and Dark filters, and a theme view with its slides,
  colours and type.

**Theme pictures from one neutral specimen** — done 2026-12-04
(`9be52d41`, and the sign-in panel). `decks/_public/specimen/deck.yaml`
feeds the theme page, every `app/gallery/<theme>.png` thumbnail (so the
app's theme pickers too) and the sign-in panel, all written by
`npm run landing:scenes` from V2 scenes. The ten painted themes render
from it as well. The legacy `npm run gallery` no longer writes the
thumbnails the app shows: running it would have put the old deck back, so F11
removed it. The original request, kept below:
(owner, 2026-11-29). The
theme page currently shows two different sample decks:
- the landing's topic deck ("Green hydrogen"), compiled live;
- for the ten painted themes, the older gallery pictures from another
  deck ("The shape of an argument").

A theme picture should show the design, not a topic. Wanted:
- **One neutral specimen deck,** committed beside the landing deck, used
  for every theme picture. Its slides carry neutral wording ("Title of
  the presentation", "A short subtitle", "Three key figures", "Two
  options compared") on the same slide types as now, so every theme is
  judged on the same words.
- **Every place that shows a theme draws from it:** the theme page's
  cards and theme view, the app's theme gallery and pickers
  (`ThemeMiniCard`, `ThemePicker`), and the sign-in panel.
- **The painted themes rendered from the same specimen:** compile it, then
  rasterise each slide to a small image once, so all 34 themes look
  consistent and nothing ships megabytes of embedded backgrounds.
- **The landing keeps its topic deck,** because there the topic is the
  story.

Found 2026-11-30: every theme thumbnail in the app (`app/gallery/<theme>.png`,
read by the theme picker, the mini cards and the gallery's fallback) comes
from `tools/gallery.mjs`, which renders "The shape of an argument" through
the legacy renderer. Writing those PNGs from the neutral specimen's V2
scenes (title and figures slide side by side, 960×270) switches every place
that shows a theme at once.

**Raise the caps that are plainly too small** (owner, 2026-11-30). The deck
schema (`schema/deck.schema.json`) caps 202 text fields; 99 are at 40
characters or less, among them a layer's body at 23, a stage title at 14
and a feature title at 15. They date from the legacy renderer's fixed
boxes; decks now live in the V2 editor, whose compiler wraps and shrinks
to fit.

Method, as used for the deck title:
1. Compile a slide with the field at increasing lengths in the eight
   covering themes.
2. Render it with `sceneToSvg(scene, { wrapText: true })` and look. The
   fit diagnostics alone said a 120-character title fitted while it ran
   off the slide unwrapped.
3. Set the cap where it still reads at the readable floor, or drop it
   where the layout simply wraps.
4. Raise the matching caps in the outline and planner schemas, and in the
   V2 intent schema where it is tighter.

Done: the deck title, 52 → 90 in the planners (`0dbec992`).

**Found 2026-11-30: the small caps are the legacy renderer's measurements,
not guesses.** `tools/capfit.mjs` shows the legacy layouts seat exactly
today's caps (feature title 30, body 53, standfirst 153). The V2 compiler,
measured in the eight covering themes and looked at, holds much more:

| Field | Cap now | V2 holds |
|---|---|---|
| feature-card title | 30 | 50 (two lines) |
| feature-card body | 53 | 100 |
| standfirst | 150 | 220 |
| headline | 80 | 80; at 110 it wraps to three lines and runs into the context line |

But generation still checks fit against the legacy renderer (the
field-length pass through `themeMatrix`, and `trimDeckToFit`). Raising the
caps alone would have the model write longer text that the legacy checks
then flag, rewrite or trim back, which is slower for nothing or loses text.
So, in order:
1. **Move generation's fit checks to the V2 compiler,** where decks live:
   fit diagnostics from `compileDeckDetailed`, read the way the editor
   reads them. **[x]** The writing passes moved on 2026-12-05 and 2026-12-22,
   the deck score and the picture check with F11 (2026-12-23).
2. **Then raise each cap to its V2 measurement,** in the deck schema and in
   the outline and planner schemas, re-measuring each field type by type.
3. **Give the model's grammar headroom over each cap.** It writes into the
   schema's `maxLength` as a grammar and is stopped mid-word at the cap
   (TRAPS → constrained decoding). The validator keeps the true cap, the
   field-length pass shortens properly, and a last resort trims at a word
   boundary of complete text.

**Compiler bug found while measuring — fixed 2026-12-04.** A 110-character
headline wrapped to a third line and overlapped the context line beneath
it, while `fitDiagnostics` reported nothing. The fitter was right to plan
two lines. Three measuring mismatches made the renderers draw three:
- **Tracking:** the SVG broke lines without the run's letter tracking,
  though it draws with it (`5b06cfe6`).
- **Width:** the SVG wrapped 8px narrower than the box, while the fitter
  and PowerPoint use the full width (pptxgenjs's `margin: 0.05` is points)
  (`5b06cfe6`).
- **Bold:** the fitter measured a run set bold at its token weight, while
  every renderer draws it bold (`e607ca31`).

Checked by looking, in three covering themes. With these fixed, the
headline cap could rise once a taller header band exists; it stays at 80
until then.

**Two tests already failing before 2026-12-04** (found while running the
fitter suites; both fail identically without that day's changes):
- `test/v2-core-boundary.test.js`: `packages/renderer-pptx/source-notes.ts`
  imports `jszip`, which the package boundary forbids there. Since
  `64dbc2be`.
- `test/v2-qa-3e2.test.js`: "a floor hit surfaces as L1
  text-fit-floor-hit" now gets no finding. The deck it builds probably no
  longer overflows since dense content folds into the notes (F1g). Update
  the test or its deck.

**[x] Generation measures fit with the V2 compiler, then the caps rise**
(2026-12-05 to 2026-12-22; about one step a day, one or two commits each). The
order above, split into steps that each land complete:
1. [x] **V2 fit audit** (2026-12-05). `src/v2-fit.js` `auditDeckFit(deck)`
   converts a generated deck as an import does and compiles it in the eight
   covering themes with footer chrome. It reports, by deck slide index, the
   compiler's fit diagnostics, the text a layout moved to the notes, and
   fields over the intent's caps (`kind: "intent-cap"`, which refuse the
   import, so nothing compiles). `npm run v2fit -- --deck <path>`;
   `test/v2-fit-audit.test.js`.
   > **Learned.** Of 18 generated decks in `decks/`, 14 do not fit in V2
   > somewhere, though all were built to the legacy caps. Not too much text
   > but V2 layouts that give up: a diagram or dependency slide moves
   > *every* node body to the notes in all eight themes as soon as one
   > cannot seat, even 40-character bodies; agendas fold five 70-character
   > bodies; roadmap and bibliography bodies hit the floor in five themes.
   > Step 5 measures these layouts before any cap rises: some caps are too
   > small, and some layouts too stingy. A floor hit can also sit in empty
   > space: a feature body at 14pt overflowed its own box into the empty
   > card below it, so the box, not the card, is what is measured.
2. [x] **Findings name the deck's own fields** (2026-12-06). Every finding
   and folded line carries `fields: [{ path, length }]`, e.g.
   `slides[3].items[1].body`. The converter merges and prefixes fields, so
   a block is traced by the source fields whose text it holds (exact
   matches first, equal text claimed in order) and a finding keeps those
   its element draws; a table finding names its one cell, an intent-cap
   finding the field its pointer names. Every finding in the 18 decks is
   traced.
   > **Learned.** Matching text, not annotating the ~70 converter rules,
   > is enough when two guards hold: a field another block holds exactly is
   > never lent to a block that merely mentions it (a "CUDA" pill inside a
   > neighbour's body), and a field drawn only inside a longer one is not
   > counted. Ids and link ends are not text.
3. [x] **The field-length pass reads the V2 audit** (2026-12-22,
   `3a95c9ae`) in place of the 34-theme `themeMatrix`, in the deck's own
   theme and the covering set. `fitTargets` gives each named field a target
   length from the compiler's message; the longest fields of an element pay
   and short neighbours are left alone. Table cells, which no cap covers,
   are rewritten too.
4. [x] **`trimDeckToFit` reads it too** (2026-12-22, `63207812`). It cuts
   only named fields, to whole sentences without an ellipsis; leaves
   citations whole; and drops an item only when the deck's own theme
   overflows, from the list that overflows, never from one linked by id.
   Every cut is recorded with its text. Over the 18 decks: 4 items dropped,
   0.1-0.6 s a deck.
   > **Learned.** The legacy trim dropped the last item of the longest list
   > whatever overflowed, so a long headline cost a bullet. Most of what the
   > trim now leaves is short text in layouts that are too stingy (matrix
   > axis labels, roadmap items of 30 characters, diagram labels): step 5's
   > work, not the writer's. Text a layout moves to the notes is not
   > rewritten, for the same reason.
5. [x] **Every slide type measured in V2** (2026-12-22). `npm run v2capfit`
   (`src/v2-capfit.js`) grows each field of all 75 types in the covering
   themes, fifty trial slides to a deck, in about 25 s. First run: 74
   fields could not hold their own cap. The causes were few and shared, so
   the layouts were fixed first (74 → 4):
   - **the type size:** body text was always the theme's own 11.5-14pt, with
     no larger setting for a slide with room and none smaller for a crowded
     one, which dropped its details into the notes. A slide now takes the
     largest of 18, 16.5, 15 and 14pt, the theme's own, or one compact step,
     at which everything fits (`compilePlannedSlide`);
   - **the width of text:** `measure()` used one average per family, up to
     16% out either way. It now uses each font's own glyph widths
     (`tools/font-advances.mjs` → `advances.generated.ts`);
   - **the title:** a fixed two-line box, and a 15pt subhead on dense
     slides. It is now one to three lines, always a heading;
   - captions and axis labels held to one line; diagram nodes held to
     2.4 x 1.2in.
6. [x] **Caps raised** (`9a4892ff`): 153 of them, half as much again where a
   type holds every field at that length together, up to double for the
   plainly small ones. Headlines 120, standfirsts 220. 57 of 75 types hold
   every field at its new cap at once.
7. [x] **Headroom without a grammar.** The schema's `aim` is the length a
   model is told to write to, `maxLength` where text is cut, so a local
   grammar stops well past the target. A cloud model has no grammar at all:
   four of 17 slides of the baseline deck were thrown away for running a
   few characters over. A slide is now trimmed at a sentence, else at a word
   (`cutToCaps`), and a refused reply is retried with the reason.
8. [x] **A taller header band**: done with step 5.
9. [x] **Before/after on a real model** (2026-12-22). The R1 topic, one
   outline, Nemotron 3.5 Lightning on OpenRouter with thinking off:

   | | before | after |
   |---|---|---|
   | slides lost to a placeholder | 4 of 17 | 0 |
   | opens in the editor | no | yes |
   | slides that do not fit | 0 | 0 |
   | slide text, characters | 4,621 | 6,930 |
   | text ending in an ellipsis | 2 | 4 |
   | time | 6½ min | 5¾ min |

   The four ellipses are on two slides whose field-length rewrite failed
   twice (see the content faults below).

   Four more faults came out of the run and are fixed: a slide of a type
   with no valid placeholder vanished; a deck whose outline numbered more
   sections than it named could not open in the editor; a deck shorter than
   its outline was taken for an unfinished run; presenter notes were printed
   on slides as "Audience note".
10. [x] Docs and TRAPS (2026-12-22).

Reading the finished file against its outline then found two older faults,
both fixed: the finishing pass read a deck saved *before* the end-of-deck
repairs, so recovered slides, presenters and section names were worked out
and thrown away; and the coherence review could delete slides from an
approved outline. It now rewords only what it flagged (`keepOutline`).

> **Learned.** The caps were a symptom. Raising them alone would have moved
> the overflow; what let them rise was measuring text exactly and giving a
> slide more than one type size. Measure every type before choosing which
> to fix: 74 failing fields had four causes.

**Left from this task, small** (`npm run v2capfit` lists them):
`grid-items` values, `framework` concept bodies, `funnel` values,
`dependencies` titles, `branching-flow` decisions; a diagram of nine nodes
still moves its details to the notes in five themes; `hierarchy` over 12
nodes and `freeform` refuse the deck.

**Content faults the 2026-12-22 deck shows, for R1:**
- **[x] Charts of invented scores.** Two of three charts plotted numbers no
  source gives ("Score (0-100)", "Risk level 1/0"), and the grounding check
  only named one. Fixed the same day (`src/ai/chartfacts.js`): a chart whose
  scale or values are not in the research notes is refused with the reason,
  tried once more, and otherwise written as bullets. Of the 20 charts in
  `decks/` it passes 17.
- **[x] The field-length rewrite fails on some slides** (fixed 2026-12-22):
  it asked for a whole slide back and lost everything to a slip in its shape.
  It now asks for the flagged texts by number and accepts each on its own.
- **[x] Invented percentages** (same day): `figureRefusal` holds progress bars,
  stats, KPIs, data cards, rankings, funnels, big numbers, comparisons and
  sparklines to the notes, as charts were; one chart may not mix units.
- **[x] A section named from a long headline** no longer ends in an ellipsis.
- **Invented figures in text.** A card says 500 Wh/kg where the notes say
  over 400. The grounding pass reports such claims and changes nothing.
- A matrix filled with its own axis names ("Low impact / low difficulty:
  monitor but not critical").
- **[x] One carmaker took over the deck** (same day). The cause was the
  research, not the writer: of seven pages kept, four were junk (a YouTube
  help page, a cache tool, "What Is a Solid?", Wikipedia's "Manufacturing"),
  so the carmaker's own page was the best source left. Search results are now
  ranked by how far they speak of the topic before any page is read, "work",
  "they" and "matter" no longer count as topic words, and long pages share the
  notes. The same topic now keeps 16 to 24 relevant sources, and its deck
  names five companies in under three minutes from topic to editor.
- [ ] The outline can still skip what was asked: "how solid-state batteries
  **work**" produced no slide on how they work, and 11 slides where 14 were
  allowed. Check the outline against the brief's own questions.
- [ ] A figure in the notes about something else still passes ("300 km" for
  today's lithium-ion range). Match a figure with its unit and subject.

**The footer, and what a public site still lacks.** "How it works"
pointing at the landing is right: the landing is the explanation.
Worth adding later, each a small page with one footer link:
- **FAQ:** limits, which model writes the deck, where the data lives,
  whether a deck can be used in a submission.
- **Accessibility statement:** what the site supports and how to report a
  barrier. It follows the accessibility pass below.
- **What's new:** a dated changelog in plain words.

Not to add: a status page or "all systems operational" line without a
real health check behind it.

**Next, once the public pages are done: rebuild the app itself** (owner,
2026-11-29). Today the public face is in the brand; the app people work
in is not. The aim is a real AI product, as good to use as the best
current AI apps, and fully accessible (WCAG 2.2 AA: keyboard throughout,
visible focus, screen-reader labels, contrast, reduced motion). In order:
1. **The workspace:** the project list, creating a deck (with AI, from a
   layout, blank, from a PowerPoint), search and sorting, and empty and
   loading states.
2. **Chat and creation:** the conversation that briefs, researches and
   outlines, the outline gate, and generation progress, designed as one
   flow.
3. **The project and its sidebars:** navigation, the slide rail, files,
   sources, history, the report and the script.
4. **The editor:** the Canva-model editing recorded below, with the
   contextual toolbar, selection-to-range styling, layers, keyboard
   access and the Assistant panel.
5. **Settings.**
6. **Then admin:** the same treatment for the operator's pages.

The study (`docs/history/editor-study.md`) and the before-audit
(`docs/history/before-audit.md`) are the inputs. Each screen is rebuilt
whole, checked in light and dark, at desktop and phone width, by
keyboard and with a screen reader.

Left for the page-by-page rebuild, all signed-in screens:
- the workspace;
- chat;
- settings;
- admin;
- the editor.

ARCHITECTURE → *Landing scenes* has how it is built. The editor rebuild
follows.

**The editor's final model is Canva's** (owner, 2026-11-16): "genuinely
good and much, much better than any, and accessible" — that is the bar
for how editing works, not only how it looks. First consequence: the text
basics people reach for first are effectively missing. Today a text box's
size, colour, bold and italic sit in the inspector as a per-paragraph form
with an Apply button; there is no font choice, no alignment, nothing for
the whole box at once and nothing for selected words. Canva's way:

- a **contextual toolbar above the canvas** that appears for what is
  selected — for text: font family, size with − / + steps, bold, italic,
  underline, colour, alignment, list, spacing — applied live, one undo per
  change, no Apply button;
- **whole box or selected words**: with the box selected a change applies
  to all of it; with words selected in the text, to those words;
- **font families from the installed set**, the theme's own first, so
  every choice renders the same in the browser, the export and previews.

Core pieces this needs before the redesign draws it (engine and editor,
not visuals): `family` (and alignment) in `element.setTextStyle`,
styling a selected range of runs (splitting runs at the selection), and
a font list served from the installed families. These belong with F4's
working set and are done ahead of F5. Done 2026-11-16/18: the engine
pieces and `GET /api/fonts`; the editor draws styled words in their own
style (`mixedLines` in `scene-svg.js`). Done 2026-11-19: the editor's
text measure counts bold and lays styled words out in their own type with
a pitch per paragraph, and Shrink text to fit scales styled paragraphs in
proportion. Done 2026-11-21: text with styled words edits in place and
keeps its styling (`buildRichParagraphs`: unchanged characters keep their
run, typed ones take the run before them). Left: map the text selected in
the editor to a character range for the toolbar — it belongs with the
toolbar itself, so it is built in F5, where the in-place editor may also
move from a textarea to a styled editing surface.

Added 2026-11-16 by the owner, for the study of PowerPoint, Canva and
the others to shape:

- **Speaker notes can be put away.** The notes panel under the canvas is
  always there today; it should be hideable so the slide gets the room.
- **The slide rail can sit along the bottom** and scroll sideways, as in
  Canva, for whoever prefers it to the left column.
- **Drag an object onto another slide's thumbnail to move it there** —
  the selected box dragged onto a blank slide in the rail lands on that
  slide (one undo), as PowerPoint and Canva allow.

Found 2026-11-14 by the owner: **light and dark mode differ in quality,
each way round.** The landing page's moving spots read as stars in dark
mode and look wrong in light mode; parts of the editor look right in light
and wrong in dark — the drag-to-select rectangle's colour in particular.
The pass checks every page and editor state in both modes by screenshot,
and designs each effect for both (or drops it from the mode it does not
suit) rather than inverting one.

Added 2026-11-12 by the owner: the **inspector and the layers panel** are
the parts most in need of this pass — they must read plainly at a glance.
And insert tools grow into groups: rectangle, rounded rectangle and oval are
separate buttons today, which is fine for now, but as the small set of
fundamental features grows they belong in their own popover or section the
way Canva and PowerPoint group shapes (Shapes, Text, Media, Charts), not as a
longer row of words.

Widened again 2026-11-11: the pass **includes the landing page and the
site's whole aesthetic**. The owner: it is modern, "but still it for some
reason feels old and like bad in a certain way I can't point out — it
feels cluttered". So before any component work, run a design pass with
**the Claude Design tooling** (the design skill / DesignSync): name what
reads as dated and cluttered (density, type scale, colour, borders and
boxes, spacing rhythm, motion), set one visual direction for landing page,
workspace and editor together, and build from that direction rather than
restyling page by page.

Slide design questions for the same pass (found 2026-11-12 fitting real
decks): the title box is a fixed 1.0in, so a one-line title leaves half an
inch empty above the content on every slide — sizing it to the title frees
that room but moves every slide's content and was deliberately left to this
pass; and the page transition fades the landing page's particle field over
the editor.

Raised 2026-11-01 after reviewing the editor screenshots. Same behaviour,
better surface. Today the toolbar is a row of words ("← Prev  Next →  −  100%
+  Fit  Done  + Text  + Rect  + Round  + Ellipse") and the inspector speaks the
implementation's vocabulary ("Target: present · Saved content: current ·
Snippet range: not-requested").

- Icon toolbar with tooltips and keyboard hints, grouped Insert / Format /
  Arrange, PowerPoint/Slides-like; the header keeps title, save state, undo,
  redo, Present and Export as icon buttons.
- A contextual toolbar beside the selection for the common text, fill and
  arrange actions.
- Right rail as icon tabs (Design, Assistant, Sources, History) with
  plain-language copy; diagnostics stay behind the developer surface.
- Slide rail polish (numbers, hover actions, drag affordance) and a bottom
  status bar with slide position and a zoom slider.
- Split `SceneViewer.jsx` (2,849 lines) into toolbar, rail, stage, inspector
  and dialogs components while doing it, so the redesign is not one more layer
  on a single component.

## 1. Foundation

### [x] Font pipeline
21 Google families / 59 weights, manifest-driven, idempotent. The manifest is
derived from the themes and machine-checked (`test/fonts-manifest.test.js`); it
carried six families no theme used and a `used_by` field that had drifted on
eighteen of twenty-seven until 2026-09-03.
`tools/install-fonts.mjs` · `tools/fonts.manifest.json`

> **Learned.** The Google Fonts CSS2 API content-negotiates on User-Agent.
> Sending *no* UA returns clean `.ttf` urls; spoofing an old browser returns
> extension-less `/l/font?kit=…` urls that fontconfig silently refuses to index.
> The intuitive move (spoof an old browser to avoid woff2) is backwards.
>
> The machine shipped with only Noto/DejaVu/Liberation — 729 "families" that
> contain none of the typefaces any real design system needs. Worth checking
> `fc-match <name>` returns the name back rather than a fallback.

### [x] Brand asset normalisation
`tools/prep-brand.mjs` — keys out white backgrounds, trims, emits a knockout variant.

> **Learned.** The supplied crest was a JPEG-ish PNG with no alpha and heavy
> white padding (447×447 containing 163×190 of art). On light themes this is
> invisible; on dark themes it is a white box. Alpha keying by *saturation*
> rather than a hard threshold preserves antialiased edges — neutral pixels get
> alpha from their lightness, saturated pixels stay fully opaque.
>
> Keying alone is not enough: the crest's wordmark is dark navy and vanishes on
> dark backgrounds. A single-colour reversed ("knockout") variant is the standard
> brand-guideline answer, and the renderer picks it by background luminance.

### [x] Theme format
`tokens` / `voice` split. Reference implementation: `themes/warm-humanist.yaml`.

> **Learned.** The original `design_system.txt` was a *prompt* — "heavy
> rounding", "Merriweather or similar". That works when a large model writes
> free-form HTML and fails completely as renderer input. The port is not a
> reformat; it is a change of kind, from persuasion to specification.

### [x] Content schema
`schema/deck.schema.json`, 22 slide types, per-type conditional rules.

> **Learned.** Ajv's raw errors ("must match a schema in anyOf") are useless as a
> correction prompt for a small model. `src/validate.js` resolves each error to
> a slide index, its type, and the specific edit needed. This output is a
> product surface, not a debug log — it is what the model reads to fix itself.

### [x] Tier-1 slide-type vocabulary
The six high-impact types from the 50-type plan landed first: `big-number`
(data/stats), `agenda` (foundation), `milestone` (timeline), `pros-cons`
(comparison), `emphasis` (callout), `definition` (definitions). Each is a
schema conditional block (data only), a native layout in `src/layouts.js`, and
auto-derived catalog detail. The catalog now groups types by family so the
planner can navigate the growing vocabulary, and the outline prompt maps each
rhetorical beat to the family that expresses it.

> **Learned.** Three things were not obvious beforehand.
>
> Inter is a wide geometric sans and the fitter measured it as a narrow one —
> the big-number body wrapped to a line the fitter did not budget for, and its
> caption landed on the footer. Rasterising and looking found it, as always.
> The `cards`/`compare`/`stats` lesson generalises: a stacked layout must
> *anchor* to the content box bottom and fitScale its body into a fixed budget,
> never derive a y-offset from a raw `heightOf` — see the TRAPS entry on the
> fitter's units.
>
> `heightOf` is not "height in inches" in the way a layout wants. The fitter's
> `measure` never multiplies the advance by the em size, so its outputs are
> wildly pessimistic against real inches; every layout that computes a position
> from raw fit arithmetic will drift, and the fix is to let `fitScale` own the
> box. (Fixing `measure` itself would re-type every deck and is deferred.)
>
> The family map in `src/ai/catalog.js` already names all 50 planned types, so
> Tier 2-4 additions are schema + layout + editor-descriptor work with no
> catalog changes — the look-ahead the plan asked for.

### [x] Renderer
`src/render.js` + `src/layouts.js` — 21 layouts, zero literal colours or fonts.

> **Learned.** Keeping every literal out of `layouts.js` is what makes 20 themes
> cost 20 YAML files instead of 20 renderers. The discipline only holds if it is
> absolute — one hardcoded `#FFFFFF` for "just this one case" and the property
> is gone.
>
> Single-series charts must not vary colour per bar: it encodes a distinction
> that does not exist and pulls low-contrast palette entries onto the plot.
>
> Every text element in a stacked layout must be fit-scaled or reserve the real
> rendered line count. The `cards`/`compare` titles and the `stats` value/label
> were not fit — a title long enough to wrap rendered its second line over the
> body, and a wrapping stat value hit its label. Found only by looking at
> rasterised output. Fitted titles now stay contained in their boxes, and the
> heading reserves the number of lines it actually renders.

### [x] Text fitting
`src/fit.js` — heuristic advance-width estimation, shrink-only.

> **Learned.** PowerPoint's own autofit is not applied until a human opens the
> file, so a deck can look correct in LibreOffice and overflow on the projector.
> Sizing must be baked in at generation time. The fitter is deliberately
> pessimistic — slightly small never costs marks, overflow does. (The pessimism
> is now bounded: `measure` scales with the em, so ordinary content fits at its
> nominal size; see the big-sweep font-floor item.)

### [x] Preview / rasterisation
`src/preview.js` — LibreOffice → PDF → PNG + 480px thumbs.

> **Learned.** `soffice -env:UserInstallation` needs an absolute `file://` URL,
> and `--outdir` resolves against soffice's cwd, not the caller's. Without a
> private profile it silently no-ops when a desktop LibreOffice is already
> running.

### [x] Locked chrome layer
`src/chrome.js` — applied after the theme draws, on every slide.

> **Learned.** Making this a separate pass rather than a theme responsibility
> means a theme *cannot* forget the institution's marks. The marks are the one
> thing that is actually graded, so they must not depend on theme correctness.
> Chrome text colour has to derive from the background the layout painted, not
> from the palette — `ink_muted` is only correct on the standard page.

---

## 2. Web application

### [x] API server
`app/server/index.js` — Express over `src/`, no logic of its own.

> **Learned.** Do not read `process.env.PORT` for a backend that sits behind a
> dev frontend: harnesses inject it for the *frontend*, the API steals the port,
> and the browser hits Express and shows "Cannot GET /". Use a namespaced var.

### [x] UI shell — decks, themes, identity
`app/web/` — Vite + React + Tailwind v4.

> **Learned.** Vite resolves `root` against the cwd, not the config file's
> directory. Running `vite --config app/web/vite.config.js` from the repo root
> serves nothing at `/` until `root` is set explicitly.
>
> Theme cards render a *live specimen* from the theme's own tokens rather than a
> stored screenshot — impossible to leave stale, and free.
>
> Full-resolution slide plates (~1.5 MP) as grid thumbnails will stall a
> browser. With 480px thumbs at ~28 kB, `loading="lazy"` is worse than useless:
> it adds an intersection-observer dependency to save nothing.

### [x] Deck detail view
Grid, theme switcher, render, download, zoom modal, inline editing.

- [x] Slide grid with type labels
- [x] Theme switcher + re-render
- [x] `.pptx` download
- [x] Lightbox with keyboard navigation (← → Home End Esc) + filmstrip
- [x] Inline field editing (headline, bullets, card text)
- [x] Per-slide presenter assignment
- [x] Slide reorder / delete / duplicate

**Inline editing** is deliberately separate from chat. Clicking a headline and
typing must not wake a model — `app/web/src/components/SlideEditor.jsx` writes
`deck.yaml` directly (through the existing validated PUT) and re-renders. A
per-type descriptor map drives the form; every keystroke re-validates the draft
through `POST /api/validate`, so schema errors surface while typing and a bad
save is blocked. Title slides edit `deck.title`/`subtitle` because that is what
the title layout draws. Chart series data is the one deliberate gap — the
editor says so and points at chat.

**Presenter assignment** is a free per-slide `presenter` string, not a computed
split. The real distribution is unpredictable — one person may take one slide
or five — so the field is free text (a datalist suggests team members) and the
UI allows assigning any slide to anyone. The chrome footer reads
`slide.presenter` ahead of whoever is marked `presenting` and the team label.
Being a schema field means the model's ops/catalog know it too, so chat can
propose an even split as a starting point.

**Reorder / delete / duplicate** are pure immutable ops
(`app/web/src/lib/slides.js`, unit-tested): move, deep-copy duplicate, delete
that refuses to empty a deck. Each persists deck.yaml immediately and re-renders
on a short debounce so rapid operations coalesce.

> **Learned.** The slides are raster images, so "click-to-edit" cannot mean
> contenteditable on the slide — the editor is a form modal. The per-type field
> map has to mirror deck.schema.json's own maxLengths or the form can offer a
> field the schema rejects; the schema is the single source both derive from.
>
> The grid must iterate the deck, never the raster previews: right after a
> delete or duplicate the PNG set lags the content by one render, so a fresh
> duplicate would show a stale thumbnail (or a gap). A skeleton fallback for a
> missing frame keeps the count correct before the re-render lands.
>
> A slide card was a single `<button>`; adding interactive children to a button
> is invalid HTML. The card had to become an image-button plus a controls row,
> which is why the whole grid restructure landed with the editing feature.
>
> Empty optional fields are stripped on save, so clearing a field really removes
> it and required fields then fail validation with the reason visible — the
> alternative (save empty strings) renders blank headlines that only the vision
> critic would ever see.
>
> The presenter override is content, not layout: a free string on the slide, and
> the chrome reads it first. Putting it in the schema rather than a UI-only
> overlay is what lets chat propose assignments too.

> **Learned.** Relative navigation must use the functional state updater.
> Reading the current index from the effect's closure loses keystrokes —
> several `keydown` events fire before React re-renders, each computes from the
> same stale value, and a held arrow key silently skips slides. It looks correct
> under single slow presses, which is exactly how it gets missed: stepping from
> slide 5 with three left presses landed on 4 instead of 2.

### [x] Research panel — see and correct what the model writes from
`DeckDetail` now shows the deck's research beside the Report panel: the
`research/notes.md` content as a read-only code block with an Edit mode that
saves back, and `sources.json` as a collapsible list. API
`GET/PUT /api/decks/:slug/research`, 404-safe (a deck with no research pass
renders a hint, not an error). An edit is what the next generation reads —
`generateFromPlan` pulls `notes.md` fresh at write time, verified end-to-end by
PUTting a distinctive fact and watching the cloud-written deck use it.

> **Learned.** "404-safe" was the trap worth naming: a missing research dir is a
> *state*, not an error, and a UI that treats it as a fetch failure shows an
> error where it should show "research this deck". The endpoint returns
> `exists: false` and the panel has four states — loading, error, no-research,
> content.

### [x] Intake wizard — superseded by the in-chat briefing
Collect team, subject, guide, year, brief and sources before generation, then
hand the result to the pipeline as part of the model's brief.

`NewDeck.jsx` was the full entry form: brief, sources, theme, max slides, and an
identity panel (subject, academic year, semester, exam type, guide name +
designation, team label, and a member list with a "presents" tick). The
identity pre-fills from `config/identity.yaml`, saves back as remembered
defaults, and freezes into `decks/<slug>/meta.yaml`. The wizard snapshot flows
to planning (the model sees the subject), and the renderer's existing
meta-over-config merge puts the per-deck team, guide and year on the slides.

**Replaced by the chat-first redesign:** the form no longer exists. The same
fields are now asked one at a time inside the chat thread
(`app/web/src/lib/briefing.js` + the ChatView's question cards), writing the
exact same deck params — the conversation is this form's data model, and the
pipeline is untouched. `createDeck` still takes `identity`; the chat just
assembles it.

> **Learned.** The renderer already merged `decks/<slug>/meta.yaml` over
> `config/identity.yaml`, so "freeze what each deck used" turned out to be just
> *writing the wizard snapshot into meta.yaml* — zero renderer changes needed.
> The presenter on content slides is simply the member with `presenting: true`
> in that snapshot. Identity lives in three places by design: remembered
> defaults (config), per-deck truth (meta), and the model's brief (planning
> prompt). Every field is free text — nothing here can be an enum, because team
> size, designations and years change every submission.

`config/identity.yaml` is *remembered defaults*, not the source of truth: the
wizard pre-fills from it and saves back, so the first run asks everything and
later runs only need the year or subject changed.

### [x] Outline review
The human-in-the-loop guardrail. Model proposes the slide plan; nothing renders
until it is approved or edited. This is what makes free-form structure safe with
a small local model — strictly better than presets, which guess in advance and
are wrong half the time.

`planDeck()` in `src/ai/generate.js` already returns the plan as a discrete,
reviewable artefact (`{title, sections, slides:[{type, section, purpose}]}`).
Originally shipped as one vertical slice with the generation endpoints and the
UI: a brief form (`NewDeck.jsx`) streams a plan, the review view (`Outline.jsx`)
edits and approves it, and generation streams slide-writing progress into a
rendered deck.

**Moved into the chat by the chat-first redesign.** The standalone `Outline.jsx`
view is deleted; the outline review is now a card in the chat thread, every
slide reading in plain language — "Stats — big numbers with captions" — from the
`TYPE_DESCRIPTIONS` map in `src/ai/catalog.js` (one source, exposed through
`/api/types`, guarded so the map can never drift from the schema enum). The
purpose stays editable, the type switchable, rows movable; "Approve & generate"
is still the only thing that writes slides. The report→companion-deck flow
routes its pre-made plan into a chat that skips the briefing and lands straight
on this same outline card.

> **Learned.** The plan gate had to be a *disk-level* boundary, not just a UI
> stop. A planned deck is `meta.yaml` + `plan.yaml` with no `deck.yaml`, so a
> closed browser leaves the outline reviewable and resumable, and an aborted
> generation can never leave a half-written deck — `deck.yaml` is written only
> after a fully validated run. Orchestration for both callers lives in
> `src/ai/pipeline.js` (`createDeck`, `generateFromPlan`); the server and the
> `forge` CLI are transports over it.
>
> The outline needs an explicit-plan path in the generator. `generateDeck` now
> takes a `plan`, and `sanitizePlan` coerces both the planner's output and a
> human-edited outline through the same shape (type enum, title-slide
> guarantee), so the two can never drift.
>
> SSE had to be chosen once because the chat panel inherits it. It streams
> cleanly over a POST body through the Vite dev proxy; no polling endpoint was
> added. Dropped sockets abort the pipeline via a request-scoped
> `AbortController`, so a vanished client stops burning model time.

### [x] Application shell — collapsible rails
Left navigation collapses to an icon rail; right panel (chat) collapses to an
edge tab. Both states persist. The centre column is the deck grid and must stay
the focus — the rails serve it, not the other way round.

`App.jsx` now has a left rail that collapses to icons (labels/hints hidden,
tooltips instead) and a right rail built as a *generic slot* — an empty panel
that collapses to an edge tab, ready for the chat panel. Both states persist to
`localStorage` (`forge.leftNav`, `forge.rightRail`).

> **Learned.** The right rail is a container, not a feature: it exists so the
> chat panel has somewhere to live, and building it as a slot first means the
> chat panel later is pure content, not another shell refactor. Left-rail
> persistence matters more than it looks — a collapsed-by-default state that
> resets every load makes the icon rail feel like a bug, not a preference.

Depends on nothing; blocks the chat panel, which needs the right rail to exist.

### [x] Chat panel — the AI wrapper
A conversational surface in the right rail: streamed tokens, stop, retry,
edit-and-resend, visible applied changes, model picker, context-usage
indicator.

`src/ai/chat.js` orchestrates one turn over a per-deck thread using the same
`runTurn` primitive the vision critic uses — a chat instruction and a critic fix
are the same turn from different sources. The server exposes it as SSE over a
POST body (`/api/decks/:slug/chat`) plus `GET`/`DELETE` for the thread; the CLI
is `forge chat <slug> "<instruction>"`. The right-rail slot is now `ChatPanel`.

**Memory model — state over transcript.** deck.yaml is the memory. The thread
has three tiers: the deck files themselves, `chat.jsonl` holding the last 10
turns verbatim, and `decisions.md` for standing preferences extracted by the
utility role (tiny bounded schema; one-off requests are never promoted). Older
turns collapse into a rolling summary instead of being truncated, so a long
session degrades gracefully rather than forgetting its first half.

> **Learned.** Three things were not obvious beforehand.
>
> The transcript a turn replays must carry *intent, not history*. The deck file
> is the model's memory, so replaying the whole conversation burns context
> re-deriving what the file already states. History is the rolling summary plus
> recent user instructions, with promoted instructions dropped — they already
> sit in decisions.md, which `runTurn` feeds as system context.
>
> Turn and generate are not "the same path at different input sizes". Planning
> needs its own narrow schemas and writes `plan.yaml`; chat edits a deck that
> must already exist. `runChatTurn` refuses a missing `deck.yaml`, keeping the
> seam explicit rather than accidental.
>
> The deck is the unit of context, and that extends to research: feeding the
> deck's `research/notes.md` into every turn grounds edits in the same material
> the outline was approved on, so a chat edit cannot drift away from the brief.
>
> Verified behaviourally: SSE stream → render → preview round-tripped on a real
> deck; a client abort at 2s stopped the model call with no unhandled error; 11
> consecutive turns produced exactly the last 10 in `chat.jsonl` plus a summary
> record; a durable instruction ("keep it under 12 slides") was promoted to
> `decisions.md` while a one-off edit was not.

### [x] Structural chat commands
The chat's `runTurn` now maps explicit structural instructions — "add a slide
at the end titled X", "delete slide 4", "duplicate slide 2", "move slide 3
after slide 5" — to concrete `deck.yaml` ops. Adds `duplicate_slide` to the ops
layer (a deep copy right after its source), teaches the turn prompt to translate
each command into the matching op rather than paraphrasing it back, and aligns
the server delete guard with the editor's: no op may empty a deck. The deck
detail's own manual move/duplicate/delete buttons already used the same
semantics and are untouched. Covered by `test/ops.test.js`.

### [x] Shell polish — rails, motion, cloud routing, brand surface
A pass of Gamma-like affordances and shell refinement:

- **Chat rail only on the deck view.** The rail edits `deck.yaml`; on Home,
  Identity, Themes, the wizard and the outline review there is no deck to talk
  to, so the rail and its edge tab disappear and the main column goes
  full-width. The rail stays mounted and animates its width on the shell easing
  rather than popping in.
- **Ambient particle field.** Fine stipple (more, smaller dots) drifting on
  two-axis sine wander so it moves without the pointer; cursor repulsion kept,
  capped at 60fps, reduced-motion draws one static frame, and the loop pauses
  on hidden tabs. Instrumented behaviourally: frame counter, pointer stamp and
  pushed-dot count all hold.
- **One easing everywhere.** View switches (keyed fade-and-rise), sidebar
  collapse, chat rail, card hover and the carousel all ride
  `cubic-bezier(0.2,0.8,0.2,1)` on transform/opacity only, with a
  `prefers-reduced-motion` query that collapses everything to instant state.
- **Cloud routing preference.** A gitignored `config/local.yaml` value decides
  what "auto" means in the model pickers. The header shows a LOCAL/CLOUD
  toggle; CLOUD is only reachable when a key is attached, and without one the
  button points at Settings/Cloud. An unpicked author-role model routes to the
  attached provider's first model, while research/utility/critic stay on their
  configured backends. The toggle also drives the pickers' filtering — LOCAL
  shows local models only, CLOUD cloud models only (see the shell follow-up
  item).
- **Brand upload surface.** The Identity view's Brand section uploads
  crest/banner/watermark into gitignored `brand/logos/` and re-runs the shared
  `normalizeBrand()`. Marks are trademarks and stay out of the repo — the
  upload surface is the answer to "can we make them public": no.
- **Gamma-style quick affordances.** Audience and slide-count presets fold into
  the existing brief→pipeline flow (audience becomes part of the brief,
  slide count maps to `maxSlides`); a per-slide "make it punchier" bolt runs a
  scoped chat turn through the same `runTurn` the chat rail uses.

> **Learned.** Two things stood out. The chat rail's "no deck" empty state was
> the giveaway that a rail with nothing to edit is dead weight — a surface only
> earns space when it maps to an artefact. And the cloud routing toggle had to
> be scoped to the author role deliberately: routing every unpicked role to the
> cloud would silently move the internal plumbing (decision extraction, summary
> folding) onto the subscription, which is not what "route my work" means.

### [x] Shell follow-up — config popover, local auth, mode-filtered pickers, report viewer
The Gamma-style surface moved closer to "topic in → deck out with zero
hand-holding":

- **Prompt box config popover.** The audience and slide-count presets left the
  prompt surface for a config popover behind the sliders button; report mode's
  source, deck picker and depth joined it. The sliders button no longer opens
  the New-deck wizard — the top-right "+ New deck" is the wizard entry. The
  main surface is just the brief, the Deck/Report toggle, the model pill and
  the submit arrow.
- **Local single-install accounts.** Register/login/logout with
  `crypto.scrypt`-hashed passwords and server-side bearer-token sessions
  (`src/auth.js`, gitignored `config/users.json` + `config/sessions.json`).
  The header's account entry is Login/Register or name + Logout; the Cloud-key
  section requires a session. Honest scope: accounts exist for the key gate and
  future hosting, not multi-user.
- **LOCAL/CLOUD toggle filters pickers.** A client model-mode store
  (`lib/modelMode.js` + `lib/useModels.js`) makes the header toggle actually
  switch every model picker — LOCAL shows local models, CLOUD shows cloud
  models. CLOUD is unreachable without a key (hint points at Settings).
- **Reports tab opens the document.** Clicking a report in the sidebar opens a
  full-document view — cover block from the merged identity, then the fixed
  graded section order with paragraphs and tables as prose, Render .docx /
  download, and an empty state. Report-only decks and decks-with-slides both
  land here from the Reports tab.
- **Rail containment.** The content row isolates its stacking context and the
  header sits on its own z-layer, so the chat rail can never paint over the
  product bar.

> **Learned.** Two things. "Chat with the doc" never existed in the repo — the
> rail already said "Chat with the deck" — and CDP bounding-box measurements
> showed zero overlap at every viewport; the user's screenshot was a transient
> hot-reload state, not a live regression, but the stacking-context hardening
> makes the whole class of escape unrepresentable rather than just unreproduced.
> And "the toggle doesn't do anything" was a real bug hiding in plain sight:
> the routing preference changed server-side but every picker still rendered
> both groups, so the mode read as cosmetic. Client-side filtering (a pub/sub
> over the already-grouped `/api/models` response) made it honest without a
> server round-trip per toggle.

### [x] Chat-first creation — the conversation is the app
The biggest UX change since the Stitch shell: the app is a chat window, not a
form. Landing is log-in/register; the deck workspace is per-user; a topic sent
in the thread walks a guided briefing one question at a time and ends in a deck.

- **Auth-first, per-user workspace.** Every `/api/decks` and `/api/reports`
  route requires a session (the 401 gate sits at the top of the server), new
  decks stamp `meta.yaml` with the owning email, and the list, search and each
  per-slug route enforce that ownership. Ownerless legacy decks stay shared.
  Raster/download GET routes are exempt from the gate because an `<img>` cannot
  send a bearer token — and their slugs are only discoverable through the gated
  list, so the exemption leaks nothing in the UI.
- **The chat window IS the app.** `ChatView` replaces Home: a thread with the
  input bar at the bottom. "New chat" opens an empty thread ("What would you
  like to present today?"). A topic (with optional extra text) starts the
  briefing; everything defaults unless the user says otherwise.
- **Guided briefing, one question at a time.** Title (pre-suggested from the
  topic), team (name + roll, tick who presents — adding a member is a pure
  local state change, verified at zero network requests), guide, subject/
  academic, the theme chosen from a **visual gallery** (mini specimens drawn
  live from each theme's own tokens — the "see the theme, not just names"
  requirement), slide count, slides-per-member, word density and a research
  pass. Only the summary card's "Plan the deck" starts research/planning.
  The old `NewDeck.jsx` wizard form is deleted; the briefing writes the same
  deck params the pipeline always consumed.
- **Outline gate in the thread.** The standalone `Outline.jsx` view is deleted.
  Each slide card reads in plain language (`TYPE_DESCRIPTIONS` in
  `src/ai/catalog.js` — "Stats — big numbers with captions"), purpose editable,
  type switchable, rows movable, "Approve & generate" the only writer. The
  report→companion-deck flow routes its pre-made plan into a chat that skips
  the briefing and lands straight on this outline.
- **Chats persist per account** in localStorage (`lib/chats.js`) and link the
  deck they produce; the sidebar is a Chats/Decks pair with one "New chat"
  creation entry. The deck detail's six-action row folds into a single Export
  menu (PDF / Markdown / Bundle / Clone / Versions / Dark mode) — Render and
  `.pptx` stay primary.

> **Learned.** Six things were not obvious beforehand.
>
> The briefing is a deterministic client state machine, not a model turn. The
> conversation is the wizard's data model re-expressed — asking a local model
> to "ask questions" would have been slower, flakier and untestable; the
> questions, defaults and free-text answers all live in `lib/briefing.js` and
> only the summary's Plan button touches the network. The member-add bug
> ("adding a member starts work") was never a real code path — the briefing is
> pure local state by construction — but the CDP assertion (network counter
> flat across an add) is now the guard that proves it.
>
> Per-user work needs a disk boundary, not a UI filter. A sidebar that hides
> another account's decks is cosmetic if the same deck is reachable by URL. The
> separation is three layers: the 401 gate (nothing deck-shaped without a
> session), the per-slug ownership check (an owned deck answers "no such deck",
> not "not yours", so a stranger cannot even learn a slug exists), and the
> list/search owner filter. The legacy-deck decision is explicit: ownerless
> `meta.yaml` = shared demo/CLI deck; a fresh account sees them, and its own
> creations stamp its email.
>
> localStorage is the right home for chats. The conversation is pure view
> state; the artefact it produces (deck.yaml) is server truth. Persisting the
> thread server-side would have needed a chat model, migrations and per-user
> routing for zero benefit — a chat's deck link is the durable record. The
> StrictMode double-mount of the boot effect is guarded by reading storage
> rather than React state, or the first login would mint two empty chats.
>
> A theme gallery built from live tokens beats thumbnails or names. The
> existing `/api/themes` specimen render (already used by the Themes gallery)
> scaled down to a mini card for the briefing — impossible to be stale, free to
> build, and it satisfies "I see the theme, not just names" without a stored
> screenshot pipeline. The selected card's accent ring sits below the scroll of
> the compact grid for the default theme (warm-humanist sorts last); acceptable,
> but auto-scrolling the selection into view is a natural follow-up.
>
> Type descriptions belong beside the schema, not in the UI. `TYPE_DESCRIPTIONS`
> in the catalog is derived-checked against the enum (it throws on a missing
> entry), so the outline can never show a type the schema does not know or leave
> one reading as a bare enum value. The `/api/types` payload now carries them.
>
> A React dev-only duplicate-key warning ("two children with the same key, `%s`")
> appeared once across several full end-to-end runs and defied reproduction
> until the deck detail's presenter picker was exercised with the default
> identity team (config/identity.yaml carries placeholder members whose `name`
> is `""`). The picker rendered one `<option key={m.name}>` per member, so every
> empty-name member collided on the same key — and the empty string is exactly
> why the message read as the literal `%s`. Fixed by filtering empty-name
> members out of the presenter options and keying the rest by index.
> Behaviourally validated: the warning no longer appears on any surface.

### [x] Chat-first batch 2 — the user review round
The follow-up pass over the chat-first redesign, nine fixes from the user's
review:

- **Dividers are never assigned.** `title`/`section`/`chapter`/`closing` are
  structure, not somebody's slide. The writer's ops grammar excludes
  `presenter` for divider types (`buildOpsSchema` gains `excludeProps`), the
  pipeline strips any stray value after generation, and the chrome footer stops
  drawing a presenter line on divider surfaces. Content slides get the real
  presenting-members list so assignment stays in the team. The briefing's
  "slides per member" now means content slides.
- **Sections scale with the team, both artefacts.** One major part per
  presenting member, `clamp(members, 3, 8)` for a deck and floored at the
  four-section graded core for a report; the planners' section caps are
  tightened to the same number so the grammar cannot overshoot. The count
  derives from the merged identity's team — no separate input.
- **Deeper research.** The single SearXNG query became `deepResearch`: 2-4
  subtopic queries from the research role (fallback to the brief alone), a
  higher read budget per query, then a follow-up query per richest source.
  ~21 pages in a real run instead of five.
- **Content quality.** The writer prompt demands concrete claims drawn from the
  research and forbids invented figures and invented image paths; the grounding
  guard stays active and was verified live (a grounded "60%" passed, fabricated
  stats flag).
- **More briefing questions.** "Who is this for / what should they take away"
  (audience) and "which parts matter most" (emphasis) fold into the planning
  brief; blanks keep the fast path fast.
- **A real team editor + saved defaults.** The team card is a proper form
  (headers, rows, add/remove, Enter-to-add, live count); "Remember as
  defaults" on the summary card writes the repeated set to config/identity.yaml
  and pre-fills the next briefing from it.
- **Runs survive navigation.** A generation's controller and status live in a
  module-level `lib/runs.js` registry, so leaving the chat for the Identity tab
  unmounts the view without touching the run; re-entry adopts the live run and
  errors persist onto the chat.
- **Report chats auto-name.** The same topic→title rename as deck chats
  (report title flows through the SSE result), plus the root cause: `chatName`
  used `??`, so an empty title never fell through to the topic.
- **Sidebar row menus + delete deck.** Every chat/deck row gains a hover "⋯"
  popover — chats delete locally, decks open or delete server-side behind a
  confirm modal (`DELETE /api/decks/:slug`, a new endpoint gated by the
  per-slug ownership check).

> **Learned.** Six things were not obvious beforehand.
>
> "Unrepresentable beats scrubbed" holds here too: removing `presenter` from the
> divider grammar is what actually stopped the model assigning dividers — a
> prompt rule alone was too soft for a verbose cloud model. The chrome footer
> had to learn the same rule independently, because the *fallback* (the whole
> presenting team joined) would still have painted names on dividers.
>
> The cloud outline is verbose: a large-team plan runs to ~7K output tokens and
> the old 8192 `num_predict` occasionally truncated it mid-JSON
> (done_reason=length with the closing brace missing — the exact TRAPS failure).
> Raising the cap to 12000 plus demanding one-sentence purposes fixed it; the
> cap only ever bites a cloud run, since the local grammar keeps output bounded.
>
> A model will invent images. With no image-supply mechanism (F13 was unbuilt
> at the time; auto supply now exists and is opt-in per deck), a
> cloud writer put `https://example.com/x.jpg` in an image field, and the
> renderer crashed at write time reading the joined bogus path. `resolveAsset`
> now returns null for URLs and missing files, and every image layout already
> drew a placeholder for null — one grey box, never a dead deck.
>
> Runs-as-module-state is the correct seam for "background" work in a SPA whose
> views unmount: the component subscribes to a module-level registry rather than
> owning the abort controller, so navigation is a subscription change, never a
> cancellation. The server side was already abort-on-disconnect; the bug was
> purely that the UI abandoned its own progress display.
>
> `??` is the wrong fallback for empty strings. `chatName(title ?? topic)` never
> fell back for `title: ""`, so report chats — which name from the topic before
> any title exists — stayed "New chat" forever. `(title?.trim() || topic)` is
> the pattern.
>
> Section-count scaling has a budget interaction: the planner produces "about N"
> sections but will legitimately use fewer when the slide budget is small — a
> 10-slide deck from an 11-person team planned 4 sections, not 8. The cap is the
> contract; the count is a target the model reconciles with `maxSlides`.

### [ ] (stretch) Canvas slide-builder (live filmstrip during generation)

*Priority: stretch, and not on the path to launch. Not the same item as the
§11 full-free editor — that one is post-generation human editing; this one is
slides appearing while the model writes them.*

*Priority: stretch, and not on the path to launch.*

*Not blocked by the app-sweep direction — that covers sweeping surfaces that
exist, and this invents one, so it is its own conversation. Two real reasons it
is not moving: nobody has asked for it, and it could not be VERIFIED without a
model, since the whole point is slides appearing as they are written.*

Live slides appearing as they stream (status → plan → slides) as a
filmstrip/storyboard the user can point the model at. Not built this session —
the chat rail already streams a rendered thumbstrip after each turn, and the
Outline view shows the plan; a full live filmstrip of slides *while they are
being written* would need a new SSE phase in `generateFromPlan` that emits each
validated slide as it lands, plus a storyboard view. Design note: it belongs
over the existing `status: writing` events, not a new pipeline.

### [x] The big sweep — explicit controls, real research, deployable
The user's wish list, shipped in priority order: explicit deck-level controls
instead of the removed chat rail, a proper research engine, and a home-server
deployment path.

- **The deck-detail chat rail is gone.** The one place whole-deck model edits
  applied is deleted (`ChatPanel` removed); deck-level changes now exist only
  as explicit controls. Theme stays, and a new **Density select + Re-sweep**
  rewrites every content slide's body at Sparse/Balanced/Dense from the same
  plan and research, keeping types, presenters and structure (`sweepDeck` in
  `src/ai/generate.js`; per-family content budgets in the catalog; grounding
  still applied; failed rewrites keep the original with a visible problem).
- **Saved briefing formats (presets).** The briefing's first question is now
  "use a saved format?" — a preset pre-fills team, guide, academic, theme,
  density, branding and slides-per-member and skips those questions, so an "IE
  preset" only asks for the changing bits. CRUD behind the session gate,
  stored per-user in gitignored `config/presets/<user>.json`.
- **No-branding mode.** A branding question (full / minimal / none) lands in
  meta.yaml's chrome block; chrome.js honours it — "none" strips banner, crest
  and presenter footer, keeps slide numbers, and the layout's top-right
  reservation is skipped so content gets the full width.
- **Report chats ask questions too.** Reports walk the same one-question
  briefing with report-relevant questions (depth full/brief replaces the slide
  count; density and branding carry over); a report summary card with "Generate
  the report" is the only thing that starts writing. Density flows into the
  report writer as prose guidance on top of depth.
- **Research is a proper surface.** The small panel is a compact card that
  opens a full Research view: notes as readable prose, sources as a table
  (domain, kind web/paper, URL, words), and a coverage summary (count, distinct
  domains, academic vs listicle, papers, single-source domains) computed in
  `src/ai/research.js` so the CLI shares it.
- **Reports preview as real Word pages.** Rendering a report.docx also
  rasterises it (LibreOffice → PDF → PNG, the deck's own pipeline) and the
  report view shows the pages under "The rendered document" — what you see is
  the actual output, watermark and tables included. The deck page's report
  panel shows a thumbnail strip and an "Open report view" door.
- **The type-swap gallery.** Every slide card gains a swap control that opens
  a scrollable gallery of all 75 types rendered as mini previews in the current
  theme (specimens assembled from the demo decks in `src/specimens.js`, cached
  per theme). Compatible types remap instantly (bullets → numbered-list, cards
  → feature-grid); the rest get a scoped model rewrite grounded in research.
  Section and presenter always survive. Image slides in the gallery show an
  "add image" door.
- **The research engine actually researches.** A brief expands into 5-8 angle
  queries (keywords, science, practical, regional, data, counterpoint) via the
  research role; after the pass, a diversity guard runs targeted follow-ups
  when the notes are one-domain or have no academic voice, and an examiner-gap
  pass searches what a strong submission would be missing. A **papers** toggle
  adds arXiv + Crossref (deduped, relevance-ranked, arXiv IDs and DOIs in
  sources.json, top papers' full text pulled into the notes). Jina Reader is
  the second extraction path for JS-heavy pages, gated behind `RESEARCH_JINA=1`.
- **Images: upload, attach, never invented.** An image button uploads to
  `decks/<slug>/assets/` (validated extension + size) and sets the slide to an
  image type with the real asset, no model involved. Model output that invents
  an image URL is sanitised in both the type swap and density sweep — the URL
  is stripped and recorded as an `[image]` note, which the deck page turns into
  an "add image" badge.
- **Deployable on a home Linux server.** A Dockerfile (Node 24 + LibreOffice +
  Chrome) and `docker/docker-compose.app.yml` pair the app with bundled
  SearXNG; the API serves the built UI and SPA fallback on one port; decks,
  brand, config and the plate cache live in a named volume. A monthly sweep
  deletes decks older than `FORGE_SWEEP_DAYS` (unless `meta.keep: true`), runs
  daily at `FORGE_SWEEP_HOUR`, and emails the owner via a dependency-free SMTP
  client (`src/mail.js`). Light hardening for a public box: secure headers,
  CORS allow-list, rate-limited auth endpoints, validated uploads.
- **Six new themes, two siblings sharpened.** brutalist-paper, isometric-dark,
  editorial-serif-light, chalkboard, mono-terminal-light and minimal-warm fill
  visual gaps and each is verified distinct; bauhaus's divider is now the
  primary-triad yellow (was the same red as swiss-international) and
  editorial-serif-light's title is ink-blue (was orange beside minimal-warm).
- **The report title is bold and centred.** The cover's first line was plain
  body text — it now uses the largest centred bold treatment on the page.

> **Learned.** Eleven things were not obvious beforehand.
>
> `res.sendFile` refuses files under a dot-directory by default (the specimen
> cache lives in `decks/.specimen-cache/`) — a path that passes `stat` still
> 404s from `send`. `{ dotfiles: "allow" }` is required, and the failure looks
> like a missing file with no hint.
>
> A React component can reference an undeclared prop and build clean, then
> crash the whole app on mount — `onOpenReport` was used but not destructured,
> and the deck detail went blank. Vite build and the unit tests cannot see a
> runtime prop bug; only a headless-Chrome session can. That is now a permanent
> CDP check.
>
> The density sweep cannot be one big call. One scoped call per content slide,
> each with the slide-type-only catalog and its density budget, keeps the
> grammar small — the whole reason two-stage generation works. A single
> rewrite call over the whole deck would be the old large-grammar failure.
>
> The cloud model will still invent an image URL no matter how firmly the
> prompt forbids it. The fix is structural, not prompting: strip any external
> URL from a model-produced slide and record it as an `[image]` note. The
> prompt is the first line of defence; the sanitizer is the boundary.
>
> Converting a slide to an image type with no real image is inherently invalid
> (the schema requires the field) — so the conversion refuses and keeps the
> original, which is the honest outcome. The image flow therefore sets the
> slide to an image type directly with the uploaded asset, never via the model.
>
> Presets are a "skip the fixed questions" feature, not a template engine. The
> briefing walk skips preset-fixed questions (team, theme, density, branding,
> slides-per-member) but leaves the changing bits (title, subject, teacher)
> answerable — and a "change" click on a preset-fixed question un-skips it for
> that deck without abandoning the format.
>
> Report depth and density are two axes, not one. Depth (full/brief) bounds the
> schema; density (sparse/balanced/dense) is prose guidance layered on top. A
> brief-dense report reads differently from a full-sparse one, and both are
> expressible.
>
> arXiv + Crossref are genuinely usable with zero keys, but the paper full text
> only reliably comes from arXiv HTML — Crossref abstracts are often absent.
> `paperFullTexts` targets arXiv pages first and the whole papers feature is a
> fast-path-off toggle because two public APIs plus two full-text fetches add
> real time to a research pass.
>
> The theme gallery's "looks similar" problem is real and measurable: a
> 20-theme contact sheet at thumbnail resolution shows sibling pairs
> (bauhaus/swiss both red dividers, editorial/material-you both dark maroon
> titles). The fixes were small and surgical — change the divider colour to the
> design language's own secondary, not a new identity.
>
> A whole-deck render across 20 themes for visual auditing is slow enough that
> it outlives a 5-minute shell timeout; rendering one representative deck per
> theme into a contact sheet image is the audit primitive.
>
> The monthly sweep's email must send even when nothing was deleted — otherwise
> "the sweep ran" is indistinguishable from "the sweep never ran", and the
> owner cannot trust the server is holding recent work only.

### [x] Font floor — never ship a tiny font, flag instead (big-sweep item 16)
"the font is usually small" in generated decks. Two causes, both fixed in
`src/fit.js` and the stacked layouts:

- **The fitter's `measure` forgot the em factor.** It returned
  `length × advance` with the advance a bare em fraction, so it estimated
  ~5.7× wider than reality at 13pt. Every fitter consumer inherited that: a
  146-char body "measured" ~81in, `lineCount` over-counted, `heightOf`
  over-estimated, and the fitter shrank fonts that were already readable —
  a three-bullet slide rendered at 8pt. `measure` now multiplies the advance
  by the em, and Black/ExtraBold faces estimate wider (Merriweather Black
  stat digits like "53 kWh" wrapped at the width a 0.495 em advance
  predicted fits one line; the real average is ~0.60 em). Ordinary content
  now renders at its nominal size.
- **No floor existed below which shrinking was refused.** Every role now has
  a readable floor (body 14pt, caption 12pt, subhead 14pt, stat 24pt, ...)
  and the fitter clamps at it, reporting `body would need 9.9pt — floor 14pt`
  into the render `problems[]` instead of rendering smaller. The fix for a
  flagged slide is LESS TEXT via the density sweep, never a smaller font. A
  theme whose nominal is already below the floor keeps its design size — the
  floor is a shrink stop, never a grow (warm-humanist's 13pt body renders at
  13pt, never below).

The stacked layouts that reserved a fixed one-line guess and shrunk
titles/labels into it (the classic ~8pt card title) now size the box to the
content's real line count (`linesBox`); flow cards drop bodies at five or
more steps, matching the vertical branch's existing capacity rule. Floor
events flow out of the fitter through a per-slide sink the renderer drains
into `problems[]` — no call-site changes across ~140 fit sites.

> **Learned.** Five things were not obvious beforehand.
>
> The "small font" report was one root cause, not many: the em-less `measure`
> made the fitter think ordinary content needed ~5.7× the box it does, so it
> shrank fonts that were already readable. The floor without the measure fix
> would have flagged almost every slide (the pessimistic estimate says even
> short bullets overflow); fixing the measure first meant the floor only ever
> fires on genuinely long content. The two changes are a pair.
>
> A `min(nominal, floor)` floor is a shrink stop, not a grow. A theme that
> chooses a compact 11.5pt mono body stays 11.5pt; the floor prevents the
> fitter from going below it and flags when content cannot fit there. Growing
> text past the theme's design would break the shrink-only contract and every
> layout budget that assumes it.
>
> Merriweather Black is ~0.60 em average, not 0.495 — and weight is the thing
> the fitter ignored. Without a weight factor the stat value "53 kWh" wraps
> at a size the heuristic promises fits one line, and the wrap lands the
> unit on the label below. Black/900 faces now measure 1.25× the regular
> advance.
>
> Floor events need a sink, not 140 call-site edits. The fit functions have
> no idea a per-slide `problems[]` exists, so the events collect in a
> module-level array (safe because layouts render synchronously) that the
> renderer drains after each layout, deduped by message because `fitScaleAll`
> refits every member.
>
> Layouts that enforce "one line at any size" ARE the small-font bug. The
> `cards` layout shrank long titles to 0.55 scale (~8pt) to keep them on one
> line; once the floor forbids that shrink the title wraps into the body, so
> the only honest fix is giving the title its real line count and pushing the
> body down. Sized-to-content zones are what make the floor affordable.
>
> Verified by rasterising the batch decks, the real cloud decks and the
> 26-theme matrix: normal slides render at their nominal size, and only
> genuinely-long slides (verbose card bodies, 3+ line checklist items, dense
> flow steps) flag. `mimo-v2.5` confirmed the flagged slides keep readable
> fonts and the previously-colliding card titles/labels are clean.

### [x] Presenter distribution — contiguous, balanced, centralised (big-sweep item 17)
"some people were given 2 slides and some had one slide here and then another
slide again later." Presenters used to be assigned by the writer model one
slide at a time ("picking the next one in the presenting order"), which
scattered. Now a single `distributePresenters(slides, members)` in
`src/ai/team.js` is the one source of truth:

- Dividers (title/section/chapter/closing/epigraph) never carry a presenter.
- Content slides group by their `section`; whole sections are assigned to
  presenting members IN ORDER, so a member's slides are one contiguous block
  (their section's divider opens it, the next divider closes it).
- With more sections than members, whole sections partition into contiguous
  blocks sized within one slide of each other where the section sizes permit —
  a section is never split.
- With at least as many members as sections, the CONTENT SLIDES themselves are
  the unit: every member gets at least one slide when the count allows, block
  sizes stay within one slide of each other, and a member with no section of
  their own takes a contiguous share of a neighbouring section's slides rather
  than staying silent. The exception is exactly as many members as sections and
  no briefing target — then member i takes section i, whole.
- The briefing's slides-per-member answer overrides the automatic per-member
  target in BOTH branches but still produces contiguous blocks; it now flows
  structurally through meta.yaml (`slidesPerMember`) instead of a sentence
  inside the brief, and a surplus distributes at balance ≤1 rather than piling
  onto the trailing members.

The writer no longer sees the `presenter` field at all — it is removed from
its ops grammar, and the distribution is force-applied after generation. Chat
turns can still edit a presenter by hand (their grammar keeps the field).

> **Learned.** Three things were not obvious beforehand.
>
> "At least as many members as sections" is NOT "member i takes section i".
> The first version assigned sections to the first N members and silently
> stranded the rest, and ignored slides-per-member entirely — an 11-member team
> with 7 sections shipped to 7 presenters and left 4 at zero even when the
> briefing asked for one slide each. When members outnumber sections, the
> slides are the unit and sections may split between adjacent members; the
> equal-counts case keeps the per-section rule.
>
> "Contiguous" had to be defined against the dividers. A member owns a run of
> sections, and the section dividers between them carry no presenter — so
> contiguity is checked over the content sequence with dividers stripped, not
> as an unbroken run of names in the flat slide list. A test helper that
> naively run-length-encoded the full assignment (treating a divider null as a
> break) reported "four blocks" for a perfectly contiguous 3-member split.
>
> "Unrepresentable beats scrubbed" holds for presenters too: removing the
> field from the writer's grammar stopped the model scattering assignments,
> and the deterministic post-pass is the belt-and-braces that guarantees the
> shipped deck matches the split. Same lesson as the divider-grammar fix.
>
> The split must run where the deck SHIPS, not only in the write half. The
> write half checkpoints deck.yaml per slide during the write loop and only
> assigns presenters in memory at the very end — so a deck that reached
> finalize via the resume shortcut (or a direct finalize of a hand-written
> deck.yaml) re-read a presenter-less file and shipped every content slide
> "auto". The assignment is now the shared `assignPresenters(deck, identity,
> slidesPerMember)` in team.js, called by generateDeck, the resume
> continuation AND finalizeDeck before flip-to-ready (re-applied after the
> critic path, which rewrites through the ops layer). Verified on the user's
> 11-member deck: resume → finalize assigned all 11, dividers clean, and the
> finalize-path unit test locks it in.
>
> Verified end-to-end with the cloud model: an 11-member team and a 3-section
> deck produced blocks 3,3,2 — contiguous, balanced to within one slide, no
> dividers assigned, and the presenter name renders in the chrome footer of
> each section's content slides.

### [x] Post-sweep UX fixes — hash routing, the thread-as-editor, judgeable galleries
The user-review round after the big sweep, four fixes:

- **Browser back navigates the app.** The SPA's views were pure React state, so
  back exited the site. `lib/router.js` maps every view to a hash
  (`#/chat[/<id>]`, `#/deck/<slug>`, `#/report/<slug>`, `#/research/<slug>`,
  `#/themes`, `#/identity`) and the shell pushes one on every navigation; a
  single `hashchange` listener is the only consumer of the URL, so back walks
  the route the user walked forward and `#/deck/<slug>` reopens that view on
  reload. In-app toggles never push. Deep links land after login (auth still
  gates per-user slugs).
- **The chat becomes the deck editor.** "Once the deck is prepared, the deck is
  made and I can't chat, so it's kinda useless" — after "Open the deck" the
  same thread keeps working: the briefing cards collapse into a compact "Deck
  briefing" recap (expandable to the full Q&A record, so nothing said is
  lost), the input stays live, and a message runs a real deck-edit turn through
  the same `/api/decks/:slug/chat` the deleted rail used, landing the applied
  changes and fresh slide thumbnails back in the thread as a persistent turn
  log. A produced report chat stays a readable record (input disabled with a
  hint).
- **The type-swap gallery is judgeable.** 75 tiny tiles were too small to
  decide on. Tiles render at ~200px+, hovering a tile enlarges it in a dock
  under the grid, and clicking a tile opens a full-size preview (the same
  cached specimen PNG — no re-render) where the commit happens. Filter and the
  current type's "now" badge stay.
- **The enlarged slide view carries the slide's actions.** The lightbox was
  navigation-only while the small card had edit/reorder/punch/swap/image/
  duplicate/delete. The lightbox now has the same toolbar for the current
  slide; edit/swap/image close the viewer for their modal, punch/move/
  duplicate/delete run in place.

> **Learned.** Four things were not obvious beforehand.
>
> Hash routing is a single-consumer system. A `hashchange` listener that
> applies the hash to state works for both navigation pushes and back/forward
> restores with no push-vs-pop bookkeeping — as long as every navigation goes
> through one `navigate()` and the listener is the only thing that writes view
> state. Two edge cases still bite: an empty hash needs a boot `replaceState`
> (not a push) so the root has no spurious history entry, and a chat-id deep
> link on a cold start resolves in the *chats* effect, which runs before the
> boot effect parses the hash — so the chats effect reads the hash directly
> instead of waiting for a ref the boot effect fills later.
>
> The deck-editing machinery never went away — only its UI did. The big sweep
> deleted the chat rail but `/api/decks/:slug/chat` (`runChatTurn`) stayed, so
> "the thread edits the deck" was wiring an existing endpoint to the existing
> input bar plus a turn log. The chat is the natural home for the record the
> user asked for: the briefing Q&A already lives in the thread, so the editor
> surface keeps it as an expandable recap instead of losing it.
>
> React maps `onMouseEnter` to `mouseover` delegation; a synthetic
> `mouseenter` event never fires it. A CDP hover test must move the real
> pointer (`Input.dispatchMouseEvent`) — and a "busy turn finished" wait must
> key on a precise DOM signal (the Stop button disappearing), not on text that
> can be matched by an earlier user bubble, or every "after" assertion runs
> while the model is still working.
>
> The lightbox was the same slide, just bigger — the gap was that none of the
> card's actions were reachable at that size. Modal-owning actions (edit, swap,
> image) close the viewer so their dialog owns the screen; in-place actions
> (punch, move, duplicate, delete) keep it open. Move follows the slide to its
> new position by adjusting the lightbox index.

Verified end-to-end in headless Chrome (CDP): routing round-trips chat → deck →
themes → back/forward → reload-restore, an unknown hash lands on chat; a real
cloud "make slide N punchier" turn from the chat thread changed deck.yaml and
refreshed the thumbnails; the swap gallery's dock, full-size preview and filter
behave; every lightbox action works from the enlarged view (a real punch turn
changed the deck). `mimo-v2.5` confirmed the lightbox toolbar, the gallery
dock/preview and the chat-editor surface render correctly.

### [x] (stretch) F13 image search — CC image lookup for model-emitted descriptions
The `[image]` notes the writer now emits (and the sanitizer preserves) are the
designated seam for supply: a slide that WANTS an image has a description the
app could search for, opt-in.

**Built as `Image supply — auto, not just upload` in section 9** — that entry
carries the record. Two things this entry predicted turned out wrong and are
worth keeping: the Unsplash Source API named here is **retired** (503 to
everything), and a SearXNG image category **cannot** be the source because
SearXNG drops the licence from every result row, including its own Openverse
engine. The sources are Wikimedia Commons and the Openverse API direct.

### [x] Per-user deck isolation — ownerless decks are operator-only
A fresh account saw two dozen stranger decks because legacy CLI and test decks
carry no `owner` in meta.yaml and the per-user gate treated them as shared. The
ownerless legacy store is now the operator's:
- **One policy, everywhere.** `canAccessDeck(user, owner)` in `src/auth.js` is
  the single decision: owned decks belong to their owner, ownerless decks to
  the admin (seeded with a `role: "admin"`, with a `FORGE_ADMIN_EMAIL` fallback
  for accounts minted before roles existed). The deck list, the per-slug
  detail/render/report gate, the content search and the sweep all route through
  it, so list and access can never disagree.
- **The sweep is operator-only too** — it deletes whole decks including
  ownerless ones a regular account cannot even see, so a non-admin must not be
  able to fire it.
- **CLI decks stay usable headless.** The CLI never touches the server's auth,
  so an ownerless deck created by `forge` keeps working for whoever runs it; the
  web admin sees it, nobody else does.

> **Learned.** The auth model had no roles — admin was "the account minted by
> seedAdmin", which is just another record. Rather than bolt an `isAdmin`
> special-case onto every caller, the role became a first-class field on the
> user (with an env-email fallback for existing installs) and the policy a
> single pure function. That is the difference between "the list hides it but
> the slug still loads" and one gate everyone passes through.

### [x] Shell redesign — warm charcoal, real depth, working anchors
The "feels dead" review landed two specs: a visual plan (warm palette, depth
tokens, motion, self-hosted type) and a structural critique (ten fixes, from
dead anchors to the raw-markdown Docs modal). Both shipped in one pass:
- **Paint.** Warm neutral ramp (`#141110` base → `#2f2822` hover), accent
  brightened to `#e0705a` with real tint/glow materials, amber kept sparingly,
  crimson danger, sage success. An elevation scale (`--shadow-card/-hover/-float`),
  a one-step-stronger field fill, `::selection` in accent, warm scrollbar, and
  one radial ember glow per hero.
- **Motion** on a single 220ms easing: staggered entrances (40ms steps, capped
  at 12), hover lift with a growing shadow, count-ups on the coverage metrics,
  typing dots on chat status, press-scale 0.98, rising toasts, a 6s glow
  breathe. The particle field drifts as embers (opacity 0.16–0.40, accent share
  0.22, 150px repulsion) with a 1.5× boost on login.
- **Type.** Inter variable + Plex Mono load self-hosted via `@fontsource` (no
  CDN — the `font-feature-settings` are no longer a no-op); a scale floors body
  at 15px and captions at 12px, titles step up to display/heading sizes.
- **Structure.** Chat/deck/nav rows and the wordmark are real `<a href="#/…">`
  anchors, so middle-click and copy-link work. The chat greeting is one centred
  column (hero + chips + composer) with the void removed. The Docs modal is
  gone; `#/home` is a designed landing tour (pipeline flow, live theme
  carousel, local-vs-cloud, capability grid). Theme cards set the default (with
  toast + undo, search, default badge). Slide cards get a hover-reveal toolbar
  with styled tooltips and crimson delete in the menu. Empty states use the
  shared `Empty` with in-state CTAs, ProseNotes strips `**` leaks, and auth
  errors land inline under the offending field.

> **Learned.** Two not-obvious things.
>
> Centring content taller than the viewport with `justify-center` clips the top
> — the classic flexbox centering overflow. The fix is `margin: auto` on an
> inner wrapper with a scrollable parent, which centres when there is room and
> scrolls when there is not. The first CDP screenshot of the "recentered"
> greeting showed the hero heading sliced off; `m-auto` fixed it.
>
> `textarea` cannot be self-closing JSX. Extracting the composer into a shared
> variable for the greeting column and the pinned footer surfaced a `<textarea
> …/>` that rolldown rejected as "adjacent JSX elements" — a parse error that
> reads like a structure bug, because the real tell (the tag type) is not in
> the message.

The UI currently turns the note into an "add image" prompt; an automated
lookup would close the loop. `searchPapers` in `src/papers.js` is the pattern —
a public API with no keys, folded into the research pass.

---

## 3. Themes

Target is 20, drawn from recognised design languages so the choice means
something to a viewer rather than being twenty arbitrary palettes.

### [x] `warm-humanist` — reference implementation
The format contract every other theme follows. Ported from `design_system.txt`.

### [x] Styles — cross-cutting token variants
`styles/*.yaml` deep-merge token (and voice) overrides over *any* theme, so a
deck renders as **theme × style**. `loadTheme(name, { style })` applies the
merge; `render`, the API and the CLI accept `--style`; a deck may set a default
`style` in `deck.yaml`. `tools/compare.mjs` renders a deck across the full
theme × style matrix as an HTML contact sheet (`npm run compare <deck.yaml>`),
and the deck detail UI has a style selector beside the theme selector.

> **Learned.** A style is a *subset* of tokens that overrides the theme's, so
> the merge must be deep (objects merge, arrays replace) or a one-key style
> drops entire theme blocks. Styles and `voice` merge the same way, which is
> why "compact" can set `voice.density: dense` without restating the theme's
> tone. The `band` anchors live under `grid`, so a style that tightens margins
> should tighten `band` too or the title band no longer matches the margins.

### [x] Native-renderable themes (15)
Expressible with pptxgenjs shapes alone, so text stays editable in PowerPoint.

`swiss-international` · `editorial-magazine` · `minimal-muji` · `neubrutalism`
`bauhaus` · `memphis-postmodern` · `art-deco` · `dark-neon` · `linear-dark`
`material-you` · `flat-2` · `retro-terminal` · `newsprint` · `notion-clean`
`corporate-alegria`

All fifteen are native (no plate — `tokens.plate.enabled: false`), so every
slide's text stays editable in PowerPoint. Each design language is a real
token set, not warm-humanist with a new accent: Swiss grid discipline,
Playfair Display magazine typography, Muji restraint, neubrutalism's hard
shadows and black borders, Bauhaus primary geometry, Memphis teal/magenta
play, Art Deco gold and black, dark-neon glow, Linear's hairline product UI,
Material tonal surfaces, flat indigo, retro-terminal green-on-black mono,
newsprint serif, Notion's neutral workspace, Alegria's bright corporate
optimism. Dark-neon's glow is carried by a soft outer shadow in the accent
colour — a native shadow reads as glow, so even it needed no plate.

The gallery now sits at the 20-theme target: warm-humanist + the four plate
themes + these fifteen.

> **Learned.** Four things were not obvious beforehand.
>
> The fitter's family table silently decides whether a theme works. The newer
> gallery's geometric sans (Manrope, Poppins, Outfit, Space Grotesk, DM Sans,
> IBM Plex Sans) fell back to Inter's narrow advance, so a one-line card title
> in those families wrapped into its kicker — a muji card did exactly this.
> They now estimate ~8% wider. The fit is the theme's hidden dependency.
>
> Chrome's footer/crest contrast lives near a knife edge for mid-tone accents.
> The chrome derives its legible variant from `luminance(bg) < 0.45`; a teal
> at 0.52 gave gray-on-teal footer text. Memphis's teal had to be darkened to
> #008A8A to cross the threshold. A theme author must think in luminance, not
> hue, for its section surface.
>
> Mono is a force multiplier for the flow-ltr capacity limit. Retro-terminal's
> IBM Plex Mono body text at six narrow steps truncates where warm-humanist's
> Inter barely fits — the wide advance means fewer characters per line and
> more overflow. The theme shrinks its body to compensate; the layout limit
> itself remains a layout concern.
>
> A theme-contract test (load every theme, assert the surface/type keys, and
> machine-check that `voice` contains no hex or font vocabulary) costs nothing
> and turns the three-layer rule into a guard. The `tools/compare.mjs` contact
> sheet is the one-pass structural check: all 20 themes × 3 styles rendered
> with zero errors.

Every theme was rendered on `decks/raytracing-ai`, rasterised and
vision-checked with `mimo-v2.5` (title, section, compare, cards and stats),
with a second deck spot-check for dark-neon. Contrast and overflow defects
found and fixed: a muji card title wrapping into its kicker (fitter), the
Memphis section footer/crest contrast (accent luminance), and the
retro-terminal section standfirst (green-on-green).

### [x] Plate-dependent themes (4)
`glassmorphism` · `claymorphism` · `neumorphism` · `aurora-mesh`

Each is a YAML theme with `tokens.plate.enabled: true` plus a `plate.html`
template (and `plate.surfaces.title/section` variants) that interpolates the
theme's own tokens as `{{tokens.palette.accent}}` — no hardcoded hex in any
template. All four use real CSS effects on the plate:

- **glassmorphism** — translucent colour blobs blurred behind a frosted
  content-zone panel (`backdrop-filter: blur`); native cards are translucent
  white via `shape.card_fill`, a second glass layer.
- **aurora-mesh** — multi-stop radial mesh built from accent/alt/ink/surface
  tones with a soft white halo behind the content area.
- **claymorphism** — a rounded translucent clay board (inset highlight + soft
  shadow) behind the content, warm clay native cards.
- **neumorphism** — one embossed content-zone field whose dual shadows (light
  top-left, dark bottom-right) are a CSS box-shadow OOXML cannot express;
  native cards are near-invisible so the field's shadows are the surface.

The two renderer affordances this needed were small and shared: `card()`
honours a theme `shape.card_fill` transparency (so native panels can frost or
vanish), and plate templates receive `{{box.*}}` — the content region in CSS
pixels — so a template can panel exactly the area the native content draws.

> **Learned.** Five things were not obvious beforehand.
>
> The content box is the seam: `content()` returns `bottom` and `y` but not
> `h`, so `{{box.h}}` interpolated to `NaN` and every content-zone panel —
> frost, board, embossed field, halo — rendered invisible while the mesh
> background still looked right. The first four themes were "verified" with
> their central effect silently missing; a plate template can only trust a
> value it can prove is real.
>
> fitScale's height budget lets a title wrap to two lines inside the box and
> then breaks a long word mid-word at six narrow flow steps. Forcing one line
> needs a width-based shrink (measured width, pessimistic safety factor), not a
> height probe.
>
> Neumorphism's dual shadows must be proportionate to the field (~1146px) and
> use the ink tone for the dark side: ink_muted is too close to the page gray
> and the whole emboss vanishes at preview resolution. Verified by pixel
> sampling the plate PNG, not just by eye.
>
> A relative cacheDir produces a malformed `file://.plate-cache/…` URL (the
> directory becomes the URL host) and Chrome screenshots a blank dark page.
> Resolve the cache dir absolutely before building the URL.
>
> `surfaces.title` and `surfaces.section` really do need setting explicitly —
> the derived fallback inverts ink/bg for dark and colourful heroes, exactly
> the trap the roadmap warned about. Each theme's title plate, text tokens and
> section surface were designed together.

Verified per theme by rendering `decks/raytracing-ai` through the full
Chrome → pptx → LibreOffice → PNG pipeline and vision-checking with
`mimo-v2.5`: frosted panels and blur (glass), the multi-stop mesh (aurora), the
clay board with inset highlight (clay), and the embossed field with visible
dual shadows (neumorphism) all rendered with native text readable on every
slide.

### [x] Theme polish — the shared surfaces and the four workhorse themes
The user's review called the themes "not that beautiful... all the same
philosophy — nice but repetitive." The honest scoping split it in two: a token
and shared-layout polish pass now, and layout-LEVEL distinctness for flagship
themes deferred to a dedicated themes session (design in HANDOFF).

The polish round fixed what the vision audit found:
- **Stats layout** (shared, every theme): the block piled its columns in the
  top half of the slide and a 3-line label collided with its sub-annotation.
  Columns are now measured at their fitted size against a ~10% narrower width
  (the wrap heuristic runs optimistic for long labels), the sub sits below the
  label's real rendered lines, the whole block centres in the content box, and
  the accent cycling drops `ink` so a near-white figure no longer lands on a
  dark theme.
- **Section divider** (shared): a short light-tint accent rule under the number
  turns a bare text block into a designed break, and gives dark-neon its neon
  moment and swiss its hairline.
- **Title composition** (shared): tightened by 0.2in, cutting the flagged
  dead space between the banner and the headline.
- **warm-humanist** — softer card shadow; **swiss-international** — hairline
  card outlines (the style is the grid, not shadows); **dark-neon** — brighter
  muted text for caption/footer legibility; **glassmorphism** — more saturated
  blobs, a see-through frost, and a title scrim so white text stops competing
  with the gradient.

> **Learned.** The themes' sameness is mostly NOT the tokens — it is that one
> shared layout system draws every theme's cards, stats and dividers, so all 26
> read as the same skeleton in different paint. Palette swaps cannot fix that;
> only layout functions that branch on the theme can. The polish pass improved
> the shared surfaces instead, which raises every theme at once and is the
> honest precondition for the layout-level work.
>
> The stats sub-collision was the same fitter optimism that hit stat digits:
> `lineCount` undercounted a 3-line label, the sub was offset below the
> undercount, and the two met. Measuring the label against ~10% less width
> over-reserves the box by construction, exactly the fitter's established
> "pessimistic safety factor" pattern.
>
> Verified by rendering the raytracing deck in all four themes and checking
> with `mimo-v2.5`: the collision is gone, glass reads as glass, hairlines and
> shadows land, all four themes rated 8.0-8.5 with no regressions.

### [x] Themes distinctness — background layer, layout flagships, 12 new themes
The "all the same philosophy" review split into a token-polish pass (above) and
this layout-level distinctness pass. Three pieces landed:

- **Per-theme background layer.** A theme-owned `tokens.background.decor`
  block paints native shapes + transparency behind the content box — a corner
  halo, edge bar or hairline grid. The plan assumed pptxgenjs gradient fills;
  those are silently dropped (the shape writes no fill element at all), so the
  layer is built from shapes alone, with mesh/gradient themes using the plate
  path. `drawBackground()` in render.js reads it; nothing in deck.yaml can.
- **Three layout flagships.** `tokens.editorial` gives editorial-magazine a
  two-column bullets split (≥4 items) and a display-size drop cap on the
  definition slide; `tokens.bauhaus.block` draws the red-circle/black-triangle
  geometric block behind section and chapter headlines; neubrutalism's hard
  shadow was already token-carried (its `opacity: 100` was an off-chart alpha
  bug, now 1). Each flag falls back to the default when absent, so the other
  themes are untouched.
- **Twelve new themes, 38 total.** corporate-clean-blue, nature-organic,
  blueprint, high-contrast-mono, risograph, letterpress, paper-pastel,
  soft-glass-light (plate), sunset (plate), gradient-mesh-dark (plate),
  retro-crt (plate), sci-fi-hud. Each carries the full token + voice contract.

`tools/themesheet.mjs` renders the specimen deck's *first content slide* (the
title slide is full-bleed and skips the background layer — a sheet built on it
makes every theme look dark) into one labeled PNG, with a `--score` mode that
reports the closest theme pairs by mean per-pixel difference. That scorer
surfaced corporate-alegria × swiss-international at 0.429 — genuinely
indistinguishable — and they were differentiated (duo-wash vs hairline grid).

> **Learned.** A background layer must be theme-owned tokens, verified by the
> theme-contract test (decor shape/geometry/hex checked per theme). The
> distinctness audit is a two-stage thing: a cheap pixel scorer to surface
> near pairs, then a vision model pointed at exactly those pairs at readable
> size — a 38-theme sheet at one-per-row is too small for a vision model to
> tell twins apart, while the numeric scorer catches them instantly.

### [x] Readability batch — calm HUD background, resizable flow, per-theme text contrast
The user-review round over the HPC deck, four fixes:

- **Sci-Fi HUD background decoupled from the grid.** Five full-height cyan
  verticals plus two horizontals on every slide read as dense line noise
  behind all content. The decor is now a thin magenta scan bar, three short
  registration ticks and one baseline; the corner brackets and mono labels
  carry the HUD identity, not a grid.
- **Horizontal flow is a milestone rail, not cramped cards.** The ltr flow
  drew one row of narrow cards hugging the heading — at five steps each card
  was ~1.4in wide, bodies were dropped entirely and the lower ~40% of the
  slide sat empty. The new design runs a baseline rail across the slide with
  numbered accent chips on it, titles above, bodies filling the zone below,
  so every step renders title AND body at any step count and the layout
  spans the full content height.
- **Text never sits on a rule fill.** The geometry layouts drew pill/chip/
  avatar text on `theme.palette.rule` fills. `rule` is a hairline colour and
  in isometric-dark it is `#FFFFFF1C` — a translucent white whose stripped
  hex renders as a solid near-white fill that swallowed the near-white `ink`
  text (the invisible slide-11 pills after a theme switch). Five sites
  (layered-architecture pills, ranking chips, before/after pills,
  branching-flow labels, avatar placeholders) now fill with `surface` and use
  `rule` only as a 1pt outline, so text resolves as ink-on-surface per the
  layer contract. `tools/contrast-audit.mjs` rasterises the geometry slide
  types in every theme into per-type contact sheets — the primitive for the
  38-theme sweep.

> **Learned.** Two things were not obvious beforehand.
>
> A contact sheet is a *targeter*, not a verdict. The 38-theme sheets flagged
> neumorphism, retro-terminal, sci-fi-hud and chalkboard for "invisible text"
> — full-resolution re-renders showed all four were downsampling artifacts
> with perfectly legible text. Only isometric-dark (the rule-fill bug) was
> real. Small-cell audits earn a full-res confirm before any fix.
>
> The fitter's floor is the right gate for "does this layout look good": the
> old flow cards dropped bodies at five steps for a reason (a sentence cannot
> render readably in a 1.4in card at the body floor), and the milestone-rail
> redesign fixed the COMPOSITION rather than fighting the floor — the body
> simply gets a zone wide enough for it. Same lesson as the font-floor item:
> give the content a box that fits it, don't shrink the text.

### [x] HTML plate renderer
Headless Chrome renders decorative CSS backgrounds to PNG at build time; the
renderer places them as slide background plates with all *text* still native.

`src/plate.js` is the primitive, built once for both callers: input is an HTML
document + viewport (1280×720 CSS px, 16:9, at scale 1.5 → 1920×1080), output is
a PNG cached in `.plate-cache/` keyed by sha256 of (html + viewport + scale + a
version tag). No npm dependency — it shells out to `google-chrome-stable`
(`--headless=new --screenshot --window-size --force-device-scale-factor
--virtual-time-budget`), with one restart retry on a crashed tab. The page is
sandboxed by a CSP (`default-src 'none'`, inline styles + local data:/file:
images and fonts only) so scripts and every network scheme are unrepresentable.

Two caller seams, both ending at the same `renderPlate`:
- **Theme plates.** A theme declares `tokens.plate.enabled: true` plus
  `plate.html` (and optional `plate.surfaces.title/section/content` variants),
  referencing its own tokens as `{{tokens.palette.bg}}` — the renderer
  interpolates against the resolved theme (mode-adjusted palette), so the theme
  YAML stays the single source of colours.
- **Freeform.** A slide with an `html` field uses that as its plate, overriding
  the theme. The freeform feature (schema field, model support, whole-deck mode)
  is the next task — the primitive and the override seam already exist.

`render.js` sets the plate as the true slide background (`slide.background =
{ data }`) AFTER the layout runs, so it sits under every shape and the chrome;
the chrome's legibility falls back to the surface's declared `bg` on plate
slides because the flat palette no longer describes what is painted.

> **Learned.** Four things were not obvious beforehand.
>
> The seat is `slide.background = { data }`, not an `addImage` placed first. The
> layouts paint `slide.background = { color }` and pptxgenjs's background setter
> replaces wholesale, so the plate must be assigned after the layout — last
> write wins — and it lands under all shapes for free.
>
> Headless Chrome's `--screenshot` with `--window-size` + `--force-device-scale-
> factor` + `--virtual-time-budget` is a deterministic raster with zero npm
> moving parts — no puppeteer, no playwright. Virtual time settles CSS animations
> and gradient rendering without real seconds. A CSP meta with
> `default-src 'none'` genuinely blocks scripts: a test script that tried to
> paint the page red was a no-op in the output.
>
> `loadTheme` returned a flattened theme with no `tokens` object, so
> `{{tokens.palette.bg}}` interpolation silently failed at first. The resolved
> theme now exposes `tokens` with the mode-adjusted `palette`, so a template sees
> exactly what renders, dark mode included.
>
> The theme groundwork from an earlier session already declared
> `tokens.plate.enabled: false` — the contract was anticipated before the
> renderer existed. The switch is honoured: `enabled: false` (the default) means
> no plate, which is also what keeps every existing deck's render bit-identical.
>
> Verified behaviourally on a fixture deck through the full
> Chrome → pptx → LibreOffice → PNG pipeline: a multi-stop mesh gradient, a
> glassmorphism card with real `backdrop-filter: blur` over two layered
> translucent blobs, a neon glow on dark, and an aurora gradient all rendered
> correctly with native text readable on top (vision-checked). The theme
> interpolation path was verified separately with a scratch theme; both fixtures
> were removed after.

---

## 4. Generation pipeline

### [x] Local search
SearXNG in Docker + `src/search.js`. Fully local, no API keys.

> **Learned.** SearXNG ships with only the `html` output format enabled; the
> JSON API returns 403 until `formats: [html, json]` is set in settings.yml.
>
> Raw results need two passes before a model sees them: dedupe by URL, then cap
> per host — the raw response returns eight pages from one domain and a report
> sourced entirely from one site follows. Extraction matters more than ranking:
> Readability output costs a fraction of the context that raw HTML does, and
> stops the model quoting cookie banners.

### [x] Ollama orchestrator + turn primitive
`src/ai/` — role-addressed client, ops layer, turn primitive, two-stage
generator. Plain Node over the HTTP API; no framework.

> **Learned.** The dominant constraint is not prompting, it is *grammar size*.
> Constrained decoding masks illegal tokens, so a large schema pushes the model
> off distribution — the full failure taxonomy is in `docs/TRAPS.md`. Two stages
> with small schemas beat one call with a large one, and swapping the author
> model to a coder model (JSON in-distribution) mattered more than any prompt
> change. End-to-end: 9 slides, 24s, zero skipped, rendered and inspected.
>
> **Look-ahead applied.** `runTurn` is deliberately the shared primitive for
> chat and the vision critic, so neither needs a new path. `generateDeck` does
> not use it yet — planning and per-slide writing have their own narrow schemas,
> which is the point — so the seam is: turn = *edit an existing deck*,
> generate = *build one from empty*. Chat uses `runTurn`; the critic does too.

Role split (24 GB VRAM ceiling, `OLLAMA_MAX_LOADED_MODELS=2`):

| Role | Model |
|---|---|
| research / tool-calling | `qwen3-coder:30b-a3b` |
| outline + prose | `gemma4:26b-a4b-it` |
| vision critic | `gemma4:26b-a4b-it` |
| cheap utilities | `qwen3:4b-instruct` |

### [x] Vision critic loop
Feed rendered PNGs back to a vision model; catch overflow, clipping and contrast
that schema validation cannot see. This is the thing that closes the loop — a
deck can be perfectly valid YAML and still have a headline running off the slide.

`src/ai/critic.js` is the loop: render → critique each slide PNG against a
small bounded findings schema → convert findings into a `runTurn` instruction →
re-render → re-critique, capped at two rounds. Wired into `generateFromPlan`
and the CLI as `forge generate <slug> --critic`. It reuses the turn primitive
exactly as planned — the critic's instruction is just a turn — so no separate
fix code path exists.

> **Learned.** Per-slide critique (one image per call) is the only reliable
> mode for small vision models — batch several images and they lazily pass the
> whole set. The findings schema must stay tiny (three keys, `maxItems` 3,
> `maxLength` 160); `gemma4:26b-a4b-it` handles it under `format` with an
> image attached, which is the combination that usually fails.
>
> On warm-humanist the fitter is defensive enough that a deterministic overflow
> is hard to force — the critic's real value is catching what the fitter's
> width heuristic cannot (font-metric mismatch, real renderer differences,
> contrast calls). Validated both halves behaviourally: the full loop ran clean
> on a real deck, and `runTurn` applied a valid edit from a critic-style
> instruction. A side effect worth keeping: the loop re-renders each round and
> returns the final preview, so callers show the fixed slides, not the
> pre-critique ones.

Constraints held:
- The critic role is `gemma4:26b-a4b-it-q4_K_M` (local, vision). `qwen3-vl:8b-thinking`
  gives false-clean verdicts — do not use it. Cloud is opt-in via a `model`
  override or a `provider:` on the role.
- Fix loop capped at two rounds. A critic that has not converged twice is
  arguing with itself, and each round costs a full re-render plus one vision
  pass per slide.
- Pixel band-analysis is a good *targeter* but a poor sole judge — it flags
  design-intended eyebrow/heading spacing and card-boundary adjacency.

### [x] Freeform slides — the "completely free" mode
`type: freeform` with an `html` field, rendered via the HTML plate renderer.
The model writes arbitrary HTML/CSS; no layout vocabulary at all.

Two granularities, both wanted:
- **Per slide** — a mostly-native deck with one or two hero slides.
- **Whole deck** — maximum visual impact, editability deliberately traded away.

Trade-off is real and drives the default: freeform slides rasterise, so nobody
can fix a typo in PowerPoint afterwards. Correct for a hero moment, wrong for a
whole graded submission. The UI must state this at the point of choosing, not
bury it.

Built on the plate primitive (§3), which already accepted a slide-level `html`
override. `type: freeform` requires a non-empty `html` field in the schema and
every other type forbids it, so the freeform grammar never leaks into native
slides (the catalog and the ops schema derive from the schema branch, so the
model sees it as an ordinary type). The writer prompt is the one deliberate
exception to the no-layout rule: for a freeform slide it explains the 1280×720
canvas, the sandboxed subset (inline CSS only — scripts and every network
request are blocked by the plate CSP), legible text sizes, and the chrome
overlay margins. The outline review offers the type with the rasterisation
warning, plus a whole-deck conversion that confirms the same trade-off; the
slide editor edits `html` directly.

> **Learned.** Two things were not obvious beforehand.
>
> Chrome's legibility on a freeform plate can only be known from the raster —
> the theme's flat palette says nothing about arbitrary HTML. `render.js`
> samples the plate's own top-right corner luminance (sharp, a small crop) and
> lets the crest/footer pick their variant from the pixels actually painted,
> which also sharpened the plated themes. The first version silently did
> nothing: `toBuffer()` returns a Buffer and destructuring `{ data }` off it
> yields undefined, so the helper always fell back. The threshold and the crop
> region matter too — sampling a wide corner let a bright chip push a dark hero
> plate across the line.
>
> "Other types forbid it" is a schema rule, not a prompt rule: html lives only
> in the freeform branch, and a slide-level `else: not required html` makes the
> mistake unrepresentable for every other type. The sandbox holds where it
> matters — a test page whose `<script>` tries to paint itself red renders
> blue.

Verified by rendering a deck mixing a native title/section with a freeform hero
through Chrome → pptx → LibreOffice → PNG: the hero's gradient, frosted chip,
headline and paragraph all present, native neighbours untouched, chrome footer
(presenter, slide number) overlaid, crest variant now chosen from the plate's
luminance. The sandbox is proven by the same test that guards the CSP.

---

### [x] Content grounding — the hallucination guard
After generation, `src/ai/grounding.js` compares each slide's figures, dates
and names against `research/notes.md` and flags anything it cannot find — into
the slide's `notes` field and the render result's `problems[]`. It only flags,
never rewrites a number to pass. Wired into `generateFromPlan` (and re-run on
the critic's output when the critic rewrites the deck); the CLI prints the
problems.

> **Learned.** Two things were not obvious beforehand.
>
> Names are the noise source. A card title or stat label like "Early Innovator"
> is not a claim, and flagging every capitalized phrase the research lacks makes
> the guard cry wolf. Names are only extracted from fields that carry a real
> figure — a name tied to a number is a claim, a bare label is not. With that,
> a properly grounded cloud deck produces zero findings.
>
> The guard's real test is a fabricated stat, and the cloud model obliged: a
> stats slide prompted with "growing at a 4.2% annual rate" emitted "4.2%" and
> a year "2030" that the notes never stated. Both flagged into the slide's
> notes. The notes themselves are the UI — the speaker sees exactly what to
> verify, in the deck file the deck detail already shows.
>
> A relative chart's coordinates are derived, not claimed. A chart drawn on a
> "% of baseline" axis (unit "% of X" or a "(relative)" category) encodes its
> claims as percentages: value 125 on "% of MPI+OpenMP" means "25% higher",
> value 55 means "45% lower". The notes state the percentages, never the
> normalised coordinates, so flagging 125 as ungrounded was a false positive
> (the DIOMP chart shipped six phantom `[grounding]` notes). `flattenSlide`
> now resolves such values to their delta-from-baseline and grounds that,
> dropping the 100-baseline origin; a fabricated coordinate whose delta is
> absent still flags (E1 intact). `deckFigures` keeps the raw values so the
> Research view lists what the geometry draws.

### [x] Content trim — the floor flag fixes instead of reporting
The fitter's role floor flagged slides whose text would need to render below
the readable floor ("body would need 11.4pt — floor 14pt") and the overfull
content shipped anyway. `src/ai/trim.js` closes the loop with a deterministic,
schema-driven pass at the end of generation and after density sweeps:

- The per-type trim metadata (which arrays are drop-able down to their
  `minItems`, which strings are shortenable, nested objects and array items
  included) derives from `deck.schema.json`, so a new type gets a sensible
  trim for free.
- Each `trimSlide` step is one small, deterministic edit — drop the last
  element of the array with the most slack over minItems, else shorten the
  longest prose at a sentence boundary with an ellipsis, headline last.
  `trimDeckToFit` re-renders between steps (in-memory, no pptx written), so
  content is only cut as far as the box actually demands; the flag survives
  only when trimming cannot reach the floor.
- `render()` now accepts an in-memory deck + explicit `deckDir`, which is what
  lets the audit loop run without touching the persisted deck until it
  converges, and a `write: false` flag skips the pptx write for audits.

> **Learned.** Three things were not obvious beforehand.
>
> A trim that converges needs a per-round step budget far above the obvious
> one. The loop trims one step per overfull slide per round and re-audits, so
> a dense compare slide (two sides + verdict + headline + standfirst) needs a
> dozen-plus steps; capping at 5 rounds left a slide flagged at 12pt that was
> two cuts from clean. The audit renders are cheap (plates cached, no pptx
> write), so 24 rounds cost about a second and the loop exits early when clean.
>
> "Drop items before shortening" is the right priority but the wrong granularity
> for arrays of prose. Dropping a bullet removes a whole line; shortening the
> longest bullet saves a third of it — the former converges faster and the
> ordering keeps the trim honest about what "lowest value" means (trailing
> items go first).
>
> The schema walker must keep the object prefix. The first version flattened
> nested strings to bare field names ("body" instead of "left.body"), which
> would have trimmed the wrong slide on a compare deck. Array-of-strings fields
> also need registering as shortenable strings, or bullets never shorten after
> hitting their minItems.
>
> Verified on the real First-Impressions deck (10 floor problems → 0) and a
> fresh cloud generation (18 steps, one stuck slide that two more steps
> cleared); `mimo-v2.5` confirmed the trimmed agenda, feature-grid, compare and
> stacked-list slides render clean at readable sizes with ellipses on word
> boundaries. One honest residual: the trim cuts content, it does not rewrite
> it — a trimmed agenda can keep a subtitle that still mentions the dropped
> items.

### [x] Data-affinity steering — data beats become charts
The chart type (and its scatter/radar/stacked-bar kinds) existed in the schema
and renderer for two batches, and the writer never chose it — a data-rich deck
used 17 types and zero charts, because the outline prompt described types
generically and "a number → data family" let stats/big-number/cards absorb
every quantitative beat. Now:

- `catalog.js` counts the research's numeric facts (numbers with units or
  percentages, and 3+ digit figures, deduplicated) and `dataAffinityNote`
  rides the planner and writer prompts when there are ≥2: data beats become
  `chart` slides, with the kinds named and matched to the comparison (scatter
  for correlations, radar for multi-attribute profiles, stacked-bar for
  composition over time, bar/line/area for trends).
- The chart specimen audit surfaced a real rendering bug: `stacked-bar` wrote
  OOXML grouping `clustered` because pptxgenjs honours `barGrouping`, not
  `barStacked` — the ignored option made every "stacked" chart render as
  grouped bars. The layout now passes `barGrouping: "stacked"`, guarded by a
  regression test that unzips the rendered pptx and asserts the chart part's
  grouping element.

> **Learned.** Two things were not obvious beforehand.
>
> Steering works by naming the kinds, not the type. "Prefer chart" alone is
> weak for a model that already has stats/big-number/cards; spelling out which
> chart kind matches which rhetorical comparison is what converts a beat into a
> real chart choice. The planner produced five chart slides from a data-rich
> brief the first time it saw the note.
>
> pptxgenjs silently drops unknown options. `barStacked` was never a real
> option, the chart wrote `clustered`, and nothing complained — the bug was
> only visible by unzipping the pptx and reading the grouping element, which is
> now a permanent regression test. "The chart renders" must mean "the chart's
> grouping is stacked", not "a chart appeared".
>
> Verified end-to-end with the cloud model: a data-centre brief (4.5% of global
> electricity, 25-35% annual growth, PUE 1.036) planned five chart slides and
> generated four real ones (line, bar, hbar, bar), all rendered correctly and
> vision-checked with `mimo-v2.5`.

### [x] Per-transport capability split — cloud is not hobbled by local limits
Every place a LOCAL-model limit (output caps, prompt conservatism, context
window) constrained the pipeline used to apply to the cloud transport too.
The cloud path now gets the full capability, split by transport rather than
one-size-fits-all:

- **Per-transport role overrides.** A role may declare `transports.cloud` (and
  optionally `transports.local`) in `config/models.yaml`; `applyTransport` in
  `src/ai/ollama.js` merges the block for whichever backend the role resolves
  to, replacing nested blocks wholesale. The cloud author gets a 24000-token
  output cap (the local 12000 kept) and a 240000-char research excerpt (the
  local 80000 kept) — a long cloud outline is no longer cut mid-JSON.
- **Length auto-bump.** A non-streamed completion that reports
  `done_reason=length` retries the same request with the cap doubled, up to a
  `num_predict_bump_ceiling` (default 64000). A runaway grammar still fails
  cleanly at the ceiling; a legitimate large output gets room. Streamed calls
  are exempt — tokens already delivered cannot be unsaid. The truncation
  error now states the effective cap and transport instead of asking the
  human to guess the role's `num_predict`. So the UI's "Retry planning" card
  now succeeds where it used to fail identically.
- **Cloud research is strictly deeper.** The research role's `research:` block
  sets the depth budget per transport: the cloud override runs more angle
  queries, higher source and read caps per query, more examiner-gap follow-ups,
  and more papers with the arXiv/Crossref upstream windows scaled to match.
  `excerptResearch` takes an explicit cap, resolved against the author's
  transport (`researchExcerptCap`), so a cloud author reads the deep notes.
  A verified cloud pass over one brief returned 79 sources across 56 domains
  with 10 papers (940 KB of notes).
- **Full-strength synthesis on cloud.** The writer prompt is tuned for small
  local models; when the author resolves to cloud, the planner, slide writer,
  density sweep, type swap and chat turns add a synthesis note demanding
  claim-first prose with evidence, real hooks in standfirsts, and figures from
  the notes — local keeps the conservative prompt. Grounding still runs
  afterwards either way.
- **The writer sees the field caps.** The full-strength prompt pushed the
  cloud writer past per-field schema caps (layers[].body ≤80, elements[].body
  ≤100) and overflowed slides became placeholders. The catalog now states
  every string's maxLength inside arrays and nested objects, so the model has
  the real budget.
- **The rest of the caps sweep.** Chat turns inherit the author transport's
  overrides through `runTurn` → `chatJSON`, so they are covered by the same
  `transports.cloud` block. The caps that deliberately do NOT get a cloud
  override are ones that exist for a reason other than a local-model limit:
  the critic's findings schema stays tiny because large grammars degrade
  constrained decoding (TRAPS), the report's paragraph caps are the
  depth/density contract (a user parameter, not a transport limit), and the
  outline's `purpose`/`maxSlides` bounds are structure the planner already
  works within.

> **Learned.** Three things were not obvious beforehand.
>
> Routing only routes the AUTHOR role by design, so "cloud research" is not a
> toggle — the research pass deepens when the research role itself is
> configured with a `provider:`. One-line override; the committed default stays
> local-first. The excerpt cap follows the author's transport (resolved by the
> same routing decision `chat()` makes) because the excerpt is read by the
> author, and capping it to the research role's transport would overflow a
> local author with a cloud research artefact.
>
> A verbose writer WILL overflow tight schema caps even when told to be
> specific — the fix is showing it the caps, not weakening the instruction.
> "Array of {label, body, items} (min 3, max 7)" hides that body is 80 chars;
> "layers[] body ≤80 chars" is actionable. The same plan went from 12/17 to
> 15/17 slides written after the caps entered the catalog.
>
> Grounding's normalize() stripped the decimal point and the commas, so a
> figure like "18.84 GW" could never match "18.84 gigawatts" in the notes and
> every decimal a cloud writer quoted flagged as fabricated. Keeping the dot
> and checking the comma-collapsed form made the guard trustworthy again — the
> synthesis pass only works if the numbers it is told to quote actually verify.
> The one honest residual: a derived figure (₹3.61 − ₹2.25 = ₹1.36) flags,
> because grounding cannot do arithmetic, only match text.

---

## 5. Reports

### [x] DOCX renderer
Template-donor approach: strip the body from the institutional `.docx`, keep
headers, footers, styles, watermark and media, inject generated content.

> **Learned.** Six things were not obvious beforehand.
>
> The `docx` package is generation-only — it cannot open or parse an existing
> `.docx` — so the donor approach needs real zip read/write. jszip (already a
> transitive dependency of docx) became the tool, and `word/document.xml` is
> rebuilt by string surgery: keep the donor's `<w:document>` opening tag and
> the body-level `<w:sectPr>` verbatim, replace only what sits between
> `<w:body>` and the sectPr. That sectPr carries the header/footer references
> and the page geometry; losing it loses the chrome. Every other part survives
> byte-for-byte, which is what makes the watermark and banner "free".
>
> A table cell whose `<w:pPr>` sits outside `<w:p>` is silently dropped by
> LibreOffice — the whole Table of Contents rendered as a bare heading for an
> entire pass. Cells must wrap `pPr` + run in `<w:p>`; the names/content tables
> had it right, only the TOC generator did not.
>
> The static TOC needs real page numbers, so the render is two-pass: first
> pass to a temp .docx, LibreOffice → PDF, pdftotext, find which page each
> numbered heading lands on, then rebuild with those numbers. The pass document
> must not live in the converter's outDir — `libreofficeToPdf` clears it.
>
> Page numbers are engine-dependent. The donor's own hand-typed TOC (4,4,4,5,
> 7,8,9,9) is stale against LibreOffice's pagination of the same file; the
> two-pass numbers are at least internally consistent with the render we ship.
> A heading the pass cannot find shows an em dash and a problem entry, never a
> wrong number.
>
> The cover is identity-driven (meta.yaml over config/identity.yaml), so a
> blank guide/subject/team leaves it sparse — that is content, not a rendering
> defect. With a full identity snapshot the cover is visually
> indistinguishable from the donor's, chrome included (vision-checked).
>
> LibreOffice renders Word's VML watermark from the header parts correctly, so
> "keep the donor's headers" genuinely beats rebuilding a watermark by hand.

Note the donor `.docx` lives in gitignored `reference/`, so the renderer must
fail with a clear message when it is absent rather than half-working — it does:
`resolveDonor` throws unless exactly one `.docx` is present in `reference/`.

Fixed section order (non-negotiable, this is what is graded):
Abstract → Acknowledgement → Introduction → Theoretical Background →
Application → Future Scope → Conclusion → References.

The renderer (`src/report.js`) emits exactly that order regardless of the
order the content file lists them in, numbering the present sections 1..N.
Sections with no content are skipped gracefully, never a bare heading.
Content is schema-validated `decks/<slug>/report.yaml` (sibling of deck.yaml,
so shared research feeds both). CLI `forge report <slug>`, API
`GET/PUT /api/decks/:slug/report` and `POST .../report/render`.

### [x] Standalone reports — no deck required
A report no longer needs a deck. `brief → research → report.yaml → .docx` runs
standalone: the fixed graded section order IS the structure, so no outline gate
applies, and the generator's `requirePlan: false` derives its plan from the
brief and research. The deck list shows report-only folders (`deck: false`) and
a Report view renders/downloads the `.docx`. CLI `forge report-new`, API
`POST /api/reports` (SSE).

### [x] Deck-from-report — the reverse flow
The companion direction: an existing `report.yaml` (and its shared research)
plans a deck outline, which routes through the ordinary outline gate and
`/generate` path — so the deck and report agree by construction. The report's
own sections become the planning brief (`reportBrief`). CLI
`forge deck-from-report <slug>`, API `POST /api/decks/:slug/report/deck` (SSE),
plus the Report view's "Generate companion deck" button. Verified end-to-end on
`decks/solar-water-pumping-for-irrigation` (a standalone report that gained a
rendered 18-slide deck through this flow).

> **Learned.** The cloud transport was the hidden cost of making the standalone
> report work at all: OpenAI-compatible `json_object` is not Ollama's grammar.
> The provider 400s unless the prompt contains the word "json", and even then
> only guarantees output parses — the section writer returned
> `{"introduction":[…]}` where the schema demanded `{"paragraphs":[…]}`. Both
> are fixed at the transport (`cloudMessages` prepends a message stating the
> schema verbatim), which is where the report generator failed, not in the
> report generator itself.

### [x] Shared research
One brief → one research pass → both deck and report. This is the actual
submission workflow: the same material is needed in both forms, and researching
twice wastes minutes and risks the two artefacts disagreeing on facts.

The orchestration is now complete. `forge report <slug> --generate` draws
`decks/<slug>/report.yaml` from the same `research/notes.md` and the same
approved `plan.yaml` the deck was built from (generator: `src/ai/report.js`,
`generateReport`). The existing outline gate is the human gate for both — the
report is never generated before the plan exists, and it renders only on the
explicit `forge report` step. The API mirrors the CLI with
`POST /api/decks/:slug/report/generate` (SSE, abort-on-disconnect).
`--depth full|brief` is remembered in `meta.yaml`. Verified end-to-end on
`decks/green-hydrogen-production-how-electrolysis-t-2`: one brief, three
explicit sources, one research pass, and a 21-slide deck plus a full-depth
8-section report that agree on spot-checked facts (1789, 1.23 V, 53 kWh/kg,
180 GW by 2030).

> **Learned.** Three things were not obvious beforehand.
>
> The research artefact is first-class but its size is unbounded — one pass
> returned 138 KB of notes, ~40K tokens against the author role's 32K window.
> Feeding that whole artefact into every model call overflowed context and
> the model collapsed to a one-token reply. The artefact stays whole on disk;
> the model sees a bounded excerpt (`src/ai/research.js`, `excerptResearch`).
> Without the cap, planning itself fails, which looks like a model problem and
> is a context problem.
>
> Supplied sources silently skipped research: `forge new <brief> --sources
> <url>` without `--research` produced a deck with no research/ dir, and the
> report generator then failed with "no research/notes.md" for a reason nothing
> explained. Sources now imply a research pass.
>
> "One brief generating both" does not need a second human gate. The outline
> gate already blocks rendering until a human approves; the report generator
> simply refuses to run without an approved `plan.yaml` and `research/notes.md`,
> so the seam stays a disk boundary like the deck's planning status.

### [x] Report content depth
Reports go deep where decks stay terse. Same content tree, two density budgets:
the deck gets a headline and three supporting sentences where the report gets
four paragraphs and a table. Depth is a parameter on the generator, not a
different generator.

The renderer was already depth-agnostic, so depth lives entirely in
`src/ai/report.js` as the per-section schema bounds and the writer prompt.
`--depth full|brief` (or the API body) selects the budget, remembered in
`meta.yaml`: full writes three-to-six paragraphs (target four) and a table
where one earns its place; brief writes a headline statement plus three short
supporting sentences and never a table — 8 KB vs 33 KB for the same report.
Both draw unchanged through `src/report.js`.

> **Learned.** Two constrained-decoding traps, both found by watching a real
> run fail. A string item with `maxLength: 2000` silently kills Ollama's
> grammar (1999 works) — no error, just unconstrained output that fails
> validation; full-depth paragraphs now cap at 1500, guarded by a test that
> walks every schema. A hard 240 cap on brief sentences truncated them mid-word
> and the pressure pushed the model into garbage characters (Chinese runs, a
> citation echo); 450 fits a complete sentence while staying visibly lighter.
> Brief depth also caps References at six entries, because a twelve-source list
> is not a brief report.

## 6. Full slide vocabulary

### [x] The complete 50-type vocabulary
Every type in the product plan's Part 1 now lives in the schema, the catalog
and the renderer — the six Tier-1 types shipped earlier plus the remaining
types in batches by family. The enum holds 75 types (the 16 pre-plan types, the
six Tier-1 additions, and the rest of the plan's families), each with its own
conditional schema block, a native pptxgenjs layout, a SlideEditor descriptor
and a demo deck that was rendered, rasterised and vision-checked with
`mimo-v2.5` before the batch shipped. The chart kind enum gained `scatter`,
`radar` and `stacked-bar`, and a cross-cutting `speaker_note` field draws a
note bar above the chrome footer on standard content slides.

Family batches (each committed and pushed with its own vision check):
1. **Foundation + List & Grid** — chapter, closing, numbered-list, checklist,
   feature-grid, grid-items, icon-list, stacked-list
2. **Data & Stats + charts** — kpi-dashboard, data-cards, progress-bars,
   ranking-list, metric-comparison, sparklines; scatter/radar/stacked-bar
3. **Comparison** — before-after, framework, matrix, scorecard, vs, side-by-side
4. **Process & Flow** — cycle, funnel, pipeline, dependencies,
   branching-flow, layered-architecture
5. **Timeline + Quote** — roadmap, journey, chronology, testimonial,
   pull-quote, epigraph
6. **Callout + Image + Table** — warning, tip, takeaway, image-grid,
   hero-image, split-screen, data-table, decision-matrix
7. **Diagram-ish** — diagram (vertical/horizontal/radial), pyramid, venn,
   hierarchy, concept-map
8. **Definitions + Team + Special** — glossary, faq, team-grid, attribution,
   contact, equation, bibliography, data-source; plus the speaker-note bar

> **Learned.** Eight things were not obvious beforehand.
>
> pptxgenjs scatters read their x coordinates from a synthetic first "X-Axis"
> series (`data[0].values` are the x positions, every other series supplies y).
> Feeding plain `{x, y}` objects wrote a scatter chart with zero series and an
> empty plot — verified by unzipping the pptx, never by eye.
>
> `tree.push({ children: [...].map(build) })` evaluates the children map
> BEFORE push runs, so a self-indexing tree builder appends grandchildren
> before their parent and every index desyncs — the hierarchy type rendered
> post-order and collapsed until the parent was pushed first.
>
> Rotated text wraps within the box's logical width before rotation. A narrow
> vertical box meant for a rotated axis label wraps the string mid-word; the
> box must be sized to the text's measured width, then rotated around its
> centre.
>
> The fitter's height budget is optimistic for stat digits: "99.9%" at 54pt
> "measured" one line and wrapped in LibreOffice, its `%` landing on the label
> below. `fitOneLine` (a width-based shrink with a pessimistic safety factor)
> now guards every stat value; it lives in `src/fit.js` and is the one-line
> guarantee the whole data family leans on.
>
> A vertical flow card needs ~0.75in for a readable title + body. Six cards
> cannot fit above the chrome footer at any readable size, so the TTB layout
> renders title-only at five or more steps — a tiny unreadable body is worse
> than none, and the plan's "cap TTB at 5" became "drop the body, keep the
> card".
>
> LibreOffice clears its outDir when converting, so an export that hands it the
> same directory as the freshly rendered pptx deletes its own input — the PDF
> export converts in a subdir and renames the result up.
>
> The `grid-items`, `ranking-list`, `faq` and other dense rows need a one-line
> fit or a real rendered line count, exactly like the Tier-1 lesson: every
> stacked element is either fit-scaled or reserves its measured lines.
>
> Demo decks live per batch (`decks/type-batch1..8`) so a regression re-render
> is one command per family, and the vocabulary test (`test/vocabulary.test.js`)
> validates every type's payload, rejects wrong shapes, and guards the
> `maxLength < 2000` grammar threshold.

### [x] Slide-vocabulary UI + editor
The inline editor gained descriptors for all 75 types, including composite
field editors for nested types (matrix axes, roadmap phases with items,
recursive hierarchy children, per-column data-table cells) and number/select/
boolean field kinds.

## 7. Part-2 features

The plan's F3–F20 shipped in a focused tranche (F1 grounding, F2 research
panel, F12 report viewer and the shell features were already done):

- **F3** outline drag-and-drop reorder (HTML5 drag over the plan rows)
- **F4** deck cloning (`POST /api/decks/:slug/clone`, `cloneDeck` in the
  pipeline, "Clone" button in the deck detail that opens the copy)
- **F5** slide templates (`templates/*.yaml` + `GET /api/templates` + the
  detail view's "+ Add slide" menu)
- **F6** vertical-flow capacity fix — title-only cards at 5+ steps, fit-scaled
  titles otherwise (was colliding with the chrome footer)
- **F7** keyboard shortcuts — Ctrl+K focus deck search, Ctrl+N new deck,
  Ctrl+S re-render, Ctrl+Z/Ctrl+Y undo/redo, Escape closes modals
- **F8** PDF + Markdown export (`src/export.js`, `--format pdf|markdown` on
  the render CLI, `POST /api/decks/:slug/export`, PDF/.md buttons in the UI)
- **F9** undo/redo in the deck editor — a 20-deep deck-state stack walked by
  Ctrl+Z/Ctrl+Y, saving and re-rendering like any mutation
- **F10** better empty states — the chat rail's first-run card with suggestion
  pills ("Add a stats slide about the key figures", …)
- **F11** sharing bundle — `POST /api/decks/:slug/bundle` zips the deck folder
  (content files + pptx) via jszip for download
- **F14** version history — timestamped `backups/deck.*.yaml` snapshots on
  every save, a Versions popover listing them with Restore
- **F15** canvas slide-builder (light) — a storyboard strip in the outline
  review highlights each slide as the SSE stream writes it. The full live
  per-slide rendering filmstrip remains future work (see Handoff).
- **F17** per-deck dark mode — `meta.yaml`'s `mode` is the render default, and
  the detail view toggles and remembers it
- **F18** generation error recovery — a per-slide retry with the catalog
  re-stated, then a placeholder bullets slide so a bad slide never leaves a gap
- **F19** full-text deck search — `POST /api/decks/search` greps deck.yaml;
  the sidebar's search merges content hits under the title filter
- **F20** report-as-deck hybrid — "Add as slide" per report section appends a
  bullets slide to the companion deck

Hosting-readiness (Part 3, deployment itself shelved by the user): stateful
directories (`decks`, `themes`, `brand`, `config`) and the plate cache are now
env-overridable (`FORGE_*`), the plate cache and Chrome binary were already
env-driven, and there are no secrets or machine paths in source.

Not built: **F16 i18n** (locale number formatting + RTL — design noted in
Handoff). **F13 image grounding** is now built — see `Image supply — auto, not
just upload` in section 9.

> **Learned.** The deck's PUT endpoint is the natural version-history seam:
> snapshot the current deck.yaml before every overwrite, so undo-per-turn (chat)
> and undo-per-session (F9) get a permanent sibling for free. And `readdir`
> with `{ recursive: true }` made the sharing bundle a five-line zip instead of
> a walk — worth remembering for any folder export.

### [x] Chat/deck UX fixes — the user review round
Four user-reported defects, each with a verified root cause:

- **Cross-tab chat desync.** Chats live in localStorage keyed by account, and
  no tab listened for the other tabs' writes, so a middle-clicked copy drifted.
  The shell now listens for the `storage` event on its chat key and reloads the
  list (keeping the active chat unless the other tab deleted it), so creating,
  editing and deleting in one tab is live in every other.
- **"New chat" stacking empty rows.** Repeated clicks minted a fresh thread each
  time. `newChat` now returns to the account's existing EMPTY chat of that kind
  (nothing sent, nothing produced) until a topic is actually sent. The Ctrl+N
  handler reads the list through a ref so its once-bound closure cannot miss the
  reuse.
- **Deck density showed "balanced" regardless of the briefing.** `createDeck`
  never wrote the density into meta.yaml, so the detail view's control fell
  back to balanced. Density now flows from the briefing (and a `--density` CLI
  flag) into meta at planning time; the sweep still overwrites it.
- **Structural slides counted against the per-member budget.** The outline
  schema capped TOTAL slides at max-slides, so 11 members × 1-per-person with 11
  max produced a plan with no title, dividers or closing — the structure was
  squeezed out by the cap. The budget now counts CONTENT slides only: the
  schema reserves headroom, `planDeck` post-processes every plan to open with a
  title, divide each content-bearing section and close, and trims content to the
  team-sized budget (N members × M each, capped by max-slides) so one-per-member
  hands every member exactly one slide.
- **Generation silently dropped plan slides.** A writer that emitted no usable
  append op (or threw — truncated JSON) filtered to an empty op list, applied as
  a no-op and vanished without a retry or placeholder, shrinking the promised
  count and stranding a member. The write loop now retries once, then writes a
  validating placeholder — a degraded slide beats a missing one, and a divider
  spec never degrades into a content slide.

Verified end-to-end through the UI with a real cloud generation: two-tab live
sync (create/rename/delete), repeated New-chat stays one empty row then a fresh
one after a topic, a dense deck opens with the Dense control, an 11-member ×
1-per-person × 11-max deck plans and generates title + 8 dividers + closing +
exactly 11 content slides with M1–M11 exactly once each, and a "make slide N
punchier" turn in the post-ready chat rewrites deck.yaml and refreshes the
thumbnails.

> **Learned.** Two not-obvious traps.
>
> The writer's "silent drop" failure mode hides behind validation: an empty op
> list passes `applyOps` as a no-op and the unchanged deck still validates, so a
> lost slide is indistinguishable from success. Success must be defined as "a
> NEW valid slide was appended", not "the deck is still valid".
>
> A placeholder that must validate is itself constrained by the schema: bullets
> requires two items (minItems 2) and a hard 60-char headline slice ships
> clipped mid-word on the rendered slide. The vision critic caught the clipping
> that no unit test could — the rendered PNG is the only real proof of a slide.

### [x] Product framing + entry flow — bulk by machine, polish by you
Two user instructions in one round: the product message was reframed to the
honest positioning, and the app's front door moved from a bare login to the
landing page.

- **Framing everywhere.** Every surface that describes the product now says
  "the app does the bulk — research, structure, draft content, render — you do
  the final touches: verify the facts, tune the words, make it yours", with
  "Bulk by machine, polish by you" as the short form. Updated the `#/home`
  hero/tagline/how-it-works/capability copy, the auth modal (the login screen's
  tagline moved here when the full-page LoginScreen was retired), the chat
  welcome + footer hint, README + LOCAL_SETUP taglines, the sidebar empty
  states and the report view's no-report hint.
- **Landing-first entry.** An unauthenticated visitor lands on `#/home` — the
  landing page is the front door, whatever the hash (an auth-gated deep link
  still redirects to it, and its hash survives so login can honour it). The
  landing carries the auth: a slim Log in / Sign up header bar, and the hero's
  "Start a chat" opens the register modal. Auth actions all open the same
  `AuthModal` (now with the registration-closed handling the old LoginScreen
  had). The full-page `LoginScreen.jsx` was deleted — its tagline and role were
  folded into the landing + modal.
- **New chat is the constant landing.** Post-login and post-register the app
  routes to a fresh New chat every time — reusing the account's empty thread,
  minting one when none exists — never the last route, never the decks list.
  Only an explicitly-opened artefact deep link (`#/deck/<slug>`,
  `#/report/…`, `#/research/…`) is honoured instead; a chat id in the URL is
  the last route, not a deep link, so it resets to a bare `#/chat`. Logout
  resets the hash to `#/home`, so the next login lands on New chat. This
  supersedes the earlier "reopen at last position" idea; the mid-session
  back/forward restore is untouched.

> **Learned.** Two not-obvious traps.
>
> "Always land on New chat" is a chats-effect concern, not a boot-effect
> concern. The boot effect that applied the hash on login had to stop being the
> place that decided the landing: a chat id left in the URL by a previous
> session is the "last route" the user explicitly rejected, so it must reset —
> but a deck/report/research slug is a genuine deep link that must survive.
> Distinguishing the two in the boot effect (honour only artefact slugs,
> replaceState everything else to a bare `#/chat`) is what makes "always New
> chat" and "deep links still open" both true.
>
> Registration never hands out a session (by design), so "register from the
> landing → New chat" is really register-then-log-in. The landing's register
> modal correctly lands on the login form after creating the account; the New
> chat routing kicks in on the actual login. The verify flow must do both
> steps.

### [x] Report button states — a shared write state, no double-render mid-write
"the Render .docx button comes even when the thing is loading saying 'Writing
section 8 of 8'." A report write (streaming server-side writer) and the report
render are independent long jobs, and the Render .docx button only knew about
the render's own busy state.

- **A shared report-write registry.** `lib/reportWrites.js` mirrors `runs.js`
  but is keyed by slug (the ReportView has no chat id): `begin/update/end` plus
  subscribe. The deck's ReportPanel `generate` registers the write and streams
  its status into it; the ReportView subscribes for its slug.
- **ReportView respects the write.** While a write for the slug is in flight,
  Render .docx is disabled with its spinner showing (during both write and
  render), the Download link is hidden, "Generate companion deck" and "Add as
  slide" are disabled, the write's status line shows with a Stop that aborts
  through the registry. A remounted ReportPanel re-adopts an in-flight write so
  navigation mid-write can't re-enable its buttons.
- **Download only after a render exists.** The Download report.docx link is
  gated on the render's `result`, confirmed absent before any render; it is
  also hidden while a write is in flight. The one-click "render and download"
  still works: renderDoc's synthetic-anchor click fires the browser download on
  completion (verified via CDP that a single click both renders and downloads).

> **Learned.** Two things were not obvious beforehand.
>
> The ReportView can be open for a slug whose report is being *rewritten* (a
> regenerate) — that is exactly the mid-write double-render the user hit. A
> per-component `busy` flag cannot see a write started elsewhere; only a
> module-level, slug-keyed registry that survives navigation can, and the
> ReportView must adopt it on mount, not just subscribe from then on — a write
> started before the view opened must be visible immediately.
>
> "Download only after render" is two rules, not one: gate the link on the
> render result (absent before any render) AND hide it during a write. The
> first alone would still offer a stale .docx while the report was being
> rewritten.

### [x] User-testing batch 2 — selection, coherence, placeholders, polish
The second user-testing round's findings, shipped in priority order:

- **Report bugs.** The ReportView's busy state is one shared state across the
  render and the report-write subscription (the write registry's `end()` now
  fires the terminal patch that clears it, so "Writing section N of M" can
  never leave a stuck "Rendering…"); the Download link derives from a server
  probe of `out/report.docx`, so reopening shows it without re-rendering. The
  renderer's doubled page breaks (cover → TOC → section 1) produced blank
  pages 2-3; exactly one break per boundary with no pageBreakBefore on section
  1, verified blank-free by rasterising a real report.
- **Chat slide-selection panel.** After a deck is ready a ~40% side panel shows
  every rendered slide; selecting one or many names them by index + content
  excerpt in the turn context, and the deck view's lightbox focus flows into
  the chat via a module-level `deckContext` store so "make THIS punchier"
  resolves to the slide the user was looking at. Per-slide punch-up and type
  swap work over the selected set.
- **Briefing reaches the planner verbatim.** Every answered briefing question
  (team, guide, academic, audience, emphasis, theme, density, branding, count)
  ships as an explicit "The user answered: …" block, and the planner is told to
  always produce title → intro → body → conclusion, whatever the brief says.
- **Coherence pass.** `src/ai/coherence.js` reviews the finished deck (after
  generation and after a sweep) for topical drift and data-without-a-point,
  rewrites flagged slides through `runTurn`, and re-grounds + re-trims the fix.
  The writer prompts carry the framing rule ("if a researched fact doesn't
  serve THIS deck's argument, don't use it"). Verified on the soft-skills deck:
  the flight-attendant chart became "The Face Is Read Before a Word Is Spoken".
- **Placeholder gate.** `src/placeholders.js` recognises placeholder slides by
  marker text; the render gate refuses a deck that still carries one, the
  problems list flags them, and the deck view shows a per-slide Regenerate
  panel + card badges. Existing placeholder decks were swept via cloud turns.
- **Content floor + guidance.** List types now require 4 items minimum (the
  schema floor the trim pass can no longer cut below), and every type carries a
  "use when" line in the catalog so selection is grounded in intent, not names.
- **Auth + shell.** Split-screen sign-up/login with one strong landing CTA;
  logout moved to a bottom-left profile chip opening a centred identity/cloud
  modal behind a shared confirm; slash commands (/theme, /density, /slides,
  /papers, /report, /help) parsed before the turn; per-step SSE telemetry for
  every long action; an auto-growing composer; neutral theme cards; hosted
  model auto-fetch from `{baseURL}/models`.

> **Learned.** The coherence failure was a FRAMING failure, not a data failure
> — the flight-attendant stats were genuinely grounded, so grounding could not
> catch them. Coherence needs a different check than grounding: not "is the
> fact true" but "does this slide earn its place in THIS deck". That is a
> reading-comprehension call, so it is a model review with the critic's small
> schema, and the fix instruction must name the exact reframe or the rewrite
> drifts again.
>
> A placeholder's worst property is that it VALIDATES. "Details in the full
> briefing." passed every schema check and looked deliberate on the slide, so
> no validator could flag it — the marker had to become recognisable text plus
> a gate at the one place a deck ships (the render), plus a visible
> regenerate affordance. Detection by marker text, not by a flag field, is what
> let old decks be swept: their placeholders carry the historical phrasing.
>
> "Busy" across two subsystems (render + write) needs one shared terminal
> event. The write registry's `end()` used to delete the store entry without
> notifying subscribers, so a ReportView watching a write never learned it
> finished and stayed disabled with a stuck status. Firing `{finished:true}`
> before the delete is the whole fix; the UI unify follows from it.
>
> Raising the bullets floor in the SCHEMA (minItems 2→4) is what stopped the
> trim pass over-cutting — the trim drops to minItems, so a 2-item floor was a
> licence to ship two bullets. The floor in the writer's budget prompt alone
> was advisory; the schema makes it a hard contract the writer and the trim
> both respect.

### [x] Upload-only research mode — the user's file is the source of truth
The user's own document as the sole content source, with search turned off
entirely. The briefing's research question is now a three-way choice — Web
search (default) | My uploaded file (no search) | No research — and the
upload path is a new seam, not a fork:

- **`src/ai/upload.js`** ingests a document (md/txt read directly with a
  binary sniff; docx/pdf via LibreOffice headless to text) into the markdown
  that becomes `research/notes.md`, stages it by token (`config/uploads/`,
  gitignored, swept after 48h) so a large file never round-trips through the
  browser or localStorage, and resolves the token at planning. Size (25 MB)
  and word (60k) caps reject before anything is staged.
- **The pipeline skips the web pass entirely** when `researchSource: "upload"`:
  no SearXNG, no arXiv/Crossref, no Jina. `createDeck` and `createReport` both
  write the file verbatim to notes.md and a `kind: "user-provided"` source
  into sources.json, so grounding is strict fidelity against exactly what the
  user gave. Legacy callers keep their meaning: `research`/`papers`/`sources`
  still select the web mode.
- **The whole surface rides the existing contract.** The file is editable in
  the Research panel before generating (notes.md was always editable); the
  report-from-deck path reads the same notes; grounding's flagged-claim line
  names "your uploaded file" instead of "research/notes.md" so the fidelity
  contract is explicit. CLI: `forge new/report-new <brief> --upload <file>`.
- **Verified behaviourally.** Uploaded md and docx both: plan → deck → report
  with zero research web calls (proved by pointing SEARXNG_URL at a dead port
  and by notes.md being byte-identical to the file with no URLs in sources).
  Real file figures (42,000 crore, 7.5 kW, 4.2 ₹/unit, 60% subsidy, 30.8 lakh,
  9 bn L) pass grounding; derived numbers the file never states (6.8−4.2 = 2.6,
  4 t × 30.8 lakh = 12.3 Mt) are flagged. Empty/binary/huge/unsupported uploads
  and the unauthenticated case all reject cleanly; a docx carrying an image
  converts with text preserved.

> **Learned.** "The file is the source of truth" fell out of existing machinery
> almost for free — the whole pipeline already treats notes.md as the ground
> truth and the user already owns it. The new work was the intake (convert +
> stage + resolve), not the research: making notes.md the file meant zero
> changes to planning, writing or grounding. Two things the seam had to get
> right: the strict-fidelity message in grounding (naming the user's file makes
> the contract visible in the slide notes), and the three-way briefing choice
> replacing a boolean (a file-less "upload" choice would have silently planned
> without research — the card's Finish button stays disabled until a file is
> attached).
>
> The self-audit that followed shipped three fixes that had nothing to do with
> uploads: a ReferenceError that made every generation's SSE result frame fail
> (`r.problems` where no `r` existed — decks were written and rendered, then
> the frame died), a swallowed body-parser 413 that turned oversized uploads
> into a false "the file is empty" 200, and the framework layout's connector
> hairlines starting at the ellipse centre and running through the concept
> title. See TRAPS for the reusable versions.

### [x] Deck-quality round 3 — no stranded members, 75-type audit
The user-testing round's five findings. Two were design confirmations (the
first section divider after the title is intended; the "no connection" feel
was the stranded member plus thin sections, not a separate defect). Two were
real work:

- **The plan can now only SHRINK a deck — the thin-outline bug.** `planDeck`
  trimmed content to the budget but had no way to GROW a plan that came up
  short. An 11-member team with slides-per-member 1 planned 10 content slides
  (8 sections, one slide each) and the deck jumped from the 10th member's
  takeaway straight to the closing — Dhwani presented nothing. `mintContentSlides`
  now enforces the content-count contract: at least N × M content slides when
  the briefing fixes M per member, at least one per member when it does not.
  The deficit is minted into the trailing content-bearing sections (bounded by
  the same contentCap the trim enforces) before `ensureStructuralSlides` runs.
  Verified end-to-end on a real cloud generation: 11 members → title + 8
  dividers + exactly 11 content slides + closing, every member once, Dhwani on
  slide 20.
- **The 75-type layout audit.** Every type was rendered from the specimen deck
  in three themes (warm-humanist, swiss-international, dark-neon), rasterised,
  and read by `mimo-v2.5` for density, zoning and text fit. The verdict list
  (75 rows: OK / fixed) is committed as `docs/history/slide-type-audit.md`; the pass
  itself is reproducible via `tools/slideqa.mjs` (per-type PNGs + labelled
  contact sheets + the renderer's own problems). **Ten layouts were genuinely
  broken** and reworked: vertical `flow` was six thin full-width stripes with
  bodies dropped (now a numbered spine — chip on a central rail, title and
  body flowing right, bodies rendered whenever a row holds a title plus one
  line at the floor); `timeline`, `pipeline` and `funnel` hugged the heading
  and left the lower half empty (each now centres its block); `cycle` sat in
  the lower 60% (the ring starts below the heading); `dependencies` drew edges
  on top of nodes so Enrichment→Alerts slashed across Storage (edges draw
  behind the boxes, and layers order by their dependencies' barycentre —
  `diagram` got the same ordering); `concept-map` leaf labels shrank to ~8pt
  and collided (leaves are now pills sized to their own measured text, fanned
  so footprints never overlap); `matrix` rotated y-axis labels wrapped
  ("Impact" became Imp/act — the box was measured on the untransformed string);
  `contact` pinned a small card below the heading (the card now spans the
  content width, heading-to-footer). **Twenty-six types were sound layouts the
  writer was under-filling** — a new `TYPE_BUDGETS` map in `src/ai/catalog.js`
  tells the writer how much each layout invites (4 stats on the four-up grid,
  5-8 rows on a full-width table, a body per framework element), so the model
  fills what the layout is built to hold.

> **Learned.** Three things were not obvious beforehand.
>
> The budget is a two-way door. The trim exists because a model overshoots;
> the mint exists because it undershoots — a thin outline (fewer sections than
> people, one slide per part) is the same failure as a fat one, and a planner
> that can only shrink ships stranded members. The content-count contract must
> be enforced in the plan, not at distribution: `distributePresenters` balances
> what EXISTS but cannot conjure a missing slide.
>
> "Richer content" is a catalog concern, not a layout concern. A half-empty
> slide is usually the writer filling the schema minimum, and the honest fix is
> telling the model what the layout invites (the catalog rides every writer
> prompt), not rewriting the drawing code. The audit's verdict split — 10
> layouts reworked, 26 budgets enriched — is the proof: most "sparse" flags
> were content, most "broken" flags were zoning.
>
> A vertical flow's body capacity is "title plus one line at the floor", not a
> fixed step count. The old full-width cards needed ~0.75in per row and dropped
> bodies at five steps; the spine spans the full width, so a line is cheap and
> six short-body steps fit. The same change turned a capacity bug into a
> content question, which is where it belongs.

### [x] Deck-quality round 4 — the speaker script, geometry honesty, a calmer action row
The user-testing round's four findings. One was a UI defect with a found root
cause, one was a new feature the user described in their own words, one was a
design rule that grew out of "the ups and downs mean nothing", and one was
"the top row is confusing" with a concrete spec.

- **The lightbox scroll jump.** Clicking a slide while scrolled down opened the
  lightbox above the visible area and scrolled the page toward the top (CDP
  measured main.scrollTop falling 1773 → 628). Root cause: `main`'s `view-in`
  animation used fill-mode `both`, which retains the animated `transform`
  (even the identity matrix) after it finishes — and any transform on a scroll
  container makes it a containing block for `position: fixed` descendants. The
  overlays (lightbox, editors, swap gallery) mount inside `main`, so they
  positioned against scrolled `main` instead of the viewport. `backwards`
  fills only during the animation; afterwards the computed transform is `none`
  and fixed overlays return to the viewport. Verified: scroll to the last
  slide, click, scrollTop unchanged, overlay covers the exact viewport.
- **The speaker-script generator.** "Make a proper script too, at the end if
  the user wants, so if the person is unable to tell from the ppt the
  connection, the script fills in the gaps." `src/ai/script.js` writes
  decks/<slug>/script.md — one small-grammar call per slide producing 60–90
  seconds of spoken prose in the presenter's voice, bridging the slide's
  bullets to the deck's argument and naming the "so what" the coherence pass
  only implies. It is a button, never automatic: Export's "Speaker script"
  item and a deck-detail Script panel both generate on demand, and a per-slide
  Regenerate rewrites just that slide's words after an edit. Per-slide blocks
  are delimited by invisible `<!-- slide:N -->` markers so a regen replaces
  exactly its own block; the file is rebuilt from deck order, so a deleted
  slide drops its block. CLI `forge script <slug> [--slide N]`, API
  GET/POST `/api/decks/:slug/script` (SSE), download title-named via the
  existing route (now with a deck-root fallback), bundled in the .zip.
- **Geometry honesty — a shape may only look like a measurement when it is
  one.** The journey layout placed points by qualitative `sentiment` and drew
  a sawtooth, so the ups and downs implied magnitudes the content never
  stated; the funnel's bars narrowed index-linearly regardless of any value.
  The rule now: journey stages carry an optional numeric `value` — every
  stage valued draws a real line (each value captioned), any unvalued stage
  renders a flat milestone rail (sentiment colours nodes categorically, never
  position); the funnel's taper comes from real numbers only when every stage
  carries one, otherwise equal-width steps. Qualitative types keep their
  designed treatments — rails, flows, pyramids, venn, hierarchies stay
  beautiful and clearly illustrative, never metric-looking. Grounding now
  walks numbers as claims (a chart value missing from the research flags like
  any fabricated figure; the one structural integer field, `depends_on`,
  stays excluded), and the research view lists every figure the deck's data
  slides claim so the cross-check happens before presenting. The slide editor
  gained real data editors for chart (kind/categories/series values) and
  journey (per-stage value), so flattening a journey or fixing a chart figure
  is a hand edit, not a chat turn.
- **The deck-detail action row.** Five questions in one row ("why render if
  it's rendered", "how is re-sweep different from render", "how is the pptx
  different from export", "what is all this in Export", "why does the report
  panel have its own render/download") answered by construction: Render is
  disabled "Up to date" until deck.yaml (or the theme/style/mode override)
  changes, with an accent dot when a render is pending; Re-sweep enables only
  when the chosen density differs from the density the content was last
  written at; Export holds exactly PDF / Markdown / Bundle / Speaker script;
  clone/versions/dark-mode move behind an ellipsis menu; and the report panel
  has one action — "Generate report" / "Generate / Update report" — that
  writes, renders and downloads the .docx in one click, the separate
  "Render .docx" step gone.

> **Learned.** Five things were not obvious beforehand.
>
> A retained transform — even the identity matrix — on a scroll container is
> a real containing block for fixed descendants, not a theoretical one.
> `animation-fill-mode: both` on a view-transition keyframe that animates
> `transform` is exactly the trap: the element ends up holding the identity
> transform, and every `position: fixed` modal inside it silently stops being
> viewport-relative. `backwards` is the right fill for a one-shot entrance
> animation; `both` is for a state you actually want to persist.
>
> The speaker script is the coherence pass's natural downstream: coherence
> asks "is there a 'so what' the presenter can voice" and the script is where
> that voice lives. The prompt's job is to say what the slide does NOT carry —
> write in the presenter's voice, never read the slide, voice the connection
> the bullets only point at, ground every figure in the notes. A per-slide
> model call stays on the small-grammar rule, and 1999 chars is comfortably
> enough for 180–250 spoken words.
>
> A journey with sentiment but no values is not "a journey with missing
> values" — it is a qualitative journey, and the honest layout is a flat
> rail with categorically-coloured nodes, not a degraded chart. The user's
> framing made the distinction sharp: non-numeric decks SHOULD look designed,
> they just must not fake measurement. That is why sentiment colours nodes
> and never positions them.
>
> "The graphs are reflective of real numbers?" is a cross-check the user
> wants to do BEFORE presenting, so it needs a surface, not a rule: the
> research view now lists every figure the deck's data slides claim as plain
> mono chips against the source table. Grounding's part was one line — treat
> numbers like any other claim — and the one structural exception (integer
> dependency indices) is the only reason the walker needed to know a field
> name at all.
>
> Dirty state for Render has a server half and a client half: deck.yaml vs
> deck.pptx mtimes are the disk truth, but theme/style/mode changes never
> touch deck.yaml, so the UI must flip the flag itself. And "re-sweep was
> clickable when nothing changed" had a one-line fix — gate it on the chosen
> density differing from the density the content was last written at — which
> is also the honest definition of what the button does.

### [x] Settings redesign — the profile modal is the settings surface

The user's request: "what we have for identity changes to something a person
can make and keep and SAVE PRESETS even without making a new chat." Identity
split into what stays long-term and what changes per submission:

- **Settings = one surface.** The profile-chip modal (bottom-left) IS Settings
  now, not a read-only identity card with an "Edit in Identity" dead-end door.
  Three sections: **Account** (the person, cloud status + model count + key
  management + routing, logout behind the shared confirm), **Saved formats**
  (presets: full create/edit/delete WITHOUT a chat — fields name, team with
  presents, slides per member, max slides, density, theme, branding — with the
  same "Save as preset…" still offered from the briefing summary), and
  **Identity** (ONLY the long-term facts — institution name/short/department/
  university and guide name/designation — edited inline in the modal, plus the
  brand-marks upload kept). The old `views/Identity.jsx` is deleted; the
  sidebar's Identity row becomes a Settings shortcut that opens the same modal,
  and the `#/identity` route is removed (an old hash resolves to chat).
- **The briefing's preset contract narrowed.** "Use a saved format?" still
  lists the user's presets — now via a module-level store (`lib/presets.js`)
  shared with Settings, so a format created in the modal is live in the chat
  without a reload. A preset fixes team, maxSlides (new), slidesPerMember,
  density, theme, branding — and NO longer guide or academic. The guide comes
  from identity (a long-term fact); subject/year/semester/exam-type/team are
  per-submission, asked in the chat, and frozen into each deck's meta.yaml as
  before. "Remember as defaults" is gone: it wrote team/academic back into
  identity, which is exactly the coupling the redesign removes.
- **Migration — briefing-only, not a seeded default preset.** The simpler of
  the two options: existing `config/identity.yaml` keeps institution + guide,
  and any old team/academic/guide defaults in it are dropped the next time
  identity is saved from Settings (the save writes only the long-term fields).
  Old preset files carrying `guide`/`academic` migrate on read — `listPresets`
  sanitizes stored items to the new key set, no separate step.

> **Learned.** Three things were not obvious beforehand.
>
> A settings surface that lives in a modal needs a shared presets store, not
> per-component fetches. The chat and Settings both render the preset list; if
> each fetched once on mount, a format created in Settings would be invisible
> to an already-open briefing until a reload. A tiny pub/sub cache (the
> `modelMode` pattern) lets Settings write through it and the chat subscribe,
> so the "Use a saved format?" list is live by construction. The api layer
> was already there — `lib/presets.js` is pure view-state plumbing.
>
> Deleting the Identity VIEW had to preserve the cloud key manager and the
> brand upload, or both silently lost their only UI. The spec listed "cloud
> status + model count" for Account and institution/guide for Identity, but
> the old view's Cloud section (key save/test/remove/routing) and Brand
> section are real features the header's CLOUD button and the renderer depend
> on. The modal keeps them — cloud management under Account, brand marks under
> Identity — rather than shipping a regression hidden by "the modal is the
> surface now".
>
> The briefing walk's skip logic needed maxSlides added to `PRESET_KEYS`, and
> nothing else. The preset question, the skip, the change-to-unskip and the
> echo all already keyed off that constant; growing it was the entire briefing
> change. The per-submission fields were never in `PRESET_KEYS` (guide and
> academic were only ever pre-fills), so removing them from the preset payload
> left the walk order untouched.

Verified end-to-end in headless Chrome (CDP): a preset created entirely in
Settings (no chat) appears in a fresh chat's "Use a saved format?", picking it
pre-fills the team and skips the fixed questions to land on the title; the
Identity section shows only institution/guide and saves them to
config/identity.yaml (old per-submission fields absent); the briefing list
picks up a Settings-created preset without reload. `mimo-v2.5` confirmed all
four surfaces render clean (settings modal, preset list, post-pick thread,
identity panel). 316 tests pass.

### [x] Save-as-preset dropped the team — TeamCard never synced in embedded mode

Saving a briefing as a preset from the summary card stored an empty team even
though members were visible on screen. The payload path was innocent:
`presetPayload`, the server's `presetBody` and `src/presets.js` all carry
`team` through, and a team round-trips cleanly. The break was one layer up in
`components/ChatPanels.jsx`: `TeamCard` only called `onNext` behind its Next
button, which renders solely when `!embedded` — but the briefing forms always
render it with `embedded: true`. Every other card pushes edits up in embedded
mode (pickers call `onNext` immediately, text cards commit on blur); the team
grid was the only one whose edits stayed in local component state, so
`chat.briefing.team` was still `{ label: "", members: [] }` at save time.

- `TeamCard` now syncs every mutation (edit, add, remove, label) to the
  parent when embedded, so the briefing — and Save-as-preset downstream of
  it — always sees the members. Unnamed rows stay local-only, matching the
  old Next-button semantics that filtered them on commit. The non-embedded
  path is unchanged. Inputs stay controlled by local state, so parent
  re-renders never disturb typing or focus.
- The helper copy ("nobody is saved until you press Next") was wrong in the
  only mode that exists and now says edits save as you type when embedded.

> **Learned.** An `embedded` flag that changes a card from stepped to
> live-saving must also change its commit path, or the card becomes
> write-only local state with no signal that anything is lost — the form
> looks finished and the save silently stores the initial value. Audit rule
> going forward: every briefing card rendered with `embedded: true` needs an
> `onNext` call on every mutation path, not just on blur or a button that
> the embedded layout never shows.

Verified with the preset/briefing/chats suites (30 pass), an esbuild
transform of the edited JSX, and a node round-trip of
`presetPayload → savePreset → listPresets → briefingFromPreset` carrying two
members with rolls and presenting flags intact.

### [x] Briefing scroll yank + parts explainer

Two small briefing complaints, one commit each. Typing in a form field at the
top of the thread yanked the viewport to the bottom mid-word: the auto-scroll
effect depended on the whole `chat` object, so every keystroke synced into
the briefing re-scrolled to `scrollHeight`. It now follows only when the
reader is already near the bottom (< 160px), which preserves following during
generation and leaves the viewport alone while filling forms. Separately, the
parts picker never said what a part IS — its hint now states each part
becomes a named section in the outline, owned by one presenter, with Auto
matching the presenting team.

> **Learned.** A scroll effect keyed on the whole chat object is correct only
> while the thread grows downward on its own. The moment embedded cards sync
> per keystroke (the TeamCard fix above), every keystroke is a "new" chat and
> the follow logic becomes a yank. The near-bottom guard is the standard fix
> and should have gone in with the per-keystroke sync.

Verified with the briefing/chats/presets suites (30 pass) and an esbuild
transform of both edited views.

### [x] Trailing-space member names broke owner matching + parts-cap honesty

An 11-member test deck surfaced two small defects. A member typed as
"mausam " (trailing space) silently unmatched its part owner: the pipeline
trims names when assigning owners, but the plan-review owner dropdown matched
against raw names, so part 06 rendered its owner as "auto" even though the
stored owner was correct. Member names (and the group label) are now trimmed
everywhere they enter the briefing — the team grid's live sync and the
Settings format editor — and the owner dropdown matches on trimmed names, so
already-stored untrimmed data displays correctly too. Separately, the new
parts-picker hint said Auto "matches the presenting team" with no mention
that parts hard-cap at 8; it now says "up to 8 parts".

> **Learned.** Trimming on only one side of a match is a latent mismatch: the
> pipeline trimmed owners while the UI matched raw names, and neither side
> looked wrong in isolation. Canonicalise at entry (both editors) AND match
> defensively at display (the dropdown), since stored data predates any fix.

Verified with the briefing/chats/presets suites (30 pass) and an esbuild
transform of both edited views, against the real test deck's
`meta.yaml`/`plan.yaml` (8 trimmed owners intact, 11 content slides as the
per-member math requires).

### [x] No ceilings — part and slide-count caps removed

The user's call after the 11-member deck clamped to 8 parts: no built-in
ceilings anywhere in the sizing path. `MAX_SUBTOPICS` is gone —
`clampSubtopics` keeps only the floor (at least one part), `targetSections`
keeps only its floor (at least 3), and the per-call model-schema bounds are
set to the requested count (`subtopicSchema(want)`, outline `sectionCap`
always passed explicitly, no default). The UI follows: custom part counts and
slide counts take any number, the outline gate adds parts freely. An 11-member
team on Auto now plans 11 parts with 11 owners, which also resolves the
stranding question below it — every member owns a part by construction, so no
co-presenting fallback was needed.

Deliberately kept: floors (≥1 part, ≥3 slides, ≥3 default sections — a deck
below those is not a deck), and the Auto-tier `FORGE_AUTO_MAX_SLIDES_PER_DECK`
budget gate in `src/limits.js`, which is operator-money protection tunable via
env, not a product ceiling. Slide presets (0/8/12/16/20) and part presets
(Auto/3/4/5/6/8) stay as quick picks; the custom fields beside them are now
unbounded.

> **Learned.** The cap was load-bearing in exactly one place — the model JSON
> schema needs a concrete `maxItems` per call — and the fix is to derive it
> from the ask instead of a constant. Everything else (clamps, input maxes,
> add-guards, prompt prose saying "three to eight") was convention stacked on
> that one requirement. Removing a cap means tracing it to every layer:
> constant, clamp, schema, prompt text, UI input, UI guard, tests, and the
> architecture doc all named 8.

Verified with the full suite (851 tests, 850 pass — the one failure is the
pre-existing env-dependent `byok-budget` assertion, failing identically on
clean main) and an esbuild transform of the edited view.

### [x] Gateway-down end-to-end: local 11-member deck verifies refs + footers

With the TCET gateway returning Cloudflare 502s, the test deck was generated
on the local model instead — same plan, team, density and per-member count.
Two findings. First, an all-placeholder run crashed finalize with a bare
ENOENT and zero diagnostics after burning 40+ calls; `writeDeckContent` now
throws the per-slide reasons immediately (`d91eecc`). Second, `FORGE_HOSTED=0`
does not steer off the gateway (routing default is still Auto) and
`config/hosted.json` overrides the env flag entirely, so local required both
`--model` and a temporary hosted.json flip (restored after). Verified on the
real output (22 slides, rasterised and read): references slide sits before
closing with per-source "used on slides N, M" attribution, presenter footers
carry owner names including the previously-trailing-space "mausam", and the
title slide lists all 11 members plus guide.

> **Learned.** A silent total failure is the most expensive kind: 42 model
> calls burned with the reasons discarded, then a crash in an unrelated
> stage. Any stage that can produce nothing must say so with its receipts
> before the pipeline advances. Also: env flags that a config file silently
> overrides are dead flags — `FORGE_HOSTED=0` read like an escape hatch and
> was not one.

### [x] Presents-on-by-default, references explained, outline regrouped by part

Three briefing questions from the same testing session. New team members now
default to presenting in all three editors (briefing grid, Settings format
editor, free-text add) — the old default-off contradicted the pipeline, which
already treats "nobody flagged" as "everybody presents". Second was a
no-change explanation: the references slide exists and inserts at finalize
from cited research pages — the test deck ran with research off, so there
was nothing to cite. Third corrected course mid-stream: the parts-count
question was first deleted as a duplicate control, but the actual complaint
was the plan review showing parts as a separate list above the slides — so
the question was restored and the outline card regrouped instead, each part
now heading its own slides with per-part slide counts and per-part add.

> **Learned.** "Shouldn't be shown as a separate thing" described the review
> layout, not the briefing — deleting the question removed the only upfront
> control while leaving the real duplication (two lists, one talk) untouched.
> When a complaint names a shape ("separate thing"), fix the shape before
> removing the control.

## 8. Generation robustness — resumable runs, honest fit, and the slide-quality rules

Four queued items from the 2026-08-16 HPC-deck review (handoff A/B/C/E) plus the
E1–E4 slide-quality rules. All shipped in one batch; each has its own commit.

### [x] JSON-parse tolerance for model output (handoff A)

The cloud transport's `json_object` guarantee is "parses", never "matches the
schema", and the model still wraps output in fences or leaves a trailing comma.
The old `extractJSON` tried only the first brace and gave up after one failed
balanced scan, so visibly-correct ops JSON threw "Model did not return JSON".

- `salvageJSON` (ollama.js) now strips every fence (any language tag), tries
  every plausible `{`/`[` start position — so leading prose containing a brace
  cannot mask the real document — repairs trailing commas, and returns an
  `attempts` log the error message shows, so a failure is diagnosable.
- `MAX_REPAIR` is per-transport: the cheap cloud retry loop gets 4 rounds, the
  slow local grammar path keeps 2.
- Guarded by `test/json-salvage.test.js` (fences, upper-case tags, trailing
  prose, brace-bearing prose, trailing-comma repair, attempt logging).

> **Learned.** The failure the user saw was *not* a JSON-parse failure of a
> well-formed document — the model had emitted a genuinely malformed response
> and the parse correctly refused it. Hardening the salvager is still right
> (fences/trailing commas happen), but the bigger win was making the error
> name its attempts, so "did not return JSON" stops being a black box. The
> first-300-chars in the old error made the output *look* valid and the parse
> look broken.

### [x] Resumable generation — the "refresh restarted from slide 1" fix (handoff B + C)

A dropped SSE connection used to abort the pipeline (abort-on-disconnect), so a
reload killed the run mid-write, left `meta.status` "planned", and the only
offered action was a fresh generation from slide 1.

- **Write half / finalize half.** `generateFromPlan` split into
  `writeDeckContent` (checkpoints deck.yaml per slide, persists the approved
  outline to plan.yaml *first*, writes `.run.json`, sets `meta.status`
  "writing") and `finalizeDeck` (grounding + field-length + trim + coherence +
  render, flips to "ready", clears the checkpoint). Both are standalone, so
  resume and finalize re-enter only the needed stage.
- **Server runs survive the socket.** The generate endpoint tracks runs by slug
  in an in-memory registry; a client disconnect no longer aborts. A reconnect
  (or a second approve) attaches to the SAME run and streams its events —
  dedupe instead of restart. Stop is the one explicit abort (`POST
  /generate/stop`), and the checkpoint survives it.
- **The UI offers the honest three.** `GET /api/decks/:slug` folds the registry
  over the on-disk checkpoint and reports `{active, written, total,
  resumable, needsFinalize}`. ChatView and DeckDetail render a run banner:
  watch a live run, resume a partial one, or finalize a complete-but-unfinalised
  deck ("the deck is N/M written — finalize it" instead of a silent re-run or a
  stuck Working…). ChatView auto-reconnects to a live run on reload.
- CLI: `generate --resume` and a new `finalize` command.
- Guarded by `test/resume.test.js` (abort leaves a checkpoint, resume continues
  from it, only the remaining slides re-run the writer) and the live finalize
  run against the HPC deck.

> **Learned.** The abort-on-disconnect instinct is backwards for generation:
> dropping the socket is the *common* case (reload, tab switch), and killing a
> long model pipeline for it destroys work the deck.yaml checkpoint had already
> secured. The SSE socket is a status channel, not the run's life support —
> hold the run in a registry, re-attach the socket on reconnect. And "status
> planned + complete deck.yaml on disk" is a real state a user can land in
> (the run died between the last slide and finalize); the watchdog that offers
> finalize is what makes it recoverable rather than a confused re-run.

### [x] Empty charts must never ship (handoff E1)

Slide 16 of the HPC deck was an honest-but-unpresentable `chart` with
`values: []` and a standfirst saying so. Fixed three ways, so it is
unrepresentable at every entry point:

- **Negative steering.** `dataAffinityNote` now speaks for the no-numbers case
  too: "fewer than 2 numeric facts — do NOT choose chart; present the material
  with framework/cards/compare/flow". Previously it returned null below the
  threshold, i.e. said nothing.
- **Planner coercion.** `planDeck` coerces any proposed `chart` to `cards`
  when the research carries < 2 numeric facts, before the outline is shown.
- **Schema backstop.** `chart.series[].values` and `categories` now require
  `minItems: 1`, so an empty chart fails validation and the render gate
  refuses it (verified: the HPC deck's render was refused until slide 16
  became a cards slide).

Guarded by `test/chart.test.js` (validation rejects empty values/categories,
planDeck coerces below the threshold and keeps charts above it). Cloud planner
tests: a no-numbers brief produced zero chart types, a data-rich one produced
four.

> **Learned.** The writer was being honest and the validator was silent — the
> empty chart validated fine. "Honest but un-presentable" is a *category* of
> failure the schema must make unrepresentable, not a behaviour to discourage
> in the prompt. The steering is the first line; the schema minItems is the
> one that actually refuses to render.

### [x] No mid-sentence ellipsis — rewrite, don't cut (handoff E2)

Slides 6/10/11 shipped "MPI ranks own NUMA domains, OpenMP…" and "(DAG) the…":
the writer overfilled fields, the deterministic trim cut at a word boundary and
appended "…". Two fixes, and the trim can no longer produce the defect:

- **The FIELD-LENGTH pass** (`src/ai/fieldlength.js`), run in finalize and
  after a density sweep, *before* the trim: renders to find floor-flagged
  slides, walks each slide's fields against their per-field schema caps
  (`test/fieldlength.test.js` asserts the catalog states caps per field —
  framework concept.body ≤ 120, flow step body ≤ 120 — not just per type), and
  sends a scoped model call per slide: "rewrite each flagged field as one
  complete sentence ≤ its cap — no ellipsis". Two attempts; only what it cannot
  fix reaches the trim.
- **Sentence-boundary-only trimming.** `shortenString` now cuts only at a real
  sentence end (`. ? ! ;`) inside the window; with no sentence boundary
  reachable it returns null and the fitter's floor flag reports the slide
  instead. "The…" is no longer producible by the trim, whatever the writer did.

Verified on the HPC deck: finalize turned every "…" field into a complete
sentence; the re-render has no ellipsis anywhere.

> **Learned.** The trim was the second offender, not the writer alone: the
> field-length rewrite *succeeded* and then the trim re-cut the repaired text
> to "…" because the layout still could not hold it. Repairing upstream while
> the last-resort cutter still produces the banned artifact fixes nothing. The
> floor flag ("would need Xpt") is the honest fallback and is exactly right to
> keep — a flag is preferable to a fragment.
>
> The rewrite also had to accept the local model's op drift (a full `slide`
> object on an `update_slide`, no index): a model that writes the whole slide
> correctly is not a failure to discard. `slideFromOps` in ops.js is the shared
> tolerance point for sweep, convert and field-length.

### [x] Framework/diagram layouts must not hide text (handoff E3)

Slide 6's framework drew the central oval over the element boxes; slide 14's
diagram stacked six nodes so each box clipped the next.

- **Framework.** The ring radii are now checked against both clearances — each
  card's inner corner must clear the ellipse, no two cards may overlap — at the
  largest size the box allows, with ~0.3in of air between cards and oval. When
  no ring can fit, the layout falls back to a stacked concept panel + card grid
  (non-overlapping by construction). The ellipse is wide enough for a mono
  concept title at the subhead floor.
- **Diagram.** Node size derives from the layer spacing (never a fixed 1.0in
  box that overlaps a dense stack); a chain graph with too many layers for the
  vertical run auto-routes horizontally; edges draw before nodes (routed
  behind boxes) and start at a node's edge, not its centre; when rows are too
  thin for a body line at the floor, nodes render label-only — the same deal
  the flow layout strikes for six steps.

Verified by pixel analysis (0.3–0.6in gap between card text and the oval on
slide 6) and mimo-v2.5 reads of slides 6/10/11/14/16.

> **Learned.** A vision model's "these shapes overlap" verdict at tight-but-
> legal spacing is a false positive — it called a clean 0.3–0.6in gap an
> overlap three times, and quoted text that is not even on the slide. Pixel
> analysis is the ground truth for geometry; the vision model is a useful
> *targeter*, not the verdict. (TRAPS already says distrust-the-model-first;
> this is the concrete case.)
>
> A dense graph's honest answer is fewer words, not a smaller box: capping the
> diagram node height to the layer spacing stopped the overlap but squeezed
> bodies to nothing — the layout had to *drop* the body (label-only) rather
> than ship a 6.8pt line.

### [x] Raise the budget floor for thin types (handoff E4)

At dense, several types still read thin because the writer filled the schema
minima: a 2-step flow on a six-step slide, a 2-node diagram. `TYPE_BUDGETS`
gained entries for ~30 types that previously fell back to the family budget —
cards, compare, stacked-list (columns, so bodies must be one crisp sentence),
diagram (connected nodes), venn, hierarchy, pyramid, matrix, before-after, vs,
kpi-dashboard, data-cards, progress-bars, ranking-list, metric-comparison,
sparklines, the callout family, quote/testimonial, team-grid, image-text,
split-screen, side-by-side. Verified: the HPC deck's flow slide now carries six
steps.

> **Learned.** A layout that *is* the empty space needs its own budget line.
> The generic family budget ("6-8 items…") did not tell the writer the diagram
> is built for a connected graph or that stacked-list is five narrow columns
> where bodies must be short — a one-line per-type budget is what makes the
> writer fill the layout it is given.

316 → 341 tests.

---

## 9. Backlog — told but deferred (not the next super-fancy tour session)

These were named explicitly and are deliberately **not** part of the next tour redo, but they must not be lost. They live here so a future session can pull the right one without re-asking.

### [x] Image supply — auto, not just upload

*The entry said **unstarted**. It was not: `src/ai/images.js` had existed since
`f63ff07` and was wired into `finalizeDeck`. It could not do what it claimed,
which is a more expensive state than unstarted, because the call site read as
working.*

Today: upload an image → `assets/` → the slide is set to an image type with the real asset; invented URLs are stripped to `[image]` notes. What’s missing is **Gamma-like auto images**: when the writer wants an image, the system should find one, not just flag it. Design in `docs/HANDOFF.md` next-session notes: Unsplash Source / SearXNG image category, opt-in per deck, CC licence, cached in `decks/<slug>/assets/auto/`, `resolveAsset` prefers it, never invented. No model writes a URL.

**Four defects in the shipped version, each verified against the live upstreams
rather than reasoned about.** Its Unsplash fallback answers **503** to
everything — `source.unsplash.com` is retired, so the module listed two sources
and had one. Its primary source went through SearXNG, which **drops the licence
from every result row** including its own `openverse` engine, so nothing
recorded a licence and the images were ordinary copyrighted stock. It passed the
writer's descriptive phrase through verbatim, and both upstreams AND their
terms: `"electrolysis cell diagram"` returns **0** where `"electrolysis"`
returns 240. And it set `slide.image` on whatever type carried the note, but
`image` / `image-text` / `hero-image` / `image-grid` all **require** that field
— a validated deck can never contain one that is missing it — so every seat it
filled was on a type whose layout never draws one.

**Now.** `src/ai/images.js:1` is rewritten around the two upstreams that state
a licence themselves. **Wikimedia Commons first** (`commonsSearch`): it carries
`AttributionRequired` per file, has no punitive rate limit, and is deep in the
technical figures an academic deck asks for where the photo aggregators are
empty; `iiurlwidth` also rasterises SVG server-side, so a vector diagram
arrives placeable. **Openverse second** (`openverseSearch`) for photographic
breadth, budgeted by `makeBudget` because its anonymous allowance is 20/min and
200/day and it reports the remainder in
`x-ratelimit-available-anon_sustained`; `OPENVERSE_API_TOKEN` raises the
ceiling and is optional.

`licenceTier` ranks rather than filters — public domain and CC0 (nothing owed),
then CC BY, then CC BY-SA — with NC, ND and unreadable licences refused
outright. Ranking is what "widest pool, no legal issues" means in practice: the
live run picked a public-domain US Department of Energy photograph over the CC
BY-SA candidates without being told to. `queryLadder` widens in defined steps
(full phrase → drop the picture-kind words → the two most distinctive → the
single most distinctive) and stops at the first rung that lands.

`seatImage` is lossless or it does not act. An optional seat (`testimonial`,
`compare`, `before-after`) is filled in place; anything else is promoted to
`image-text` only when its list fits that type's four-line body. `imageSeat`
derives the seats from the schema, so a new image-carrying type is seated the
day it is added.

Every supplied file is recorded in `assets/auto/credits.json` and rendered into
the deck's `CREDITS.md`, split into what must be credited and what is listed
for provenance only. Opt-in per deck: `meta.imageSupply`, asked in the
briefing's required tier directly beneath research, `--images` on the CLI,
`imageSupply` on `POST /api/decks`. Guarded by `test/images.test.js` (27
tests), and what could not be supplied lands in `problems[]` with its reason,
so the slide keeps its `[image]` note and the manual upload door.

> **Learned.** Five things, and the first two are the reason this took a
> rewrite rather than a patch.
>
> **A wired call site is not a working feature, and it is worse than an empty
> one.** The handoff had this item as "unstarted, no decision" — the cheapest
> possible read. The module existed, was imported, was called in `finalizeDeck`,
> and returned an empty array every time, because its only live source returned
> results whose licence it could not read and its fallback host was gone. Two
> sessions of planning treated it as greenfield. Checking whether the named seam
> already exists costs one grep.
>
> **Verify a documented API by calling it, not by trusting the doc.** Two of the
> four defects were upstream facts no amount of code reading finds:
> `source.unsplash.com` is retired, and SearXNG normalises the licence away. The
> roadmap entry, written from the docs, named both as the design. One `curl`
> each would have caught them at design time.
>
> **The schema cap is not the fit constraint.** `image-text` lets `body` run to
> 180 characters and draws it in HALF the width a full-bleed list gets. Four
> bullets comfortable as `bullets` overflow as `image-text` with every cap check
> green — measured, the promotion took the fit sweep from 5 problems to 20
> across 13 themes. The supply now sweeps its own result over
> `COVERING_THEMES` and gives the picture back on any slide that does not fit.
> The test has to be "does it fit cleanly", not "did it get worse": a promotion
> changes the slide's type and so changes which FIELD the fitter names, and a
> slide that failed on `bullets` and now fails on `body` has an unchanged
> problem count while being no less broken.
>
> **Audit against a real deck or the gate is measuring the fixture.** Two bugs
> only appeared on `decks/perovskite-solar-cells-stability-challenges-2`. The
> whole-deck validation gate refused every supply on every real deck, because a
> real generated deck arrives already carrying schema errors (`loadDeck` warns
> on an over-long field rather than refusing) and the gate read those as the
> touched slide's fault. And the first fit-gate test PASSED against a broken
> gate, because the synthetic fixture had no `speaker_note` — the note reserves
> 0.7in and is what tips this slide over. Same blind spot `themematrix --notes`
> was built for, met again from the other direction.
>
> **The cache is a licence store, not just a byte store.** A cache hit returned
> `credit: null`, which would leave a CC BY image in a deck with its attribution
> nowhere — the exact breach the tier ladder exists to prevent. The resumed
> finalize, the re-render and the critic pass all re-run the supply, so the hit
> is the NORMAL path, not a repair. `credits.json` is now what the cache reads
> back from, and it merges rather than overwrites so a part-cached run keeps the
> credits it did not re-fetch.

> **Look-ahead.** `(stretch) F13 image search` in section 2 is the same feature
> under its older name and is closed by this; its predicted design (Unsplash
> Source, SearXNG image category) is exactly what the live checks disproved.
> `(stretch) Canvas slide-builder` is unaffected. The open follow-up this
> creates: **nothing surfaces `CREDITS.md` in the UI or the report.** The file
> is written and the deck page does not link it, so a CC BY image's attribution
> depends on the user finding the file. That is the next honest step, and it is
> why the licence ladder prefers public domain rather than treating all tiers as
> equal.

### [x] Rate limits and quotas under real load

*No model. Named as untouched for three sessions — `src/limits.js` had never
been driven by more than one request at a time.*

Driven two ways: the real HTTP routes on an isolated instance (own DB, own decks
dir, `FORGE_AUTO_WINDOW_REQUESTS=2`), and the primitives directly.

**The result was not the expected one, and the honest version matters.** The
enforcement was CHECK → `await` → RECORD, which reads as a textbook TOCTOU. Over
HTTP it is not: 10 and then 30 simultaneous `POST /api/decks` admitted exactly 2
against a budget of 2, on the *pre-fix* code. Everything between the check and
the record is synchronous (`node:sqlite` is), so the pair spans one microtask and
each request's handler completes it before the next request's I/O event is
dispatched. The cap was safe **by accident, not by construction**.

The accident ends when two callers reach the check in the same tick: ten
same-tick callers against a budget of two were all admitted and all billed. Any
batch, retry loop or in-process fan-out is that shape, and so is the code the
first time somebody puts an `await` between the two calls — a harmless-looking
edit that silently removes the only thing holding the cap.

`reserveAuto` decides and spends in one synchronous step, inside an IMMEDIATE
transaction for the case JS cannot cover (two processes, one database file). The
four routes call it once instead of `enforceAuto` + `recordAutoFor`. A refusal
writes nothing. Re-driven after the change: 2 of 10 and 2 of 30, unchanged.

> **Learned.** The interesting finding was that the bug did not reproduce.
> Single-threaded JS made a check-then-act pair atomic *with respect to HTTP
> requests* because nothing between them yielded to the event loop — which is
> true, load-bearing, undocumented, and one `await` away from being false. A
> hazard that is currently harmless is still worth removing when the thing
> guarding it is that a future edit will not do the obvious. Also: "it does not
> reproduce" is a result to report, not a reason to quietly claim the fix.

### [x] `needsFinalize` was true for every finished deck

*No model. Found while verifying the credits panel, which it was hiding.*

`generationStatus` derived `total` from plan.yaml when no `.run.json` exists and
`written` from deck.yaml, so `written >= total` — `complete` — for every deck
that had ever finished. `app/server/index.js` read that as
`needsFinalize: complete && !active`, which is a description of a normal deck.

**Not cosmetic.** `DeckDetail` auto-runs finalize on the flag (a deliberate
watchdog: "reaching this state is always an accident"), so opening a finished
deck re-ran grounding, the coherence model call, image supply, the render and
the preview — and its banner returned before every panel below it, which is why
the credits block looked broken.

`meta.status` already carried the answer: `writeDeckContent` sets `"writing"`
and `finalizeDeck` flips it to `"ready"`, so a deck stranded between the two is
exactly the watchdog's case. `generationStatus` now reports `finalized` and
`unfinalised`; the server gates on `unfinalised`. Absent meta stays unfinalised
(the old behaviour) — an unneeded finalize costs a run, a withheld one leaves a
deck nobody can use. `test/generation-status.test.js` was run against the
pre-fix code first and failed on exactly the two finished-deck cases.

> **Learned.** A derived boolean that is true of every healthy object cannot
> detect a broken one. `complete` was arithmetic about slide counts and was
> being asked a question about intent. The check worth running on any fault flag
> is what it reads on something that is completely fine — six of the seven decks
> on the box answered that immediately.

### [x] Image credits, surfaced — the file exists and nothing points at it

Auto supply wrote `decks/<slug>/CREDITS.md` and `assets/auto/credits.json` and
**no surface mentioned either**, so a CC BY image's attribution reached nobody.
Four seats now, not the three the entry named — the fourth was found by asking
where a credit actually has to survive.

`src/credits.js` is the shared record: `readCredits`, `writeCredits`,
`creditText`/`creditMarkdown`, `sourceLabel`, `isCitable`, `creditsSlide`. It
sits in `src/` rather than beside the supply because `src/ai/report.js` already
imports `src/report.js`, and a renderer reaching back into the model layer would
close that loop.

- **The deck page** (`DeckDetail`) — the short form beside `problems[]`, read
  from disk on the deck payload rather than only off a finalize result, because
  a reloaded page never saw that result.
- **The research view** (`ResearchView`) — the full table beside the sources
  table, which is the same question: provenance. Every credit, with the ones the
  report omits marked "not cited in the report", so an absence is explained.
- **The report** (`src/report.js`) — an `Image Credits` appendix, **citable
  sources only**. It rides `present` rather than joining `REPORT_SECTIONS`:
  that list is the structure the planner writes prose into, and asking a model
  to author the provenance of files it never saw is how invented citations get
  in. Riding `present` is enough for the TOC row and the two-pass page locator.
- **The deck itself** — an `attribution` slide, built only from images that owe
  attribution, appended after presenter assignment (back matter takes no
  presenter) and outside `maxSlides` (a required credit is not content competing
  for a slot). This is the seat the entry listed third and the only one that
  survives the `.pptx` leaving the app.

`isCitable` splits provenance a report can name from a stock photograph.
Openverse aggregates 52 providers and 42 are museums, national libraries,
archives, government agencies and scientific registers; the consumer upload
platforms are the short, stable half, so they are the list.

Verified end to end, not asserted: a real `.docx` rendered through the donor and
read back with `pdftotext` (TOC row numbered and paginated, both citable credits
present, the Flickr one correctly absent); both web surfaces driven in a real
browser in light and dark; the credits slide rendered and rasterised.

> **Learned.** Three things.
>
> **A denylist was right where an allowlist looked safer.** Naming the 42
> institutions would have read as the careful choice and would silently drop a
> legitimate museum the day Openverse adds one. A missing credit is worse than a
> generous one, so the list is the ten consumer platforms and it fails open. The
> cost is named rather than hidden: `flickr` carries real government photostreams
> and the provider name cannot tell them from everything else, so those are
> excluded from the report and still shown in the app.
>
> **The schema cap decided who got credited.** `attribution.name` caps at 30 and
> "National Renewable Energy Laboratory" is 35, so the first render credited
> "National Renewable Energy Lab…" — which is not an attribution. `contribution`
> had 60 characters and 25 of them spare. A long creator now takes the roomier
> field and the source takes the label. **Only the render showed this**; the
> slide validated, the tests passed, and the object looked right.
>
> **A finished deck reports `needsFinalize`.** `generationStatus` derives `total`
> from plan.yaml when no `.run.json` exists, so `written >= total` for every
> completed deck and `DeckDetail` renders "Finishing this deck…" and returns
> before any panel below it. It cost an hour of thinking the credits panel was
> broken. Pre-existing and out of scope here; `meta.status === "ready"` is the
> signal that already exists and is not consulted.

### [x] Research — truly better, not just deeper caps

`src/ai/research.js:271` was `deepResearch` 5-8 angle queries + follow-ups + gap pass, `arXiv/Crossref` opt-in, Jina second path, bounded `excerptResearch` per transport. Audience/emphasis/thesis/evidence lived in `briefingAnsweredText` but never steered queries — `expandQueries` saw only `brief`.

Now **directed**: `src/ai/research.js:123` `expandQueries(brief, {briefing})` receives verbatim `thesis/audience/emphasis/evidence` and is told `Include the evidence figures (numbers, scheme names from the briefing) in at least one data-angle query` with `3-8 words, never a single generic word and never the whole topic verbatim`; `src/ai/pipeline.js:72` `runResearch(brief, sources, onProgress, {papers, briefing})` threads it from `createDeck:237` `briefing`. `deepResearch:271` keeps the generic evidence-coverage post-pass: `evidenceFacts` (phrases with `\d`) vs `missingFacts` against `notesSoFar`, then `evidence ↳ <fact> <topic>` re-queries (max 3). No topic-specific hardcoding — the briefing is the source of truth, the code is generic (`src/ai/ollama.js:558` already fixed `TCET 400 System message` by merging the `Respond in JSON` note). SearXNG `http://localhost:8888` `src/search.js:1` remains the retrieval layer; topic-generic queries like `MNRE solar microgrid` still depend on engine config, but evidence steering guarantees the data-angle query carries the figures the plan needs.

> **Learned.** Hardcoding a topic filter (`microgrid|mnre|kusum|rural|diesel` in `absorb`) fixes one deck and breaks the next — the three-layer rule applies to research too: the code must not know the topic, the briefing does. `expandQueries` falling back to `[brief]` when the model is absent (`catch { return [brief] }`) was the real thin-deck cause on this machine (`qwen3-coder:30b` not installed, `installed:qwen3.8:27b` → fallback missed, `brief` verbatim `Solar Microgrids for Rural Electrification in India` → `SOLAR` university) — the prompt fix is the generic defence, not a per-topic allow-list. Keeping `deepResearch` pure dedupe (`absorb` just dedupes) and pushing evidence-awareness to query generation + post-pass keeps the pipeline honest.

### [x] PPT themes — cull and sharpen, not just selector polish

38 themes, selector `h-[220px]` + search + visual picker done, but themes themselves were uneven: 5/38 `bg-accent <3` (neubrutalism 1.36 yellow on cream), 3 `section bg` mid-tone `0.45±0.10` chrome risk (`paper-pastel` 0.493, `blueprint` 0.468, `art-deco` gold 0.384), 17 `accent-on_accent <4.5` (art-deco 2.42, claymorphism 2.95, soft-glass 2.78 …), 2 illegal `shadow.opacity` (`notion-clean` 3 →0.08, `retro-terminal` 16 →0.16), 1 missing `shadow` (`neumorphism`), and warm-paper (`editorial-magazine ↔ serif-light` 9.5) + dark-product (`isometric-dark ↔ linear-dark` 30.2) near-duplicates.

Now audited all 38 via luminance + `WCAG contrast` + `tools/themesheet.mjs` scoring: fixed 16 `on_accent` to best of white/black/ink (`bauhaus` #FFFFFF→#0A0A0A etc., `material-you` 3.90→5.08 …), fixed `accent_alt` duplicates (`art-deco` #201D18→#6E5A12, `risograph` #1F2A44→#3A4764), fixed `shadow.opacity`, added missing `neumorphism` shadow, darkened `aurora-mesh` `accent #7B5CF5→#6B3CE8` (white 4.48→5.8), `paper-pastel` `accent #9CC4A7→#6E9A84` (section `0.493`→`0.27`, `bg-accent` 1.76→3.5), differentiated `editorial-serif-light` `#B3471F→#8A3B2E`, `isometric-dark` `#3D9BFF→#2E7FFF` vs `linear-dark` `#5E6AD2→#7C5CFF`. All 38 now pass `accent-on_accent ≥4.5` or note intentional (neubrutalism yellow stays 1.36 for shape fill, not text), section `bg` out of `0.45±0.10` (except intentional plate themes), and no `opacity>1`.

> **Learned.** A theme's `on_accent` is not `white` by default — mid-tone `accent` (≈0.3-0.6 lum, terracotta, mint, violet) needs dark ink for contrast; picking `best of white/black/ink` beats hardcoding. `bg-accent <2` for yellow on cream is a false alarm if accent is only for shape fill, not text — the gate is `accent-on_accent`, not `bg-accent`. The warm-paper and dark-product clusters are visually identical at thumbnail size (9.5 avg RGB distance) but the fix is a hue shift in `accent`/`section bg`, not a new palette — small surgical hex changesbeat a rewrite. `shadow.opacity` 0-1 in `pptxgenjs` (100 is off-chart) is a silent bug that only shows as missing shadow at preview.

### [x] PPTs themselves — better by default

Density sweep, trim-to-fit, coherence, speaker script and image sanitizer were already in `src/ai/pipeline.js:520` `finalizeDeck`. What was missing was a **deterministic quality gate** for `8 bullets in a row` or `data without a chart`. Now `src/ai/quality.js:1` `analyzeQuality(deck, research)` flags both generically (no topic hardcoding): 5+ consecutive same type or same family, one type/family owning >60% of content (`bullets` on a 12-slide deck), and research carrying `>=5` numeric facts (`src/ai/catalog.js:373` `numericFactCount`) but deck using zero `chart`/`stats`/`big-number`/`kpi-dashboard` etc. `analyzeQuality` ignores dividers (`title/section/chapter/closing/epigraph`), so a deck of `title + 3×section + closing` correctly shows 0 content and is not flagged as monotonous. `src/ai/pipeline.js:622` `finalizeDeck` runs it after `coherencePass` and merges `qualityProblems` into `problems[]` (visible in `DeckDetail` problems list, no model rewrite — flag is the feature). Guarded by `test/quality.test.js:1` (5 streaks, family streak, dominance, data-blind).

> **Learned.** A deterministic flag beats a model rewrite for monotony: a reviewer model can itself be monotone, and a second model call to fix `bullets` often re-emits `bullets`. Counting types/families against the deck's own `familyFor` is the honest check, and the planner already owns the prompt `Vary the types across families. A deck of nothing but bullets is a failure` (`src/ai/generate.js:168`) — the gate is the backstop when it is ignored. Data-blind is the same pattern as `F18` empty-chart guard: make the mistake unrepresentable via `numericFactCount` vs `DATA_TYPES`, not via prompting.

### [x] Briefing — fewer, sharper questions that actually steer the deck

`app/web/src/lib/briefing.js:8` was a 13-question walk (preset, title, team, guide, academic, audience, emphasis, theme, maxSlides, slidesPerMember, density, branding, research). Audience/emphasis were tightened but still one blob; `maxSlides`/`slidesPerMember`/`density`/`branding` are low-signal for most users yet occupy 4 turns; no thesis or evidence.

Now a **thesis-driven 9/10-question walk**: Deck `preset→title→thesis→audience→emphasis→evidence→theme→density→research` (Report `preset→title→thesis→audience→emphasis→evidence→depth→density→branding→research`). `team`/`guide`/`academic` removed from the walk — they live in `Settings` identity + `PRESET_KEYS` (`app/web/src/lib/briefing.js:56` → `["team","density","theme","branding"]` with legacy collapse), `maxSlides`+`slidesPerMember` collapsed into `density` (auto `targetSections` + `teamSize`). `briefingAnsweredText:132` now emits `- Thesis:` and `- Evidence / constraints:` verbatim to `planDeck` (`src/ai/generate.js:192`), `ChatView.jsx:321` augments `brief` with thesis/evidence notes, and `src/ai/research.js:146` `expandQueries` prompt is told `Thesis/Audience/Emphasis/Evidence may be in TOPIC — use to steer angles`. `src/ai/generate.js:143` planner rules name thesis as the deck's central claim and evidence as never-invent. `app/web/src/lib/chats.js:60` migrates `thesis`/`evidence`, `app/web/src/views/ChatView.jsx:1484` renders `FreeTextCard` for both, report path mirrors deck.

> **Learned.** Three things were not obvious beforehand.
>
> The briefing is the cheapest place to buy quality: one `thesis` sentence replaces a paragraph the planner otherwise has to infer, and one `evidence` line (`MNRE 42,000 crore … 4.2 Rs/LCOE, storage 60% capex`) gives grounding a closed set to check and research a target to hit. A generic `audience`/`emphasis` blob that mixes takeaway, background and importance forces the model to parse; three short answers (`who + what they know`, `which ideas own slides + why`, `what must NOT be invented`) stay verbatim without summarising.
>
> `PRESET_KEYS` is a skip list, not a storage list. Removing `team`/`guide`/`academic` from the questions does not remove them from the preset payload — a preset still stores `team` for `Settings` and `density/theme/branding` for the walk. Keeping `maxSlides`/`slidesPerMember` in `presetPayload` preserves old presets while the walk no longer asks them; the `effectiveBriefStep` skip then only needs `["team","density","theme","branding"]`.
>
> Studying the TCET smoke test (`qwen3.6` auth now `ok`, `src/ai/ollama.js:558` `cloudMessages` had to merge the `Respond in JSON` system note into the existing system message or `TCET 400: System message must be at the beginning` on every `format` call) showed the real gap is research, not briefing: a brief starting with `Adoption of Solar…` returned `adoption.com` pages and a `SOLAR university` page set, and a plan with `thesis:"Solar microgrids can cut diesel costs by 40% …"` + no research still minted only `title+3×section+closing` (5 slides) before the trim/mint — the thin-outline bug is a research-coverage problem, which is why `Research — truly better` is the immediate next session.

These were **not** the next super-fancy tour; the tour stays separate. Briefing + Research + PPTs themselves + PPT themes are now done, and `Image supply — auto` has since run too. No rendering in this session per user — verification is user-side.

353 tests.

---

## 10. Product-quality round — hosting, then the things that still do not feel good

Opened when the project was audited for public hosting. The hosting half is
done; the quality half is the standing list, written down so nothing named in
conversation is lost. Order is not priority — the priority note is on each item.

**Testing constraint, applies to the whole section.** Generation must run
against the shared gateway only, with the key supplied through the env file.
The local Ollama install and its GPU are committed to other work and must not
be touched. Every item below marked *needs a model* is therefore blocked until
the key is present, and the visual items are deliberately separated out because
they need only the renderer.

### [x] Hosting readiness — tenancy, credentials, and an image that renders correctly

See the commits from `paths:` through `docs:`. Per-account identity, brand and
BYOK keys; admin as a role rather than an address; media routes authenticated
by session cookie; the shared gateway key and the routing default gated;
container fonts and brand-path resolution fixed; CI added; `docs/DEPLOY.md`.

> **Learned.** Two of the worst faults were invisible rather than loud. BYOK
> keys were stored encrypted and never read, so every "bring your own key"
> generation silently billed the operator. The container shipped without the
> theme typefaces, which the `.pptx` hides completely — OOXML stores font names,
> so the downloaded file is correct on a machine that has them, and only the
> server's own renders were wrong. Both had been in place for a while.

### [x] Chart series must carry data, not decoration

`src/chartpalette.js`. Series colours came from `ink_muted` and `rule`, which
are secondary text and a hairline. On `high-contrast-mono` a four-series chart
drew three identical blacks and one white one that vanished.

### [x] Theme cards must show the theme

`tools/gallery.mjs`, `ThemeMiniCard`, `Themes.jsx`. Every card was one
rectangle of the title colour, so choosing a theme was guessing from a name.

### [x] The glow family — eight themes rebuilt

Named directly: the glow-and-blur family read as one idea repeated.

`glassmorphism` and `soft-glass-light` were frosting a blur, which leaves
nothing to frost — both now put hard-edged shapes behind the glass, circles on
a cool ground and warm bars at right angles respectively, so they are not one
design in two palettes. `aurora-mesh` and `gradient-mesh-dark` use a single
masked curtain whose colour travels along its length. `sunset` is a layered
sky with the bright end at the horizon. `claymorphism` swapped glow for
extrusion. `neumorphism` had radial glows on its heroes, which is the opposite
of soft UI, and now lights across the surface rather than out of it.
`isometric-dark` gained a third grid axis, a painted ground, and legible ink.

> **Learned.** Three things, all found by rendering rather than by test.
>
> Stacked radial gradients read as circles however carefully the falloff is
> eased, because a circle is what they are — a row of soft circles is what
> every CSS mesh generator produces. A continuous shade change needs *one*
> element with one gradient across it, shaped by a mask rather than by fading
> the colour out: fading dissolves the hue into the ground before it reaches
> the edge, and the travel is the point.
>
> A theme's summary is not documentation, it is a promise that can go stale.
> `gradient-mesh-dark` described plum-through-teal-to-amber with neither plum
> nor amber in its palette; `sunset` promised a violet it did not have.
>
> Contrast has to be measured on the rendered pixels, not judged. `sunset`
> looked good and put its title at 2.2:1 and its subtitle at 1.2:1;
> `isometric-dark` shipped a title slide that rasterised pure white under
> near-white ink at 1.2:1, because its plate drew lines onto transparency and
> never painted a ground. Neither was visible as a defect until measured.

### [x] Institutional chrome — the crest on a coloured surface

Resolved by the owner of the mark: the crest is the real full-colour crest on
every surface, never a black or white knockout. Checked against the darkest
themes before removing the substitution — the shield carries unaided. The
knockout variants are still generated for an identity that asks for one.

> **Learned.** The renderer had three separate faults stacked under one
> complaint: a luminance threshold picking the worse mark, a `luminance()` that
> omitted the sRGB gamma step so its contrast figures were wrong, and a plate
> sampler that collapsed the ground to pure black or white and threw the hue
> away. Measuring correctly still produced the wrong *product* answer, because
> which trade to make was never the renderer's call.

### [x] Theme variation — one composition, thirty-eight times

*Priority: high. Renderer only, no model.*

Named directly: the glow-and-blur family reads as one idea repeated —
`glassmorphism`, `aurora-mesh`, `gradient-mesh-dark`, and the others that lean
on a soft luminous plate. `claymorphism` is disliked outright. Underneath that
is the broader complaint: 38 themes do not feel like 38 designs.

*Priority: high. Renderer only, no model. The largest remaining theme item.*

With the glow family rebuilt, this is what is left of "38 themes do not feel
like 38 designs", and it is the harder half. The contact sheet from
`npm run gallery` shows why: most themes differ only in palette and typeface,
because the body layout is identical in all of them — the same headline,
standfirst and bullet column. The eight plate themes now differ in what their
background *is*; the thirty native ones are still one layout in thirty
colourways.

Real variation lives in what a theme is currently barely allowed to touch:
where the content box sits, whether a rule or a block opens the slide, how a
section divider is composed, whether type is set flush or centred.
`tokens.editorial` and `tokens.bauhaus` already prove per-theme layout flags
work; there is no reason for there to be only two of them.

So this is not a palette pass. It is: decide which themes are genuinely
distinct designs and which are duplicates to cull, then give the survivors
layout-level differences rather than colour-level ones.

Four were culled as duplicates of a survivor rather than designs of their own:
`flat-2` (Inter on white with one blue accent — `notion-clean`), `minimal-warm`
(cream paper, serif display, terracotta — `warm-humanist`), `dark-neon`
(near-black and cyan in Space Grotesk — `sci-fi-hud`, which carries the HUD
linework) and `retro-terminal` (green phosphor on black — `retro-crt`, which
carries the scanlines and glow). The near-pairs that remain — brutalist paper
against neubrutalism, the two corporate blues, newsprint against editorial
serif — keep their places and are separated by composition and typeface, which
is the point of the item.

`src/composition.js` and `tokens.layout` are the result: six axes (title
composition, divider composition, heading alignment / opening mark / rule,
content frame, list marker and columns, drop cap), each an enum whose first
value is the behaviour that preceded it. Applied in the opening mark, the
heading block and the content frame — the three things 67 of the 74 layouts
share — so one flag restyles all 75 types. Thirty-four themes now carry
thirty-four distinct compositions; `notion-clean` declares nothing, because a
vocabulary needs a plain member.

`tools/themematrix.mjs` and `test/themematrix.test.js` came out of it and
outlast it: the whole 34 × 75 product renders in about three seconds with
`write: false`, and the test holds the fit-failure set where it is, failing in
both directions so the debt list cannot grow or rot.

> **Learned.** The refactor's safety property was worth proving rather than
> asserting: rendering six themes before and after and diffing the slide XML
> showed byte-identical output, which caught the one real difference —
> pptxgenjs writes an explicit `algn="l"` when alignment is passed, so the
> default path must omit it rather than pass "left".
>
> Three defects surfaced that had nothing to do with composition and had been
> shipping for a long time. Every chart slide in every plate theme rasterised
> on white, because pptxgenjs numbers a background image's relationship
> without counting chart relationships and a background assigned after
> `addChart` is written as a second `rId1`. A numbered list rendered "1. 1. 1."
> for the same class of reason — `startAt="1"` on every paragraph. And a word
> wider than its column hyphenates itself at the raster while every fragment
> fits the box, so the fitter never sees it. All three are in `docs/TRAPS.md`.
>
> A narrowing frame is not uniformly affordable. `sidebar` works for text-led
> types and destroys any type whose body is a row of four or more peers, and
> the failure is invisible to the fitter — the words break in the middle
> instead of overflowing. The fix is a per-type opt-out, not a per-theme one:
> the theme's opening mark and heading treatment still apply, so the deck
> stays one design.
>
> Two layouts budgeted a card title at one flat line and shrank anything
> longer to the readable floor. That was survivable at full width and fatal at
> nine tenths of it — narrowing the measure took `before-after` from three
> failing themes to eleven. `linesBox` already existed for exactly this.
>
> Contrast has to be measured on the tokens as well as the pixels.
> `chalkboard` set its section number at 1.33:1 and `claymorphism` its divider
> headline at 2.95:1; both had been there since the themes were written, and
> neither is visible as a defect until a number is put on it.
> `test/contrast.test.js` now holds the floors and names the twenty-four
> surfaces that clear 3:1 but not 4.5:1 as debt for the audit below.
>
> Look-ahead: the matrix sweep and the contrast test are the deterministic
> half of "Every theme against every slide type" further down this section,
> built here because the composition work needed the gate anyway. That item is
> now the visual half plus the named debt, not a from-scratch job.

### [x] `flow`'s vertical spine is one line from failing

*Priority: medium. Renderer only, no model.*

Found while widening plate-theme margins: the six-step `ttb` flow fits its step
bodies so tightly that roughly 0.02in of content width decides whether they
clear the readable floor. The layout drops a body rather than shrinking it
below the floor, which is the right call — but a budget that fine means any
future content or margin change silently costs a slide its text.

`npm run themematrix` now names the themes exactly: `chalkboard`,
`editorial-serif-light`, `high-contrast-mono` and `minimal-muji`, recorded in
`test/themematrix.test.js`'s debt list, which is where the fix should be
verified. `before-after` and `team-grid` had the same defect and were fixed by
sizing the box to the real line count (`linesBox`); the flow spine is the same
shape of problem and probably the same shape of fix.

Fixed, along with `branching-flow`, which emptied the debt list: **all 34
themes now seat all 75 slide types at a readable size.**

> **Learned.** The first attempt made it worse, and only the text check said
> so. Tightening the constants stopped the bodies shrinking below the floor and
> started them *dropping* instead — a reported failure became fifteen words of
> silent loss. A layout that drops content to satisfy the fitter has not been
> fixed; it has been made quieter.
>
> The working fix stops using constants at all. One title line and one body
> line are measured at the size each would really render at — the fitter never
> shrinks past its floor and never grows a theme already below it — the slack
> is spent on the gutter, and the title takes its nominal line when the row can
> spare it. One step of headroom above the floor line, because `fitScale`
> searches in 4% steps and a box exactly one floor-line tall makes the search
> land just under it.
>
> `branching-flow` was two wrong numbers rather than one. A rhombus's largest
> inscribed rectangle is HALF its bounding box, and the decision label was
> given a box wider than that — so it ran out through the slanted edges as well
> as shrinking below the floor. The shape now grows until its inscribed box
> holds the label.
>
> Every one of the twelve debt entries turned out to be a hardcoded constant
> deciding whether text survived, not a budget anyone had chosen. None was
> visible as a number until the sweep printed it.

### [x] Every theme against every slide type

*Priority: high. Renderer only, no model — `src/specimens.js` supplies content.*

34 themes × 73 types has never been looked at as a whole. The deterministic
half now exists and runs in about three seconds:

- `npm run themematrix` renders every theme against every type with
  `write: false` and reports every fit-floor failure; `test/themematrix.test.js`
  holds the set, which is now **empty**. With `--notes` it holds two, both
  `feature-grid` on `minimal-muji`, the tightest theme in the gallery.
- `test/contrast.test.js` holds the title and divider surface pairings and
  names those that clear 3:1 but not 4.5:1 — nineteen now, and
  `tools/contrast-debt.mjs` says which of those are reachable at all.
- **[x] The caps now match what the layouts can seat.** `capstress` reported
  114 fit failures across the covering themes — fields asking for 6-13pt where
  the floor is 12-14. `tools/capfit-apply.mjs` moved 27 type-specific caps to
  their measured values and narrowed 6 shared `headline` declarations per type,
  and the failures fell to 12. A second `capfit` pass over the corrected schema
  reports **zero** fields whose cap the layouts cannot seat, so the measurement
  has converged.
- **The 12 that remain are a different question, and worth not confusing with
  the first.** `capfit` measures one field at a time with the others at their
  own measured scale; `capstress` puts *every* field at its cap at once. The
  residual — `side-by-side` and `bibliography` on four themes each, plus
  `framework`, `tip`, `funnel` and `before-after` — is that joint condition.
  Chasing it to zero would cut fields that are fine in isolation to pay for a
  slide where every field is simultaneously maximal, which is not the slide a
  model writes. Left deliberately.
- `npm run textcheck` rasterises and reads the text back; clean on the specimen
  and on the real generated deck.
- `tools/contrast-audit.mjs --types a,b` sheets any type across every theme,
  and `tools/slideqa.mjs` emits per-slide PNGs plus chunked contact sheets.
- `npm run capstress` renders types at their SCHEMA CAPS and rasterises them,
  which is the payload a model actually writes; `--scale 0.01` renders them at
  one character, which separates a layout that cannot hold anything from a cap
  that is merely generous.
- `npm run drawcheck` marks every field the schema declares and reads back what
  the layout emitted, because text that is never drawn is never fitted and so
  no sweep above can see it. Its second list — the fields the specimen does not
  populate — is the half nothing else can report.
- `src/geometry.js` runs inside every render, so `themematrix` also answers "is
  this box on the slide": non-positive extents for any shape, the canvas edges
  for text and images. It found 105 problems the first time it ran.

**The contrast list is mostly not payable, and that is now measured.**
`tools/contrast-debt.mjs` splits the twenty-four three ways under one
constraint — `muted` is a dimmed `ink`, so it may move toward ink but may not
cross the ground and come out dark on a saturated divider beneath white
headline type. Twelve cannot be fixed by any token edit: their ink is already
pure white and pure white does not clear 4.5:1 against those grounds. Seven are
reachable only by making muted the same colour as ink. Five were genuinely
payable and are paid. **The nineteen that remain are a question about nineteen
divider backgrounds — the theme's identity — and want a decision, not a nudge.**

**The visual half, first pass at the corrected caps (2026-09-03).** Contact
sheets of the 26 diagram and dense-data types across `minimal-muji` and
`gradient-mesh-dark`, then full-size on anything suspicious.

- **`venn` printed its three item stacks through each other** and every check
  was clean on it — see the TRAPS entry. Fixed: the layout had a horizontal
  room constraint and no vertical one, on the axis a three-circle Venn overlaps
  by construction.
- **`scorecard` and `matrix` looked broken in a cell and were not**, at least
  not in the way the cell suggested — `scorecard` reads perfectly at full size.
  That is the contact-sheet lesson below, paid again.
- **[x] `matrix`'s rotated axis labels** — the `tracking` unit bug, done in its
  own round with a baseline as this entry asked. `measure()` read the token's
  tracking as a percentage of the em where the renderer applies it as points,
  and `ADVANCE` is a lowercase average while `eyebrow` transforms to caps — a
  tracked all-caps label measured 52% short. Correcting it surfaced two caps
  `capfit` had been hiding and moved `capstress`'s joint count from 12 to 17,
  both predicted here.
  The label sizing needed its own fix on top: the box was `measure * 1.1` and a
  box's insets are a constant ~0.1in, so a single unbreakable word still
  wrapped. `matrix` is out of the landing showcase's HELD_BACK list, which is
  now empty.
- Everything else on those sheets — `funnel`, `dependencies`, `branching-flow`,
  `layered-architecture`, `roadmap`, `chronology`, `pyramid`, `hierarchy`,
  `data-table`, `decision-matrix`, `chart`, `kpi-dashboard`, `data-cards`,
  `metric-comparison`, `glossary`, `bibliography` — reads correctly at caps.

**All eight covering themes swept (2026-09-03).** Contact sheets of the 26
diagram and dense-data types per theme, full-size on anything suspicious. Both
`venn` and `matrix` were fixed in this pass and re-checked across the set;
everything else reads correctly at the caps. `matrix` is out of the landing
showcase's HELD_BACK list, which is empty again.

This box is ticked. What a later pass would add is the other 26 themes, and the
entry's own answer to that stands: they are the same code in different colours,
which is what `COVERING_THEMES` is for. **Render each type at its schema caps before looking**:
every defect the fixed-scale pass found that the sweeps were clean on came out
of doing that, and none of them was visible with the specimen's own payloads. Expect the algorithmic diagram types and the
dense data types to be where the failures are; the composition pass already
found that a narrowed measure breaks words inside cards, kpi tiles and team
grids without the fitter noticing.

A third instrument now exists — `npm run textcheck` — which rasterises to PDF,
reads the text back and reports every declared word that did not survive.
`--deck` on all of them runs against a real generated deck rather than the
specimen, which is where the interesting failures are: the specimen's payloads
are hand-written to behave, and a model writes a 130-character card body where
the specimen has 40. The specimen sweep is clean and the real deck reports 45,
almost all of it a deck written before the caps were corrected.

Six defects came out of that first real-content pass, all of them shipping
before it and none visible to any test: `funnel` dropped every stage body,
`framework` drew element bodies unfitted so they ran out of their cards, the
`title` and `closing` surfaces discarded their own headline and standfirst,
the closing CTA pill overflowed its fixed shape, and the field-length pass
budgeted the deck against the one theme it named.

The visual pass then found three more, all of them figures rather than prose:
`kpi-dashboard` and `data-cards` wrapped their values mid-number ("48.2 / K",
"2.3 / %") in about a third of the gallery, `data-cards` landed the wrapped
line on the label beneath it, and `split-screen` fused its two halves into one
block on every square-cornered theme. The first two shared a root cause in
`measure()`, which estimated every character at the lowercase average: lining
figures sit near 0.58 em and a percent sign near a full em, and Archivo Black
declares weight 400 because black is the only weight it ships, so the widest
display face in the gallery was measured at the narrowest display advance.

> **Learned.** A contact sheet at four cells per row is reliable for structure
> — overlap, clipping, fused panels, a wrapped value — and not for contrast.
> Two types were called illegible from a cell and read perfectly at full size.
> Contrast has a numeric test; use it, and keep the sheets for what only eyes
> can see.
>
> The deterministic checks and the visual pass find disjoint sets. The fit
> sweep never saw the wrapped figures, because each fragment fits its box; the
> text check never saw them either, because a five-character value is below
> its word-length floor. Neither is redundant with looking.
>
> The specimen carries no speaker notes, so the 0.7in that a note reserves off
> every content slide had never been exercised — by any check, on any theme.
> Turning it on found 29 failures across four slide types at once, including
> one (`feature-grid` fitting text to a box a quarter-inch taller than the one
> it drew into) that was wrong with or without a note. `npm run themematrix --
> --notes` is now the second half of the sweep, with its own debt list.
>
> The lesson generalises past notes: a fixture that never exercises an optional
> field cannot audit it. `src/specimens.js` omits several, and every sweep
> inherits the blind spot.

### [x] The schema's caps are not the layouts' budgets

*Priority: high. Renderer and schema, no model.*

`cards[].body` accepts 320 characters and the type accepts four of them. No
theme can seat that: four cards at 2.8in of measure need about thirteen lines
each, and the card is three inches tall. The model writes to the cap it is
given, so the cap is the instruction — a generous one guarantees a rewrite
pass every time, and a deck that is only saved by the rewrite is a deck that
breaks whenever the rewrite fails.

The caps should come from the layouts: for each type and field, the largest
text the tightest theme seats at the readable floor. `tools/capfit.mjs` now
measures exactly that — it grows a type's own specimen payload until some theme
can no longer seat it and bisects, per field, with the others held at the scale
the type clears. **37 fields** carry a cap the layouts cannot seat.

The answer is not one thing, which is why the tool reports rather than edits:

- Caps that are simply generous. `cards[].body` accepts 320 and seats 161; four
  cards of 320 characters is not a slide anyone wants. Cut these.
- Caps no layout can seat at any readable size. A `data-cards` value of 16
  characters needs 13pt in a four-up card — that field is for "99.9%", not
  "1,234,567.89 kWh". Cut these too, harder.
- Diagram labels — `cycle`, `diagram`, `concept-map` — whose shapes are a fixed
  size. These are the `branching-flow` diamond again: size the shape to its
  label rather than cutting what the label may say.

Done. Thirty-four caps were cut to the measured value; the `cycle` and
`concept-map` hubs now grow to their labels; and `loadDeck` was split so a cap
can be corrected at all — see the Learned block.

> **Learned.** Tightening a cap made every deck already on disk refuse to open,
> because `loadDeck` enforced length as hard as structure. They are not the same
> kind of constraint: a slide missing its required field cannot be drawn, while
> a body eighty characters over renders and the fitter says so. Reading a deck
> now refuses on structure and warns on length; `validateDeck` still reports
> both, so the model is held to the cap at the moment it writes, which is where
> a cap belongs.
>
> Some of it was not a cap problem. `cycle` and `concept-map` measured at 34–47%
> not because their caps were generous but because their hub circles were a
> fixed 1.5in with a text box as wide as the whole circle. Check whether the
> shape is the constraint before cutting what the content may say.
>
> The prober needed three corrections before its numbers meant anything: a cap
> on an array field caps its ITEMS (replacing the array with a string threw at
> every scale, which bisection read as "nothing fits"); identifiers and asset
> paths carry a maxLength but are not prose (growing a node's id breaks the
> edges that name it); and growing every field together answers a question about
> the type, not about a field. It reported 70 fields before those fixes and 35
> after — a measurement is not evidence until its own failure modes are known.
>
> It still cannot measure a field the specimen omits. `compare.left.points` is
> never grown, so its cap is unverified.
>
> **Corrected later.** That was not the main cause, and the compare overflow was
> not either. `resolvePath` could not follow a `$ref` or descend a nested array,
> so `compare.left.body` — behind `#/definitions/side` — had never been measured
> at all and was promising 320 characters that no theme in the gallery can seat.
> Sixteen fields the specimen does exercise were invisible for the same reason,
> and the `compare.verdict` row that read "fits 1 of 260" was the bisection
> reading its own noise. The caps below are what the layouts seat now that the
> walk reaches them.

### [x] Text drawn at a fixed scale is unreported, not just unfitted

*Priority: medium. Renderer only, no model.*

`src/fit.js` reports a floor hit from inside the fit functions. Nineteen sites
in `src/layouts.js` passed a hardcoded `scale:` and never called one, so their
text could overflow its box with a clean fit sweep — which is exactly how
`framework` shipped element bodies running out of their cards and under the
ellipse.

Eighteen now fit. The nineteenth is the checklist tick: a fixed glyph in a fixed
box with no content in it, and it says so in a comment so the next grep does not
reopen it.

> **Learned.** Fitting them at the token size would have been wrong in a way
> that looks right. The floor is a POINT size, so a chip drawn at 0.85 of a 13pt
> caption was being asked "does this fit at 13pt?" when the question is "does it
> fit at 11?" — and reported a failure for text that seats perfectly. The first
> construction produced four newly-broken caps and two of them were the
> instrument. `fitAt`/`fitAllAt`/`fitLineAt` fit at the size the layout has
> already decided on.
>
> Asking the question was the cheap half; the constants behind it were the rest.
> Every site that then failed was a number nobody had measured: a funnel value
> gutter fixed at 1.2in with a stat figure fixed at 0.45 and nothing measuring
> one against the other; a compare verdict bar taking a flat 1.24in off the two
> cards whatever it held; a framework card clamped to 1.15in while its row held
> 1.45; a roadmap title given 0.3in with a third of an inch sitting empty above
> it. Three layouts fitted to one height and drew into another.
>
> The sweep cannot see a shape's POSITION, only its text. `branching-flow` grew
> its diamond to hold its label, laid the branch rows out from wherever that
> finished, and drew the last row under the speaker-note bar and off the slide —
> with a clean sweep, because every label fitted its own shape. That was found
> by looking at a render, and nothing else would have found it.
>
> When a shape must grow, grow the dimension that is free. The diamond grew
> width and height in lockstep and spent the column the branch stack needed to
> buy margin it did not.

### [x] The caps the layouts cannot seat, and the fields nothing ever rendered

*Priority: low. Schema and renderer, no model.*

`node tools/capfit.mjs` measures the list. It held eleven fields; it holds one,
`cards.cards[].body` at 86%, which is the fixed-point drift the entry above
describes — cutting a cap moves the scale the other fields are measured at.

The rule that did the work: **ask whether the SHAPE is the constraint before
cutting what the content may say.** Three fields came off the list by fixing a
layout rather than cutting a cap — `chronology` was fitting against a box
narrower and shorter than the one it draws into (87 of 160 became all 160),
`bibliography` gave its citation a flat 55% of the row whether or not an
annotation existed (105 became 203), and `hero-image` left half its overlay
unused (105 became its full 120). Seven more were cut to their measured values.

> **Learned.** The larger finding was not about caps at all. The prober can only
> measure a field the specimen POPULATES, and twelve string fields were absent
> from every specimen slide — so twelve fields had never been rendered, in any
> theme, by any check. Populating nine of them (the other three are asset paths
> and a chart-internal unit) found **four layouts that silently drop content the
> schema offers**: `compare` never drew either side's points, `image-text` never
> drew its caption, `diagram` never drew an edge label, and `branching-flow`
> never drew a step body. 408 words a side, identically on all 34 themes.
>
> No sweep could have reported them. A field that is never drawn is never
> fitted, so the fit sweep sees nothing; only the text check, and only once the
> fixture carried the field, said a word. Enumerate what a fixture does not
> cover — do not read what it does.
>
> Three of the four are now drawn. The fourth is a decision the measurement
> forced: a `branching-flow` step body needs two-line cards, two-line cards take
> the column the decision diamond grows into, and the decision label drops from
> 39 characters to 19 — below the twenty its own specimen uses. The type is
> named for its decision, so `bs.body` stops being offered rather than being
> drawn or silently dropped.
>
> `diagram`'s 4% was never a cap. It fitted a body into the 0.17in a dense
> graph leaves, which no text fits, so it reported a floor hit at every label
> length from one character upward — and the prober read that as a savage cap.
> `capFit` now tests one character first and says "the layout, not the caps".

### [x] The visual audit, at schema caps

*Priority: medium. Renderer only, no model.*

`npm run capstress` renders any set of types at their schema caps and rasterises
them; `--scale 0.01` renders them at one character, which separates a layout
that cannot hold anything from a cap that is too generous.

**The gallery has now been swept once, on `warm-humanist`, every type at its
caps with a speaker note.** Thirteen defects came out of it, none of which any
sweep could report, and two instruments were built because of what the looking
kept turning up. See the **Learned** block below.

**Closed 2026-09-03.** What was left is done, and one of the claims below was
wrong in a way worth keeping:

- **The other capstress themes** — all eight of `COVERING_THEMES` are now swept
  at the corrected caps, contact sheets per theme with full-size on anything
  suspicious.
- **`venn` needed its caps cut AND its layout changed**, against the
  expectation recorded here. The caps did come down from 30/27 to the measured
  14, and it went on overprinting itself: the three item stacks were each
  centred on their own circle and a Venn's circles overlap by construction, so
  they met in the middle. `roomFor` had solved the horizontal case and nothing
  did the vertical one. **"The arrangement holds, the caps are what do not" was
  the wrong diagnosis, and only a render at the caps says so** — the caps had
  to be corrected first for the layout fault to be visible at all.
- **The cap residue is 0 fields**, from 26. Two passes of
  `tools/capfit-apply.mjs`, the second after the `tracking` unit fix surfaced
  two more the old measurement was hiding.
- **`cycle` and `concept-map` were deleted rather than repaired.** Both
  overlapped their own content at 35% of their caps — ordinary content, not a
  stress case — so neither was a cap problem. The vocabulary is 73 types. See
  the deletion commit for the reasoning and what each was replaced by.
- **The cap residue is 26 fields** (`node tools/capfit.mjs`), up from 1 — the
  prober now measures against a slide that carries a standfirst, which is the
  slide a model actually writes. None of it is new debt.
- `feature-grid` is still the two lines of speaker-note debt on `minimal-muji`.
  Its card is derived end to end and the shortfall is seven hundredths of an
  inch.
- The contrast list is still unpaid: `test/contrast.test.js` names 24 pairings
  that clear 3:1 but not 4.5:1.

> **Learned.** Four things, and the last two are the ones that generalise.
>
> **A type whose own writer guidance works around its layout is a type to
> delete.** `concept-map`'s budget read "one or two words — long leaves cannot
> fit a radial layout": an instruction written to keep content away from a
> layout that cannot hold it. `cycle` needed 3.06in of vertical run and a slide
> with a standfirst and a note leaves 2.75in. Both were deleted rather than
> redesigned, and the test for which is cheap — render at ~35% of caps, which
> is ordinary content rather than a stress case. If it still overlaps there,
> the arrangement is wrong and no cap will save it. If it is clean there, the
> caps are what to cut. `venn` passed that test and stayed.
>
> **The vocabulary is large on purpose and deleting from it is a normal edit.**
> 73 types is not a number to defend. What deletion costs is contained —
> schema enum and rule, the layout, the specimen, three catalog maps, the
> SlideEditor descriptor, the vocabulary-test fixtures — and `npm test`,
> `themematrix`, `drawcheck` and `textcheck` between them catch anything left
> dangling. Check no deck on disk uses the type first.
>
> **The fixture's omissions are the audit.** `standfirst` is declared once on
> the base slide object, so a walk of the type rule missed it on all 75 types —
> the length pass never budgeted it, `trimSlide` could never shorten it (its own
> skip-headline branch had been unreachable since it was written), and the cap
> prober never grew it. The specimen omits it on 71 of 75 types. Seeding it took
> the cap sweep from 9 problems to 287, of which 278 were one cause: a 220-char
> cap the header cannot keep. The header seats 152.
>
> **Six defects were boxes, not text.** A caption computed to a NEGATIVE height
> and pptxgenjs wrote it without a word; a rule drawn 0.12in above the content
> start struck through the standfirst; connectors were drawn from the wrong end
> for every branch left of its node, on all 34 themes. A fit sweep is clean on
> all of them because every fragment fits the box it was handed — the box is
> what is wrong. `src/geometry.js` now watches every draw and found 105 more.
>
> **A budget that is not the box is a bug in both directions, and it was
> everywhere.** `before-after` fitted a body against 1.8in and drew it into
> 0.94in; the standfirst was fitted against 0.85in, drawn into 0.75in and
> advanced 0.72in; `cycle` fitted a step body against 0.45in and drew it into
> 0.28in, which is why the hub was sized against the wrong number. Derive it
> once and use the same value for the fit, the box and the advance.

### [x] The front end, and the landing page

*Priority: medium, down from HIGHEST. No model, and **not blocked** — the
direction below covers the app sweep as well as the landing page, and says so:
"Landing first, then a full app sweep."*

**Re-scoped.** This entry was the biggest thing on the list when it was
written, and almost all of it has since shipped: the design system, the landing
rebuild, the deck workspace (its own entry, ticked, and the largest piece of
the app half), project navigation, the report-first entry flow, the briefing
flow, the density sweep's first pass, and 390px verification across every
project page and `SlideEditor.jsx`.

Left at HIGHEST it kept reading as a large blocked project, and it is neither
large nor blocked. What remained was a polish pass with no named defects behind
it — which is the reason it needed a WALK rather than a plan.

**The walk (2026-09-05).** Every route driven and MEASURED rather than read:
contrast against the actual composited background, block-level tap targets,
horizontal overflow, and heading-level skips. Result:

- **Contrast is clean on every route.** Zero text below its WCAG ratio, in the
  app and on the marketing pages. The first pass's work holds.
- **No horizontal overflow and no heading-level skips anywhere.**
- **`#/chat`, `#/decks`, `#/settings` and `#/home` were clean on every measure**
  before this pass touched anything — the deck workspace entry did its job.
- **One real class of defect, in seven places.** Stacked nav columns — the
  footer's three and Legal's four — rendered links at 21px with a 6px gap, a
  27px pitch. Fixed at the container so the gap becomes the children's padding:
  target 21px → 29px, visual rhythm within 2px of what it was. Breadcrumbs on
  three pages had the same problem at 19px.

Two things about the method are worth keeping. The docs table of contents
renders `<button>` and not `<a>`, so the first fix silently skipped the column
with the most entries — the fix *looked* applied and was not, which reading
could not have caught. And the audit's own first output was noise: `#/docs`
reported 22 findings of which 11 were links inline in prose, which WCAG 2.5.8
exempts. **A measure that flags the correct thing is still a bad measure.**

What is left under this entry is now genuinely nothing named. The next thing to
find here needs either a new kind of measurement or a person with an opinion.

The refusal-as-offer is the one piece that genuinely waits, and not on this
entry's direction: it waits on the subscription-vs-credits decision and on
there being a checkout to point at. The half that did not — the usage panel
showing the free trial and how much of it is spent — is done.

**The answers.** Reference: all four of Linear/Vercel, Framer/Gamma,
Stripe/Raycast and Apple, which resolve to one thesis — *the interface is
achromatic; the decks are the colour*. Landing first, then a full app sweep.
Structure: stay on Vite/React (the architecture doc is explicit that the
workload is not serverless-compatible, so Next.js buys structure, not
hosting), rebuild the landing on a new shared token layer rather than
restyling. Imagery: real renders. Motion: rich, with fallbacks. Palette:
light and dark, user-settable, light by default.

**Done.**

- **A real design system.** Full token set for both themes, resolved before
  first paint, with a three-way appearance control in Settings and a quick
  one in the profile popup. Every contrast pair is tokenised — `on-accent`,
  `on-danger` — because the accent inverts wholesale in dark and a literal
  white foreground becomes invisible rather than merely wrong.
- **Landing rebuilt as pinned scenes.** Hero, pipeline, slide vocabulary,
  theme cycle, feature grid, verification. Vertical scroll is the only input;
  nothing has to be clicked or dragged to reveal its content.
- **Real imagery.** `tools/landing.mjs` renders a committed deck across a
  chosen cast and commits the frames — 46 WebP at 0.52 MB. The pipeline scene
  uses hand-written markup of the actual interface instead, so it cannot go
  stale against a product it is drawn from.
- **Two renderer defects found by looking**, one fixed (inverted-panel
  contrast, 17 of 34 themes) and one recorded in `docs/TRAPS.md` (tracked text
  measured in the wrong unit).
- **Some of the app sweep**: three prompts for one decision collapsed to one,
  the mode chip made the mode switch, labels that describe the product rather
  than the data model, the themes page actually showing themes.

**What is left.** The largest piece of the app half is now done — "The deck
workspace — too many doors, no front one" is ticked, and with it the project
navigation, the report-first entry flow, and the phone verification this entry
was still waiting on: every project page and `SlideEditor.jsx` are checked at
390px with no horizontal overflow.

The briefing flow is done (above). What remains under this entry is the rest of
the app's density and hierarchy.

**The density sweep, first pass (2026-09-03).** Every route walked in BOTH
appearance modes, with an in-page audit that computes each text node's colour
against its nearest opaque background and applies the WCAG floor for its size
and weight. Dark mode had never been looked at at all.

- **Contrast is clean**: zero text below its floor across eight routes and the
  four project pages, in light and dark. The token system does its job.
- **One real contrast bug**, and it was a token-layer mistake rather than a
  colour choice: four separator glyphs used `line-strong`, a *border* token, as
  ink — 1.47:1 in light, 1.66:1 in dark, so a theme card's two font names ran
  together with nothing legible between them.
- **One structural bug the contrast audit could not see**: `.slide-frame`
  separated a thumbnail from its card by shadow alone, which dark mode does not
  have, so a dark-ground deck had no edge at 1.34:1. No text, so no contrast
  failure — see `docs/TRAPS.md`.
- **Settings** was sized for the wrong content: Name/Short and
  Department/University shared equal columns, so "EIT" sat in a field five
  times wider than its content while the department name clipped mid-word.
- **The icons were never checked against their own names** — a gear that drew a
  sun, and a collapse/expand pair that drew the same arrow. Both in TRAPS.

What is left: the chat view's outline and editing phases, which need a model to
reach, and the admin page, which has its own entry. The admin page has its own entry now ("The
admin panel, swept"). This box stays unticked until those have had a pass, not
because the design direction is unresolved.

**Briefing flow, first pass — five defects, all found by running it.** None was
visible from the source and none had a failing test; the app was walked from
sign-in to the summary card in hosted mode.

- **Every hosted user was told the install had no gateway key.** `/api/models`
  builds its `auto` only when the key is set and then dropped the `keySet` that
  proved it, so ChatView's `!auto.keySet` was permanently true — a warning
  banner on the empty chat screen offering to fix nothing. The same projection
  dropped `kind`, so a local Ollama printed as "Auto" rather than
  "Local · Ollama". Three of the four consumers read `/api/auto/status`
  instead and were correct, which is what kept it alive. `test/modelchoices.test.js`
  pins both fields and the genuine no-key case.
- **A preset made the briefing ask the same question twice.** The walk shows
  the question at the *effective* step and the answer handler stored `step + 1`,
  so the two drifted the moment anything was skipped: "who is your guide?" was
  asked twice and the research question six times. The skip function was right
  all along — `nextBriefStep()` now owns the advance, and the tests walk the
  whole briefing rather than probing the step function.
- **The first question had one answer.** "Use a saved format, or start fresh?"
  offers only "Start fresh" until the account has saved one, so a new account's
  first interaction with the product was a question that could not be answered
  two ways. Skipped once the list is known to be empty — `presetsStore.isLoaded()`
  exists because an empty cache and an unfetched one look identical, and hiding
  a real choice is the worse mistake.
- **The composer claimed local execution on a hosted box.** "every model call
  stays on this machine" rendered unconditionally, two rows under a header
  badge correctly reading SHARED MODEL. A privacy claim is the one piece of
  copy that must not be approximate.
- **`&amp;` reached the screen.** Entities decode in JSX text and not in a
  quoted string inside `{}`; the two are indistinguishable in a diff.

The collapsed sidebar also had two adjacent controls both named "Settings" —
the gear, and the profile chip that opens a different modal.

**[x] The briefing's shape — built (2026-09-03).** Two forms: a required card
carrying theme, length, density and the research choice with one action, and a
single collapsed optional panel that skips in one click or opens to all ten
fields at once. Two clicks to a deck, against fifteen.

> **Learned.** Two defects fell out of the rework that were not the thing being
> reworked, and both were the same mistake — a value the walk made equivalent
> to another, which stopped being equivalent once the walk went.
>
> `answered` meant "the questions before the cursor". With a walk that is also
> "the questions with an answer"; with a form it is not, because a user can
> fill the last field and leave the first. That equivalence is where the "0
> members / no guide set / no subject set" filler in the summary came from —
> those were never answers, they were positions.
>
> `firstBriefStep()` returned 1 to step over the preset question on an account
> with no presets, and 1 became the *optional tier* — so the briefing opened on
> "anything else?" having asked nothing. A magic number that meant "one
> question in" silently came to mean "one tier in".
>
> And the panel first reported "2 of 10 set" immediately above "the rest stay
> at their defaults", because a suggested title and a branding default both
> carry values. "Has a value" and "the user chose it" are not the same
> question, and the label was asking the second.

**The direction, as agreed before building it.** Fifteen questions,
and a user who answers none still clicks through fifteen cards; the completed
transcript then reads "0 members / no guide set / no subject set / no thesis
set / no audience set", three lines each, above the summary. Three options were
put up — a short form with an "answer more" affordance, a required/optional
split, or leaving the walk and fixing only the summary. **The answer is the
first two combined**, and the reasoning is worth keeping because it is what
makes the combination more than a compromise:

The problem is not the number of questions, it is that every one of them is a
*walk*. A short form alone fixes the entry and risks "answer more" becoming the
same twelve-card walk one step later. A required/optional split alone still
walks the user through the required set for answers that fit on one screen
together. Applying *form rather than walk* to *both* tiers is the actual fix:

- **Required — one compact card**, not a sequence. The answers that genuinely
  change the artefact.
- **Optional — one grouped panel** behind an "add detail" affordance, fillable
  in any order and skippable in a single action rather than card by card.

`BRIEFING_QUESTIONS` is a flat `{ key, ask }` array and `nextBriefStep()`
already owns the advance, so the tier is an additive field rather than a
rewrite. Which questions sit in which tier is the thing to settle when this is
built — `research` in particular changes output quality materially and may not
belong with `guide` and `team`.

Worth stating plainly: this moves the briefing from a conversation toward a
form inside a conversation. That is a change in what the surface *is*, and it
is the intended direction rather than a side effect.

> **Learned.** Four things, all of which cost real time.
>
> **`overflow-x: hidden` is a sticky-killer, and it does it silently.** One
> axis hidden and the other visible is invalid CSS, so the browser promotes
> the visible axis to `auto` — and an element with `overflow-y: auto` is a
> scroll container, which is what `position: sticky` sticks to. Signed out the
> landing was fine; signed in, every pinned scene stuck to a box that was not
> the viewport and the reader scrolled through blank page. Eleven empty
> viewports against none, on the same build. Trying to undo it with
> `overflow-visible` on the same element does not work. A scene's ancestors
> need NO overflow property at all.
>
> **A hook whose effect binds to an element that does not exist yet never
> rebinds.** A scene that returns `null` until its data arrives has no element
> on first render, and a ref's identity never changes — so `[ref]` alone left
> the observer attached to nothing and the scene sat at progress 0 forever.
> That looks exactly like a scene that works but never advances, which is the
> hardest kind of broken to see.
>
> **A heading outside the pinned frame is a screenful of nothing.** The frame
> only begins below the block above it, so at the top of the section the
> content is centred in a box that has barely entered the viewport. Put the
> heading inside the frame it belongs to.
>
> **Measure the ground, not the token.** `swiss-international` declares a
> white page and renders a near-black cover; a plate theme's ground is an
> image no token describes. Both the landing manifest and the theme cards read
> darkness off the painted pixels.

### [x] Hosting blockers — what strands a real user

*Priority: HIGHEST once the front end is done. No model. Nothing here is taste.*

Three gaps that a stranger hits on day one. None is visible in a demo, and all
three are cheap to describe and not cheap to skip.

- **[x] Password reset.** `POST /api/auth/forgot` and `/api/auth/reset`, a
  single-use token stored as its SHA-256 with a 60-minute life, and a
  `#/reset/<token>` screen that renders above the auth gate. Completing one
  kills every session for the account and confirms the address.
- **[x] Email verification.** `verified_at` on users, a 24-hour token sharing
  the same store, `#/verify/<token>`, and a resend for the account's own
  address. An unconfirmed account may sign in, browse, and hold its own BYOK
  key; it may not create or generate anything.
- **[x] The report donor is a state, not a surprise.** `donorStatus()` is read
  at boot, on the admin System tab (which now offers the upload the API has
  always had), and at the *top* of `createReport` — before the research pass
  rather than at the render three steps later.

**The verification gate, as decided.** Auto is blocked because it is the
operator's money; BYOK key management stays open because it is the user's own
credential and storing it costs the box nothing; generation is blocked
regardless of provider. That last one is the part worth writing down. Routing
resolves per request in `src/cloud.js` and falls back, so "your own key may
generate, the shared one may not" leaks the moment a preference resolves to
Auto — and a deck is 5–15 MB of rasters and two LibreOffice passes on the
operator's machine whoever's key paid for the words. One gate at the workspace
entrance cannot leak; a per-provider one cannot help but.

**Look-ahead.** Two later items touch this. Housekeeping has "the report donor
is install-wide; a hosted box serving more than one institution needs it per
account" — so `donorStatus(refDir)` takes its directory as a parameter and
answers per account without changing shape when that lands. "The full
functional sweep" will exercise the reset and confirmation paths in the running
app; they were built to be exercisable there (both were driven end to end
through a real browser against a local SMTP sink, not only by unit test).

> **Learned.** Five things, four of them about where a check belongs.
>
> **A gate stated as a default-deny survives the next route; a list does not.**
> The alternative to `verifiedRequestOnly` — enumerating the fifteen routes that
> currently spend something — is a list that goes stale the first time a
> sixteenth is written, and the failure is silent. "Reading is free, changing
> anything is not" is one sentence, and the test asserts it against routes that
> do not exist yet.
>
> **The donor was checked three steps too late, and so was the briefing.**
> `createReport` ran a web research pass and a full model write before reaching
> the render that needed the template, so a missing `.docx` cost minutes and the
> account's Auto budget to report something knowable before the first request
> went out. The same shape appeared in the UI: the briefing runs entirely in the
> browser, so an unconfirmed account answered five questions before the server
> refused — the same defect spent on the person's time instead of the server's.
> Both fixes are the same move: check at the entrance.
>
> **A "verify your email" gate must degrade to nothing where no email can be
> sent.** `verificationRequired()` is `mailConfigured()`. Anything else means a
> box with no SMTP creates accounts it can never unlock, and the failure is
> invisible until the first stranger signs up. The same reasoning grandfathers
> every account that predates the column: a migration that locks out the people
> already on a running box is worse than the problem it solves.
>
> **"Forgot password" is an enumeration oracle unless every answer is
> identical** — including the *timing*. An SMTP dialogue takes seconds, so
> awaiting the send makes a real address measurably slower than an unknown one
> and hands back exactly what the generic response was hiding. Dispatch, do not
> await. It is also a harassment tool: the per-IP limiter does nothing about one
> inbox being mailbombed from a botnet, so the throttle has to be per address.
>
> **Running it found what the tests could not.** The donor guard was inserted
> into `createDeck` as well as `createReport` — both open with the same two
> lines and a whole-file replace matched both — so generating a *deck* on a box
> with no report template failed with "this server has no report template
> installed". Every unit test passed. It surfaced in the first thirty seconds of
> a real end-to-end run. Three traps from this session are in `docs/TRAPS.md`.

### [x] The deck workspace — too many doors, no front one

*Priority: high. No model. This is the page users actually live in.*

`views/DeckDetail.jsx` was the largest view in the app (~1.8k lines) and had
never been through a design pass. Arriving at a deck presented, before any
content: theme, style and density, Re-sweep, Render/"Up to date", `.pptx`, an
Export menu, and an overflow hiding Clone, Versions and Dark mode — eight
controls, none marked as the one you probably want. Below that a "never
finalised" banner with its own CTA, then three panels (Report, Research,
Speaker script) each an empty state with its own generate button, then the
slide grid. Roughly a dozen competing actions on arrival.

**What it is now: a project of four pages.** `Deck · Report · Research ·
Script`, as plain links under the project title — weight and ink, no pill and
no boxed strip, because a boxed control directly under a title reads as a
second header rather than as a way through one page. All four are always
shown, absent ones dimmer, so a project reads as what it could be and the
navigation does not change shape as the project grows.

They are routes, not tabs (`#/script/<slug>` is new; the other three already
existed), so a link into any of them survives a reload and back walks the
pages you walked.

- **The duplication is gone.** Report and Research were thinner copies of
  views that were already routed, and the deck page linked out to those views
  as well — each artefact had two surfaces. `DeckDetail` lost ~350 lines.
- **One action, chosen by stage.** Render while the render is stale, Download
  when it is not, and *nothing* while the run banner is up — that banner
  already carries the stage's action next to the sentence explaining it.
  Theme, style, density and Re-sweep moved below the navigation, where they
  are the Deck page's controls rather than the project's.
- **The report-first flow was broken, not merely undesigned.** See the Learned
  block.
- **The phone half is done.** All four pages verified at 390px with no
  horizontal overflow, and `SlideEditor.jsx` survives it.

> **Learned.** Three things, none of which were visible from the entry text.
>
> **The sidebar already called these Projects; the view never got the memo —
> and that was a bug, not a naming quibble.** The server has always modelled a
> report-first project (no `deck.yaml`, `report: true`, `slides: 0`), but
> `GET /api/decks/:slug` opens `deck.yaml` unconditionally, so such a project
> 500ed there and the page consumed the failure as a loading skeleton that
> never resolved. A whole entry flow led to a screen that spun forever. The fix
> needed a second, lighter endpoint (`/project`) that answers what a project
> *holds* rather than assuming the deck is the thing that exists.
>
> **A hover-revealed control is not hidden on a phone, it is absent.** The
> per-slide toolbar was `opacity-0 group-hover:opacity-100`, and
> `matchMedia("(hover: hover)")` is false on a touch device — so Edit, Punch
> and Swap were unreachable and the slide editor could not be opened at all.
> The entry predicted `SlideEditor.jsx` would not survive 390px; it survives
> fine, and the real defect was one layer up, in getting to it.
>
> **Two primaries is a shape, not a place.** The first pass moved Render and
> Download into the header as one stage-chosen action — and then the header
> offered "Download .pptx" while the banner below offered "Finalize this deck".
> The same defect the item exists to fix, recreated three inches higher. The
> rule that holds: the action belongs next to the sentence that explains it,
> and whoever has that sentence wins.
>
> Also: four pages that do not share a container width are four screens. They
> were `max-w-6xl` and `max-w-4xl`, so the title and the links jumped sideways
> on every switch.

### [x] Generate a deck and read it — the gateway's own model, run locally

*The item that had been blocked for four sessions. Unblocked not by the gateway
coming back but by `ollama pull qwen3.6:35b-a3b` — the same family and shape the
gateway serves (35.5B, 3B-active MoE, 4-bit), which is what makes it a stand-in
rather than a substitute.*

**Why this is not the local-model shortcut the working agreement warns about.**
That rule is about swapping in a DIFFERENT model, whose output answers a
question nobody asked. This is the same weights at the same bit-width (Q4_K_M
against the gateway's NVFP4). It also declares vision and thinking, so it plays
author, research AND critic — retiring three separate model choices.

Measured on the box it runs on: **100% GPU at 22 GB, 184 tok/s sustained, GPU
68°C at 146 W of a 150 W cap, CPU 79°C against a 105°C ceiling.** No CPU
offload, no kernel compilation. The vLLM route in `docs/LOCAL-MODEL.md` is
therefore **abandoned**: 22 GiB of weights against a laptop GPU already holding
4 GiB means mandatory `--cpu-offload-gb`, and FlashInfer's SM120 JIT compiles
with `nproc` (24) parallel `nvcc` jobs at 2-4 GB each — ~72 GB against 62 GB of
RAM whose only swap is zram, i.e. compressed RAM with no disk to spill to. That
is a hard freeze, and it is what the user reported.

**The deck: 83/100.** A real thesis ("A Technical Audit, Not a Hype Cycle"), a
coherent three-part arc, 100% varied, 90% grounded, and a takeaway that makes a
claim ("Stop Betting on Chemistry. Fund Yield Validation First."). The prose is
good. Three defects came out of reading it, and two are now fixed:

- **A chart whose categories and series disagree in length makes the entire
  `.pptx` unopenable.** Not the chart — LibreOffice refuses the file, and the
  only symptom is "source file could not be loaded". `writeFile()` succeeds, so
  every check upstream was clean. See the entry below.
- **Three of twenty slides had no headline** and rendered as a tall empty band
  above stretched content. `headline` was required on 15 types and optional on
  57. Now required on every content type.
- **The research pass returned majority-junk sources — 16 of 21.** Open; see
  *Research relevance* below.

> **Learned.** **"Generate one deck and read it" was worth four sessions of
> waiting.** Three defects, one of which made the deliverable unopenable, none
> reachable from 618 tests, and all of them found in the first deck. The
> specimen's payloads are hand-written to behave; only a model's payload has the
> shapes a model actually produces.

### [x] Research relevance — 16 of 21 sources were not about the topic

*No model needed to fix. Found by reading the first generated deck's research.*

The corpus for a solid-state battery deck contained Wikipedia's **"India"**
(31,107 words) and **"History of India"** (28,946), four Microsoft *"How to get
help in Windows"* pages, a **Minecraft "Lithium" mod**, **drugs.com** and
**Mayo Clinic** on lithium the psychiatric medication, and DBeaver's download
page. Five of twenty-one sources were about batteries.

The queries are not the problem — `expandQueries` produced good ones
("solid electrolyte ion transport mechanism", "dry electrode coating
manufacturing methods"). One reasonable query, *"India solid state battery
policy framework"*, matched the country article on the word "India" alone.

**The problem is that nothing between the search results and `notes.md` asks
whether a page is about the topic.** `absorb` (`src/ai/research.js`) filters on
`item.ok`, URL dedupe and a per-host cap, and nothing else, so 60,000 words
about India went into the corpus the author reads.

Measured on the real pages, **term DENSITY separates them and term presence does
not**: Wikipedia "India" contains 5 of the 7 topic terms — a presence rule
passes it — but at 0.44 hits per 1000 words against Wikipedia "Solid-state
battery" at 35.55. An 80x margin. A conservative floor (~1.0/1000) drops the
junk with room to spare, and it is topic-agnostic, which the three-layer rule
requires: the code derives the terms from the brief, it does not know the topic.

**Fixed and re-run on the same brief.** `absorb` now scores each fetched page's
topical density against terms derived from the brief and refuses anything below
the floor; off-topic pages are never backfilled, because a thin corpus is a
worse deck and a corpus about the wrong subject is a deck about the wrong
subject.

| | Before | After |
|---|---|---|
| Sources | 21 | 8 |
| Clearly off-topic | **16** | 2 |
| Notable arrivals | — | `energy.gov` "Next-Generation Batteries" |

The corpus is smaller and better: the junk had been occupying the per-query and
per-host budgets that an authoritative source then could not enter. Two mildly
off-topic pages still get through ("Electronics", a project-proposal system) —
the gate turns 31,000 words about India into a page that is merely adjacent,
which is the right order of error.

> **Learned.** **Density, not presence, and the difference is not a detail.**
> Wikipedia's "India" contains five of the brief's seven terms — every
> "mentions the topic" rule keeps it — at 0.4 hits per 1000 words against 35.6
> for a real battery article. An 80x margin invisible to the obvious check.
>
> **A hyphenated compound must be kept whole and never also split.** Splitting
> "solid-state" put "state" in the yardstick, an article about a country of
> states scored seven times higher on it, and the margin between on- and
> off-topic collapsed from 5.8x to 3.9x — enough that the first floor I set let
> every junk page through. The compound is the distinctive term; its halves are
> ordinary words.
>
> **Tune a threshold against the real documents.** Both the split and the floor
> were wrong on the first attempt and right after measuring seven real pages.

### [x] The relevance gate is inoperative on a short page

*No model needed to fix. Found in the research of the second generated deck.*

A follow-on to the entry above, and the same shape of error one level down.
The corpus for a vehicle-to-grid deck came back 6 good sources and one page of
**algebra help** — QuickMath's "Step-by-Step Math Problem Solver", 211 words,
which entered at a density of **4.74** against a floor of 4.0.

It got in on **one** appearance of "integration", in the phrase *"definite and
indefinite integration"*. A homonym, once.

**The floor could not have refused it.** The smallest non-zero density a page of
N words can score is 1000/N, so any page under 250 words clears a floor of 4.0
on a single hit of a single term. The gate was measured against Wikipedia-scale
junk — 31,000 words — and is inoperative on exactly the pages least likely to
be about anything.

Fixed by requiring the evidence as well as the ratio: `RELEVANCE_MIN_HITS = 2`,
the least that can separate a topic from a coincidence. Re-scored against that
run's real corpus, all six on-topic pages keep (8 to 89 hits) and only the
algebra page is refused.

> **Learned.** **A ratio cannot judge a sample too small to have one.** The
> quantisation of a rate is invisible when you calibrate on large documents:
> every measurement behind `RELEVANCE_FLOOR` was taken on pages of 17,000 to
> 31,000 words, where one hit moves the score by 0.03. On a 211-word page one
> hit moves it by 4.74 — past the floor by itself. When a threshold is a rate,
> ask what its smallest possible non-zero value is at the smallest input you
> will ever hand it.

### [x] A plan the model did not write, padded until it looked like one

*Found by generating with a local model. `src/ai/generate.js`.*

Three defects in the outline stage, all invisible downstream, all found by
running the planner repeatedly on one brief rather than once.

**The grammar offered a stub and the model took it.** `slides` was bounded
`minItems: 3`, and a constrained decoder takes the earliest exit a grammar
allows: two outlines in nine came back **exactly three slides** — the minimum,
not a coincidence. Every array in that schema has a documented `maxItems`
because an unbounded array runs away; the mirror failure had no symptom, so
nothing set the other bound to anything meaningful.

**And `mintContentSlides` hid it.** A stub reached the human gate looking whole
— 19 slides, four named parts — because the mint filled the promised sixteen
content slides with **fifteen identically-worded specs**, all in section 0. The
rescue was written for a small deficit (11 members, 10 slides) and has no
ceiling, so it will fabricate an entire deck. Nothing reported the difference.

The floor is now what the deck already promises: the content count the mint
would otherwise fabricate, plus a title and a closing. A thin answer is
re-asked once and the better attempt kept. `stats` carries `plannedByModel` and
`minted` so a caller can say when a plan is mostly ours.

**A slide could name a part that was never declared.** `sections` is capped at
the deck's section count; a slide's `section` index was bounded by a constant 7.
The model used indices 4 and 5 in a four-part plan and the structure pass
opened them as "Open part 6." — a divider for a part with no label, no place in
the arc and no member presenting it. Now bounded by the same cap.

**An opener without an index stopped being an opener.** `section` is optional,
and a model that named what a part argues while omitting the index cost the
deck the divider it wrote: `ensureStructuralSlides` matches openers by index,
matched nothing, and inserted a second generic divider. Eight dividers on a
four-part plan — "Announce Part One: idle buses as an untapped grid resource"
followed immediately by "Open the part on Grid Opportunity". Sections are now
filled in before the structure pass: a divider takes the section of the content
it opens, everything else carries the previous slide's forward.

| Six samples, same brief | Before | After |
|---|---|---|
| Stub outlines (exactly 3 slides) | 2 of 9 | 0 of 6 |
| Content slides planned by the model | 1-19 | 13-17 |
| Content slides minted | 0-15 | 0-3 |
| Sections used / declared | 5-6 / 4 | 4 / 4 |

> **Learned.** **A result sitting exactly ON a bound is the grammar's choice,
> not the model's.** Both stubs were three slides long and `minItems` was 3.
> That equality is the whole diagnosis, and it is only visible if you record
> the bound next to the result — the plan on disk looked like a 19-slide deck.
>
> **Sample a model stage before believing one run of it.** The first outline
> was a stub and the second was excellent; either alone would have been the
> wrong conclusion. Nine samples cost twenty minutes and turned "the model is
> bad at planning" into a rate — 2 in 9 — with a mechanical cause.
>
> **A padding routine must report how much it padded.** The mint is right to
> exist and was right about the deficit it was written for. What made this a
> silent failure rather than a visible one is that nothing downstream could
> tell a plan the model wrote from a plan it did not.

### [x] The first deck generated for a team, and the first critic loop watched

*The session item. Local `qwen3.6:35b-a3b`, 22 slides, 4-member team,
`--slides-per-member 4 --images --critic`. Roughly two hours end to end on this
box, ~3 minutes per slide-write call.*

**Presenter assignment works.** Verified by rendering, not by reading code: the
title slide carries "Group 7 — Aarti Deshmukh (TCE21-014) · Rahul Mehta …", every
content slide's footer carries the one member who presents it, and section
dividers carry only the slide number. Four members over sixteen content slides,
contiguous blocks, dividers unassigned. This had never rendered before — every
deck the project had generated showed `Presenter: —`.

**The critic works, and it earns its place.** One finding in round 1, and it was
true: slide 10, a feature-grid, *"the text 'Centers marginalized groups in site
selection criteri' is cut off at the end of the line"*. Read off the rendered
PNG by a vision model, on a deck where every mechanical check was clean.

Both of the defects behind that finding are in their own entries above and
below. The short version:

- The text was cut **by the decoding grammar**, at exactly the 53-character cap
  — three of that slide's four card bodies sat on the cap mid-word. The
  field-length pass had already found and correctly rewritten all of them, and
  then discarded its own work on a whole-deck validation gate.
- **The critic's fix could not have succeeded.** `runTurn` builds its ops
  grammar with no type restriction, and `buildOpsSchema` merges every type's
  properties by overwrite. Thirteen types declare `items`; the last one wins.
  So the model was asked to repair a `feature-grid` while the grammar required
  `contact`'s `{label, value}` items — and the failure surfaced as "slide 10
  (type: feature-grid): missing required field \"title\"". Twelve property
  names collide this way (`cards`, `body`, `rows`, `steps`, `events`, `nodes`,
  `entries`, `stages`, `columns`, `left`, `right`, `items`), and `items` alone
  has eight distinct element shapes. **Open — the fix shape is a decision, see
  the entry below.**

**The image supply had one note to work with, on the title slide.** The whole
22-slide deck carried a single `[image]` note and it was on `title`, which
cannot hold one. Structural finding alongside it: of 73 slide types, exactly
**one** (`testimonial`) has an optional `image` field a supply can fill in
place. Everything else must be promoted to `image-text`, which is only lossless
from `bullets` / `numbered-list` / `takeaway` with at most 4 items of at most
180 characters. See the image-seating entry.

> **Learned.** **The critic is worth its cost, and not for the reason the entry
> assumed.** It was built to catch what the fitter's measurements cannot see.
> What it actually caught was a defect three separate mechanical passes had
> already found or should have: the grammar cut the text, the field-length pass
> repaired it, and the repair was thrown away. The critic was the only thing in
> the pipeline reading the *output* rather than the intermediate — which is the
> argument for it, restated in a way no test could have.
>
> **A vision model reporting a specific quoted string is a defect you can
> trust.** The finding named the card, quoted the truncated text, and said what
> was missing. That is checkable against the deck in seconds, which is what
> makes a critic finding actionable rather than an opinion to be argued with.
>
> **Watch what it says before trusting what it changes** was the right
> instruction. The finding was correct and the fix was impossible, and only one
> of those is visible from the report line.

### [x] Image seating, part two: the chain from plan to picture

*The follow-on session. Everything below was found by running the chain end to
end for the first time, and every link in it was broken.*

The type built the day before worked. Nothing that had to reach it did.

**The planner could not spell it.** `type` in the outline grammar was capped at
16 characters, and `illustrated-points` is 18 — decoding stops mid-name, the
truncated string matches no type, and the coercion turns it into `bullets`. Two
existing types were in the same position and always had been:
`metric-comparison` (17) and `layered-architecture` (20). **Neither had ever
been plannable**, and both appeared in samples within minutes of the fix.

**The catalogue told the model it was an escape hatch.** Types with no family
are announced as "ESCAPE HATCH (rasterised, text not editable)", a line meant
for `freeform` alone. `cards` was in there too, and had been all along.

**Filed under the wrong family, it inherited a prohibition.** Grouped with
"Image & Visual" it was caught by "avoid image-requiring types, you have no file
to name" — it is a list type whose picture is optional, and it is filed under
List & Grid now.

**And with all three fixed the model still would not choose it.** Zero across
seven samples and three promptings. Told to "include two or three" it complied
and the deck's variety collapsed from 17 distinct types to 10, with up to seven
charts. So the seat is assigned after the outline returns, the way presenters
and the structure contract already are — one per section, three per deck, only
on list-shaped beats that look showable, and none at all for an abstract topic.

**The writer never asked for a picture.** It produced a good slide and no
`[image]` note, so the supply had nothing to look for. An empty seat is the
request.

**A headline is not an image query**, and this is the part worth remembering.
Searched as a picture, "The Physical Anatomy of a V2G Bus Depot" returned:

| Query it degraded to | What came back |
|---|---|
| (headline, unguarded) | the planet Jupiter |
| `anatomy` | an 1898 lithograph of human anatomy |
| `bus` | an abandoned bus in the Atacama desert |
| `fermata` | a musical notation mark |
| `school charging` | a school building in Hurricane Sandy |

Five wrong pictures, every one correctly licensed and high resolution, because
`rankCandidates` sorted by licence tier and pixel width and **nothing asked
whether the picture was of the thing**. What to photograph is now asked of the
utility role as a literal six-word subject (with a minimum length, because told
"six words at most" it answered "bus"), relevance is the primary sort key with a
majority-of-subject floor, and the ladder no longer degrades to a single word.

Live after: "electric bus charging station" resolves to a charging station for
city electric buses, solar panels to rooftop solar panels, wind turbines to wind
turbines — and the V2G depot slide keeps its empty seat, which renders as the
ordinary list it already is.

> **Learned.** **Three separate gates all made the right answer unrepresentable,
> and each one looked like taste.** A planner that never picks a type, a model
> that never asks for a picture, a search that returns something odd — all three
> read as judgement until you check whether the thing was possible. Ask "could
> it have done this?" before "why didn't it?".
>
> **A default branch that ASSERTS something is different from one that
> collects.** "Everything with no family" was fine as a bucket; describing its
> contents as rasterised and uneditable made it a lie about `cards` for however
> long that has been true.
>
> **The asymmetry decides the threshold.** A wrong picture ships on a submitted
> deck. A refused one leaves a seat that renders as an ordinary list. Once that
> is stated the tuning stops being a judgement call: bias hard towards refusing,
> and treat a low fill rate as the intended outcome rather than a failure.
>
> **Five wrong pictures in a row is a design signal, not five bugs.** Each one
> could have been patched with a narrower threshold. What they had in common was
> that no stage ever compared the result with the request.

### [x] Image seating — there was nowhere to put a picture

*Decided with the numbers in hand, then built. Schema, layout, planner.*

The last handoff predicted "if they keep landing on 5- and 6-bullet slides, the
answer is a new slide type, not a looser rule". The measurement came back worse
than that: the whole 22-slide deck carried **one** `[image]` note and it was on
the **title** slide. Structurally, of 73 types exactly **one** (`testimonial`)
declared an optional `image` field — the only shape `imageSeat` can fill in
place. Everything else requires its picture, and the writer is explicitly told
to avoid those because it has no file to name.

So the rule was not too tight. **There was nowhere to put a picture**, and the
`[image]` note was the writer's only way of saying it wanted one, arriving after
the type had already been chosen for other reasons.

Both halves are now built:

- **`illustrated-points`** — headline plus three to six points, image OPTIONAL.
  The writer produces it empty and the slide is complete, rendering as a
  full-width list; a supply fills the same slide later and the points move to a
  column. Five points survive where `image-text` caps its body at four.
- **The planner chooses it**, in the outline, for a beat a picture genuinely
  helps — with a ceiling, since a deck of them is a slideshow. The writer's
  `[image]` instruction is now conditional on whether the slide's type can
  actually carry one, derived from the schema by the same rule the supply uses.

Clean across 34 themes x 74 types, `drawcheck`, `textcheck`, and `capfit` at
100% together. **Not yet seen end to end with a model** — the planner half needs
one generation to confirm the type is chosen at a sensible rate.

> **Learned.** **"The rule is too tight" and "there is nowhere to put it" look
> identical from the skip list.** Every skipped note said `type "X" cannot carry
> an image without losing content`, which reads as a promotion rule being fussy.
> The question that separated them was not about the rule at all: how many types
> have a seat? One. Count the capacity before tuning the gate.
>
> **A type that renders two ways gives the sweeps a choice, and they can only
> see one.** The specimen carries the filled state because that is where the
> risk is — a narrowed column is where points overflow, and `caption` exists
> only in that branch. Choosing the other state left `caption` a field nothing
> had ever rendered, which `drawcheck` said out loud.
>
> **Branch on what was asked for, not on what resolved.** Treating an
> unresolvable image as "no image" dropped the caption silently — a credit
> vanishing with the picture it credits.

### [~] A turn's grammar is built from every type at once, so it fits almost none

*Priority: medium — the critic path is fixed, chat is not. Found by watching the
critic fail to apply a correct finding. `buildOpsSchema` in `src/ai/ops.js`.*

`runTurn` — the primitive under chat, the critic's fix pass and generation —
builds its ops schema with no `onlyTypes`, so `buildOpsSchema` walks every
type's `then.properties` and assigns them into one flat object:

```js
for (const [name, spec] of Object.entries(rule.then?.properties ?? {})) {
  props[name] = deref(spec);      // last type to declare `items` wins
}
```

Thirteen types declare `items`. The last one to be walked is `contact`, so
every multi-type turn carries `items: array<{label, value}>` — and a model
asked to patch a `feature-grid` is *forced* by the grammar to emit the wrong
shape. Observed exactly this way: the critic found a real clipped card body on
slide 10 and its fix failed validation with `missing required field "title"`.
The model did not get it wrong. The right answer was unrepresentable.

Twelve property names collide: `items` (8 distinct element shapes), `cards`,
`body` (string vs array), `rows`, `steps`, `events`, `nodes`, `entries`,
`stages`, `columns`, `left`, `right`. Only a turn that happens to touch the
winning type gets a correct grammar.

**Re-measured, and it is worse than that.** Generated from the schema rather
than counted by hand: **22** property names are declared by more than one type,
and `items` by **thirteen** types with **thirteen distinct** element shapes.
`body` has 4 shapes across 10 types, `headline` 5 across 6, `label` 6 across 6.
Against the one real generated deck on disk, an unscoped turn is handed the
wrong shapes for **10 of its 22 slides**.

**This is not only the critic.** Chat is the same primitive, and the product
vision puts the chat panel at the centre — "edit the deck the way you would
talk to Gamma". Every chat instruction that patches one of those thirteen types
is fighting the same grammar.

Three shapes for the fix, and they are materially different work:

1. **[x] Scope the turn to the types it touches.** *Done — `runTurn` takes
   `onlyTypes` and the critic passes the types of the slides its findings name.
   Unscoped turns are unchanged, so chat may still write any type.* This was the
   agreed direction. It fixes the critic and leaves the general merge wrong for
   any turn spanning several types, which is what the two options below are for.

1b. **[x] Derive the scope from the selection chat already has.** *Done.* The
   panel's selection reached `runTurn` as `onlySlides` and was used only to
   filter ops AFTER the model answered — while the grammar it answered against
   was still the flat merge. A selection names slides and a slide names its
   type, so the types a turn may PATCH were known all along. New `patchTypes`
   narrows only the patch key space: a full `slide` carries its own `type` and
   must stay unrestricted, because `scopeOpsToSelection` lets append and insert
   through and a turn scoped to slide 10 may still be asked to add a chart.
   **10 of 22 wrong → 0 of 22**, and a single-slide selection cuts the patch key
   space from 82 keys to 9. This is the majority of real chat usage — select a
   slide, ask for a change — and it needed no grammar-shape change, only a
   narrower one, which is the direction the module's own notes call safe.

   What it does NOT fix: a chat turn with no selection ("make the whole deck
   punchier"), which still gets the flat merge. That is what 2 and 3 remain for.
2. **Merge permissively instead of by overwrite.** Union the properties of
   same-named fields and reduce `required` to the intersection, so every type's
   shape is representable and `validateDeck` plus the repair loop enforce which
   one was correct. Fixes chat and the critic together; loosens the grammar,
   which is the thing that keeps constrained decoding on-distribution.
3. **Make `patch` type-conditional.** Closest to correct and hardest: a patch
   carries no `type`, and the target's type is only known from `index`, so the
   grammar cannot condition on it without restructuring the op.

> **Note for whoever takes this.** The measurement is already done — the
> collision table above is generated from the schema, and
> `buildOpsSchema(ds, {slideCount: 22})` versus
> `buildOpsSchema(ds, {slideCount: 22, onlyTypes: ["feature-grid"]})` shows the
> two grammars side by side in one call. `test/ops.test.js` now derives the
> collision set rather than hard-coding it, so the numbers above cannot go
> stale without a test noticing.
>
> **Options 2 and 3 change the SHAPE of the grammar** — an `anyOf` union per
> colliding name, or a discriminated `oneOf` per type — and this module's
> history is a list of grammars that die silently rather than loudly
> ("Ollama's decoding grammar silently dies at maxLength 2000"; "a surviving
> `$ref` fails the whole request"). Neither should land without a model to run
> it against. Option 1b was taken instead precisely because narrowing an
> existing shape is the one move that cannot introduce a new one.

### [x] The critic's fixes never reached the file anyone opens

*Found while running the critic loop for the first time. `src/ai/pipeline.js`.*

`critiqueDeck` renders inside its own loop, so the `.pptx` was the deck the
critic finished with. Finalize then kept editing that deck — the fit trim, the
grounding pass and the presenter re-assignment all run on its output — and
nothing drew it again. Whenever a fix landed, the artefact on disk was a
different deck from the `deck.yaml` beside it.

**The presenter half is the one that would have shipped.** The critic's fix
goes through the ops layer, which does not carry `presenter`, so the rewrite
drops it; finalize re-assigns and persists, and the code says so in its own
comment. What the comment does not say is that nothing renders afterwards. And
a slide with no presenter does not draw an empty footer — `applyContentChrome`
falls back to every presenting member joined by "·" — so a deck with the defect
does not look broken. It looks like a deck where all four people present every
slide.

Now redrawn, but only when those passes actually moved the deck, so a clean
critic round costs nothing. `critique` is injectable into `finalizeDeck` for
the same reason `chat` is.

> **Learned.** **A fallback can make a defect look like a design.** The failing
> render was legible, plausible and wrong: "Ada Lovelace · Alan Turing" on every
> slide reads as a deliberate choice, not as a slide that lost its presenter.
> The first version of the test asserted the right name was *present* on the
> slide and passed against the broken code — the roster contains every name, so
> containment can never fail. The assertion that works is that the OTHER names
> are absent.
>
> **A stub that skips what the real collaborator does tests the stub.** The
> first critic stub returned an edited deck without rendering it, so it failed
> against the fixed code for a reason production never has. Making it render —
> and drop `presenter`, as the ops layer really does — is what turned it into a
> test of the defect.

### [x] Chart colours — the monochrome premise was stale, the pie was not

*No model, renderer. Opened as "monochrome charts need pattern fills"; that
turned out to be the wrong problem, and measuring first found the right one.*

**What the entry assumed, and why it no longer held.** It was written when
charts borrowed the UI palette and `high-contrast-mono` drew three identical
black series. `src/chartpalette.js` fixed that, and the theme now declares a
six-colour *chromatic* chart palette of its own. Today there is exactly one
monochrome theme in 34, it authors its own series colours, and the derived grey
ramp is therefore never used by anything shipped. There was no monochrome chart
to fix.

**What was actually broken** — and both defects are reachable only through a
pie, because a pie's colours come from its **categories**, which the schema does
not cap, while `series` is capped at four:

- **A declared palette was cycled**, `declared[i % len]`. `high-contrast-mono`
  declares six, so an eight-slice pie drew slices 7 and 8 in exactly the colours
  of 1 and 2. Measured across all 34 themes at 4, 8 and 12 slices: **8 identical
  colour pairs**. A wrapped entry now shifts value and keeps the author's hue.
- **The derived ramp maximised hue gap** and alternated lightness by index
  parity, so two entries an even number apart could land in the same hue region
  at identical lightness — a twelve-slice pie drew two greens at ΔE 6. It now
  searches hue and lightness together, scored on CIE76 distance.

Worst perceptual distance across every theme and slice count: **0.0 → 13.1**,
zero identical pairs. Rendered and looked at: a ten-slice pie and a four-series
bar on `bauhaus`. `themematrix` clean across 34.

**Pattern fills were not built, and should not be for this.** pptxgenjs 4.0.1
has no pattern-fill support at all (zero occurrences of `pattFill`), so it means
post-processing the chart XML inside the `.pptx`. That is real work for a
premise that no longer exists. It remains a genuine *accessibility* idea —
greyscale printing and colour-vision deficiency — and belongs in its own entry
if it is wanted, not as the fix for a colour-crowding problem that colour
solved.

> **Learned.** **Measure the premise before building the fix.** The entry named
> a mechanism (pattern fills) for a condition (too few greys) that had been
> resolved by other work months earlier, and building it would have been effort
> spent on nothing while the actual defect — identical pie slices — sat
> unnoticed in the same file.
>
> **WCAG contrast is the wrong metric for a categorical palette.** It is a
> luminance ratio, so red and blue at equal lightness score 1.0 while being
> instantly distinguishable. The first measurement here used it and reported 132
> "near-identical" combinations that were nothing of the sort. ΔE is the right
> tool, and switching the picker's objective to it fixed the crowding as a side
> effect of measuring it honestly.
>
> **The test asserted the bug.** `// It cycles rather than running out` was
> written as intended behaviour, which is why nothing ever caught the repeated
> slices.

### [x] Bulk account cleanup, behind a dry run and a typed phrase

*No model. Held back from the admin sweep until its shape was agreed, because
the safe version and the dangerous version look identical from the outside.*

116 accounts on the dev box, almost all throwaway, deletable only one
`window.confirm` at a time. The obvious fix — delete everything matching the
search box — is also the one that wipes real accounts when the filter is wrong.

**The danger is not the wrong number, it is a filter matching more than the
operator read.** So `POST /api/admin/users/cleanup/preview` returns the whole
list, not a count, groups every spared account by why it was spared, and hands
back a token bound to **that exact set** rather than to the filter that produced
it. The confirm re-derives the selection server-side and refuses unless it still
hashes to the same token, so a signup, a new deck or a promotion between the two
steps sends the operator back to read the list again. The typed phrase carries
the count (`delete 110 accounts`), so a stale one cannot approve a larger set.

**Four vetoes the caller cannot switch off**: admins, whoever is signed in,
anyone who owns a deck, anyone who has generated — plus a seven-day age floor
that may be raised and never lowered.

The deck rule is the one worth naming. `deleteUserAccount` removes the user row
and everything that cascades from it (sessions, BYOK keys, prefs, usage) and
**nothing removes their decks**: `meta.owner` would go on naming an account that
no longer exists, `canAccessDeck` would show the folder to nobody but an admin,
and it would sit on the volume forever. So an account that owns a deck is dealt
with deliberately, one at a time, and this pass will not touch it. On this box
that costs nothing — 110 of 116 accounts own nothing at all.

> **Learned.** **A dry run that reports a number is not a dry run.** The whole
> value is in the operator reading the actual list, so the count is the least
> useful thing the preview returns — and binding the confirmation to the *set*
> rather than the *filter* is what makes the reading mean something. A token
> over the filter would have re-authorised a different list every time the
> world moved underneath it, which is exactly the failure the dry run exists to
> prevent.
>
> **Run the delete, then go looking for what it left.** The cleanup ran cleanly
> — 110 accounts, zero orphaned decks, because that rule was enforced — and left
> exactly one thing behind: a per-account identity file, keyed by a hash of an
> email that no longer resolves to anyone. The cascade list tells you what the
> *database* cleans up, not what the *feature* owns; brand marks and the report
> donor were in the same position and were the larger leak. `deleteUserAccount`
> now removes all three.
>
> Also: **the interesting half of a destructive selection is what it excluded.**
> Grouping the spared accounts by reason turned an unreadable 112-line list into
> two chips, and it is where the deck-orphaning rule became visible as a rule
> rather than a footnote.

### [x] Operating settings and the gateway key, changeable from the panel

*No model. The natural follow-on from the sweep: the sweep made the controls
visible, and visible read-only settings invite the question of why they cannot
be changed.*

Retention, signup and the spend caps were env-only, so changing one number on a
box somebody is using meant a container restart. Worse, the sweep scheduler was
armed only when `FORGE_SWEEP_DAYS` was set **at boot**, so turning retention on
at runtime would have scheduled nothing at all. The tick is now unconditional
and reads the setting when it fires; with retention off it does nothing.

`src/runtime.js` owns the settings and the precedence, and the precedence is the
whole design — **it runs opposite ways for settings and for secrets, on
purpose**:

| | Wins | Why |
|---|---|---|
| Operating settings | **stored** over env | a setting that cannot change at runtime is the problem being solved |
| Secrets (gateway key) | **env** over stored | a key rotated in the deployment must beat one typed into a browser months ago; rotation cannot depend on clearing a row |

The cost of the first direction is that a stored value shadows a deploy-time
change, so nothing is silent: every value reports whether it came from the
panel, the environment or the default, names the env var it is suppressing, and
can be reset back to it.

**The gateway key is write-only.** Nothing returns a key to the browser, so an
XSS on the admin page cannot take one. The status carries whether a key is set,
which source is live, and the last four characters — enough to tell two keys
apart, not enough to be one. It refuses to pretend when `FORGE_KEY_PEPPER` is
unset: the encryption key would be a constant published in this repository, and
hosted mode already throws rather than store under it.

Also corrected: the hosted caption claimed *"env still wins on deploy"* while
`isHosted()` gives `config/hosted.json` precedence over `FORGE_HOSTED` —
backwards, on exactly the sentence an operator would rely on during a deploy.

> **Learned.** **Ask which direction each kind of value should resolve, and say
> so out loud.** Both directions are defensible and the codebase already had one
> of each — `hosted.json` overriding env, keys resolving env-first — with
> nothing naming the distinction, and a UI caption asserting the opposite of
> what the code did. The rule that survives is: *configuration* wants to be
> changeable at runtime, *credentials* want to be owned by the deployment.
> Making a setting editable is the easy half; deciding what beats what, and
> showing it, is the part that stops a deploy from silently doing nothing.

### [x] The admin panel, swept

*No model. Driven in a real browser, both appearance modes, every tab, against
the questions the entry named: is anything broken, who is using this, what is it
costing, and what do I do about it.*

**Three things the panel stated that were not true.**

- **Storage counted `out/deck.pptx` alone.** A deck runs 5-15 MB and the preview
  PNGs are nearly all of it, so the card read 23.8 MB on a box holding 79 — and
  `DEPLOY.md` names storage as the constraint that runs out first. It sums the
  deck folder now. (`decks/.specimen-cache` is a 608 MB dev artefact and is
  correctly outside the count; an early reading of this bug that included it
  was wrong by an order of magnitude.)
- **"Model calls" was the exact misreading `src/limits.js` warns about** in its
  own header: one recorded event is one pipeline operation and makes many model
  calls behind it. Analytics already called the same number "requests", so the
  panel contradicted itself across two tabs. Both say **Auto runs**.
- **`weeklyTokens` is a cap nothing can reach.** No call site records a token
  count — every one passes 0 — so the limit can never fire and the Tokens
  metric was permanently `0k`. Marked inert rather than printed like a live cap,
  because a limit that cannot fire reads as protection that is not there.

**Two blind spots that only matter on a deployment.**

- **`FORGE_SWEEP_DAYS` and `FORGE_OPEN_REGISTRATION`** are two of the three
  operating controls `DEPLOY.md` names, and neither appeared on any screen.
  Retention is off unless somebody set it, so a box keeps every deck forever and
  nothing said so. A **System → Operating controls** panel now reports all three
  and warns when retention is off.
- **`pruneAutoEvents()` was written when the table was added and never called
  from anywhere.** Every quota event this install has recorded is still in the
  database, in the same SQLite file as accounts and sessions. Now runs at boot
  and daily, deliberately not tied to the deck sweep, which only runs when
  `FORGE_SWEEP_DAYS` is set.

**The page was slowest exactly when it mattered.** `autoHealth` already had a
stale-while-revalidate with the right reasoning written above it, and it covered
every case but a cold cache — where there is nothing stale to serve, so the
request awaited the full probe. That is 20.6s on the first load after a restart,
on the first page an operator opens when the gateway is down. Cold reads report
"checking" and the probe lands for the next one: **20.6s to 0.10s**. Also
`df` ran through `execSync`, stalling every other request on the box, and
labelling ten usage bars cost one `getUserId` per registered account — 116
queries for ten rows.

**Repetition removed.** The header badge repeated the two cards beneath it; the
Overview explained hosted/local without carrying the control while System
explains it beside the switch; the header carried a third copy of that switch;
Analytics printed the limits as a summary card immediately above the same limits
as a grid; the RBAC paragraph appeared on two tabs. The header subtitle was
implementation notes and now says what the page is for.

**The missing verb.** The operator's vocabulary was find, promote, delete —
the entry called this out and it was the real gap. A quota is a cost control
rather than a punishment and it had no remedy: a run that failed after the
budget was taken, a shared demo machine, or somebody who has to finish today all
reached the same dead end, and deleting the account was the only lever. The
users list now carries each account's window and weekly spend against the cap
(two queries, not one per account) and an account that has spent something can
be zeroed.

**Not done, deliberately.** Bulk user cleanup — this box carries 116 accounts,
almost all throwaway, and deleting them is one `window.confirm` at a time. A
filter-scoped bulk delete is the obvious fix and also the one that wipes real
accounts when the filter is wrong, so it wants a design (dry-run count, typed
confirmation) rather than a button. `/api/admin/stats` still walks every deck
directory per request; that is now a cheap walk (0.04s across 683 MB) but it is
still the wrong shape at a thousand decks. `window.alert`/`window.confirm` are
still the error and confirm surface, and the hosted toggle still hard-reloads
after a magic 500ms.

> **Learned.** Three.
>
> **The panel's own source warned about its worst label.** `src/limits.js`
> opens by saying these events are pipeline operations, not model calls, and
> that reading them as calls makes every number look an order of magnitude
> tighter — and the card above them said "Model calls". A doc comment one file
> away is not a defence; the two tabs disagreeing with each other is what makes
> it findable.
>
> **A cache that covers the common case can still be worst at the worst
> moment.** The health probe was cached with exactly the right reasoning
> written above it, and the reasoning had a hole precisely where the cache was
> empty — the first load after a restart, which is what an operator does when
> something is wrong.
>
> **Measure the thing you are about to claim.** The storage bug was real at
> 3.3x, and the first measurement said 28.8x because it swept in a 608 MB
> specimen cache that is not deck storage at all. The fix did not change; the
> number reported to a human would have been wrong.

### [~] Reports — structure, and the wait

*Priority: medium. The speed half needs no model — **and is done**.*

Two complaints. The output does not feel good, which is a content and structure
question and **still open** — it needs a model and a real read of what the
sections say. And generation feels slow, which was measurable today.

**The wait — done.** Profiled against a real 8-section report rather than
guessed at:

| phase | before | after |
|---|---|---|
| `.docx` in the user's hands | **16.9s** | **6.7s** |
| page images on screen | (same wait) | +7.7s, after the download |

Two findings, neither of which the entry predicted. First, the "two LibreOffice
passes" are not both in the renderer: `renderReport` starts LibreOffice once,
for the TOC page numbers, and the *second* start is `reportPreview` rasterising
the finished document — a picture of a file the user already had, which they
waited for before getting it. Splitting `POST /report/render` from
`POST /report/preview` is the whole 10s. Second, `libreofficeToPdf` built a
fresh LibreOffice profile on every call and deleted it after, paying setup
every time: ~0.8s of a ~7s conversion, which every rasterising sweep also pays
per render.

**What is left: the structure half.** Whether the report says anything worth
reading. Needs a model and a genuine read of the output, not a profile.

> **Learned.** **Profile before believing the entry.** This one named "two
> LibreOffice passes for the table-of-contents page numbers" as the cost. The
> TOC pass is one start, it is unavoidable without a layout engine, and it was
> never the part worth attacking — the preview was, and the entry did not
> mention it. Ten seconds of a sixteen-second wait was spent on something
> nobody had asked to wait for.
>
> **"Ready" is a claim about the deliverable, not about the pipeline.** The
> file existed at 7.6s and the route held it back for another 9.3s so it could
> return everything at once. Returning what exists when it exists is not an
> optimisation, it is the difference between a wait and a hang.

### [~] The generated deck and report, judged by looking

*Priority: high. Generation exercised on local Ollama; the gateway was down.*

The first pass where a deck AND its report were generated end to end and then
read page by page. Seven defects, none of which any check reported, and none
visible without rendering real generated content:

| what | where |
|---|---|
| Raw JSON typeset into the report body | `assembleReport` |
| Reference ran 600 chars of `[Google Scholar] [PubMed]` loop | `cleanReference` |
| 6 of 9 speaker notes cut mid-word at their cap | `healCutField` |
| 4 of 14 slides lost `section`, so the eyebrow drew no label | `generateDeck` |
| A heading rule drawn under an absent heading | `drawHeading` |
| `framework` stranded its slack as a dead bottom third | `layouts.framework` |
| `flow` labels floated 1.5in clear of the chips they name | `layouts.flow` |

Plus one that only a fresh deck could show: a deck is trimmed to fit the theme
it was generated with and rendered in whichever of the 34 a user picks. The
generated deck was clean in its own theme and lost thirteen text elements below
the readable floor across six others. `trimDeckToFit` now fits the gallery, for
2.7% of the deck's characters.

**Post-generation actions, swept.** Every path a user takes after the deck
exists was exercised on the real deck:

- **Theme switch** — rendered across the gallery. sci-fi-hud broke `<1000h`
  into "<1000 / h" and printed a caption on top of "commercializat / ion".
  Both fixed; the deck is trimmed for every theme now.
- **Slide-type change** — all 1008 slide x type pairs through
  `compatibleRemap`. 10 have a deterministic map and the rest correctly fall
  through to the model. One remap is structurally short of a field, and
  `convertSlide` already validates and falls through for exactly that, so it
  is handled rather than broken.
- **Chat edit on a named slide** — wrote a `bullets` array onto a before-after
  slide and reported success while the render was identical. Fixed.
- **Report at full depth** — 10 pages, which is the shape expected; `full` is
  already the default in both the CLI and the briefing, so the 4-page result
  earlier was the explicit `--depth brief`. Its Abstract carried a data table.
  Fixed.

**Answers to the three "does it actually work" questions.**

- **Theme change, any to any.** Swept the real deck across all 34. Before the
  cross-theme trim: 28 clean. After it: **31 of 34**, and all four remaining
  failures were the same thing — the deck TITLE overflowing the title slide's
  `display` role. Measured: a title fits every theme at 52 characters and fails
  on three by 56, even all-caps. The outline grammar allowed 90 and the real
  deck came back with 69. Cap cut to 52 in the GRAMMAR only, never in
  deck.schema.json — tightening the validation cap makes every edit on an
  existing deck fail, because a chat or coherence turn validates the whole deck
  and would reject an unrelated fix over a title written under the old cap.
- **Slide-type change, per slide.** All 1008 pairs through the deterministic
  `compatibleRemap`: 10 map losslessly, the rest correctly return null and fall
  to the model. Six representative model conversions run for real (bullets →
  cards/timeline, stats → bullets, chart → bullets, framework → cards,
  feature-grid → cards): all six valid, section and presenter preserved,
  content genuinely rewritten for the target type. This path is sound.
- **Chat with slides selected.** It worked only by persuasion. The selection
  reached the model as prose and nothing enforced it, so a turn could and did
  edit the wrong slide while reporting success. The selection now travels as
  data and an op outside it is refused. Also fixed alongside: a turn could
  write one type's fields onto another's slide, which validated and rendered
  identically.

**The chat, exercised for real.** Single-slide and multi-slide selections run
against the generated deck, not simulated:

- **Targeting is right.** A two-slide selection changed exactly those two;
  headlines and sections preserved on both.
- **Extent.** The turn's vocabulary is `set_meta` (deck title, subtitle, theme,
  section names) plus append / insert / replace / update / delete / move /
  duplicate slide. So chat can restructure the deck completely and switch the
  theme, and can change no coordinate, colour or typeface — the layout rule
  holds through the edit path as it does through generation.
- **Its op array was unbounded**, which is the runaway shape this repo already
  documented and fixed in the outline schema. Bounded now.
- **Quality is where it is weak, and not only because of the model.** Asked to
  hold bullets under 55 characters, the turn obeyed and destroyed the point of
  a comparison slide: "PSCs reach 25.8% vs. 22-26% for Si" became "Efficiency
  reaches 25.8%", on a slide headlined "PSC vs. Si: Efficiency & Stability
  Gap". Nothing noticed, because a chat edit ran NO post-turn pass at all —
  generation grounds, length-checks, trims and coherence-checks; an edit went
  straight to the render. The trim runs now. Grounding and coherence after an
  edit are still open: coherence is a model call per turn, which is a cost
  decision rather than an oversight.

**Finalize was manual, and that was invisible.** The post-write pass —
grounding, field-length rewrite, trim, coherence, then render — is the tail of
generation and is called automatically by both `generateFromPlan` and
`resumeGeneration`. Reaching "fully written but never finalised" therefore
always means the run was interrupted. But recovery was a button in a banner, so
a deck stayed unusable until a human noticed, and the state read as a normal
step rather than as damage. It runs on arrival now.

Which models it uses, since that was asked and was not written down anywhere:
grounding and the trim are deterministic and use none; the field-length rewrite
and the coherence review are both the **author** role; the optional vision
critic is the **critic** role. So a finalize costs two author passes, or three
with `--critic`.

**The remaining components, swept.**

- **Research.** `search()` caps results at 2 per host and says why — a model
  handed eight pages from one domain writes a report sourced from one site. The
  cap is PER QUERY, and a deep run makes eight queries plus follow-ups and gap
  queries, absorbing them into a corpus deduped by URL alone. So the guard
  bought nothing at the level it was written for: a real run came back
  three-tenths Wikipedia, including the mineralogy article in the research for a
  deck about solar cells. Now capped across the corpus, with the surplus put
  back if too little else arrives — on a topic where one authority holds the
  material, starving the corpus is the worse failure.
- **Speaker script.** Works in shape — anchored per slide, readable spoken
  prose grounded in the research — and four defects came out of reading it.
  The prompt asks a divider for "a short spoken transition, 40-80 words" and
  the writer produced a 200-word monologue; the cap is in the grammar now, with
  the sentence-heal behind it so a tighter bound cannot cut a presenter off
  mid-sentence. Slide 13 was written as the single character `}` — minLength 1
  is satisfied by a brace — and then PRESERVED across regenerations by "keep
  previous words", which is right for a transient failure and wrong when the
  previous words are the failure. A slide whose segment failed left a silent
  hole in a file that is downloadable, so the reader saw 11, 13 and no reason
  why. And `--slide` was 0-based while every number the product shows a user is
  1-based, so `--slide 12` rewrote slide 13.
- **Critic.** Runs only under `--critic`. Its `vision: true` declaration was
  read by nothing, so in hosted mode — where every non-author role goes to the
  gateway — it would have posted base64 slide PNGs to a text model and handed
  the reply to a fix turn that edits the deck. Now: locally the model is asked
  what it can do (`/api/show` reports capabilities), remotely the provider
  declares `vision_models`. **The loop itself is still unrun** — the gate was
  built, the critique was never watched end to end.

  On the two-model question: hosted runs ONE model, because critic and author
  both resolve to the gateway. The split is local-only and forced — Ollama
  reports `qwen3-coder:30b` as completion+tools and `gemma4:26b` as
  completion+vision+tools, so the author physically cannot read a slide.

**What this pass could NOT answer.** The gateway was down for the whole
session, so generation ran on local Ollama. Everything above is mechanical —
structure, placement, escaping, truncation — and is the product's behaviour
whatever wrote the words. Whether the deck ARGUES anything, whether the
research is any good, and whether the report reads well are still open and
still need Auto, per `AGENTS.md`.

> **Learned.** **The specimen cannot find these.** Every one of the seven came
> from payloads a model actually wrote: an omitted optional `headline`, a
> missing `section`, a note stopped at its cap, paragraphs that were JSON. The
> specimen is hand-written to behave, so it carries none of those shapes and
> every sweep over it stays clean. `--deck` on a real generated deck is not a
> nicer version of the specimen sweep; it is the only version that asks the
> question.
>
> **Two of the seven were the same mistake in different files.** Sizing a box
> to its content and then placing it are one decision, and only the first half
> had been made — in `framework`'s grid and twice in `flow`. Grep for a layout
> that computes a height with `Math.min(room, needed)` and then draws from the
> top of `room`.
>
> **A field that is optional in the schema is a field the model will omit.**
> `headline` and `section` are both optional, both omitted on a real deck, and
> both produced a visible defect that validation passed and no sweep could
> measure — a rule underlining nothing, and an eyebrow with no label.

### [ ] Research and content flow, end to end

*Priority: medium. Needs a model.*

Standing distrust of both the research pass and the argument the deck makes.
The research half has been through one round already (section 9) and the
briefing now steers queries; whether that reaches the page is unverified.
Deferred by request until the whole surface can be exercised at once.

### [ ] The full functional sweep

*Priority: medium. Needs a model for the generation-dependent half.*

Explicitly asked for: every function exercised in the running app rather than
by unit test. Named specifically — every theme against every slide type,
deck→report, report→deck, and the speaker scripts. Deferred by request until
the gateway key is in place, and to be done in one pass rather than piecemeal.

### [x] Model configuration names models that are not installed

*Priority: medium. Blocks any local run.*

**The first half of this entry was already stale when its turn came.** All six
models it named — `qwen3-coder:30b-a3b-q4_K_M`, `gemma4:26b-a4b-it-q4_K_M`,
`qwen3:4b-instruct` and the three fallbacks — are installed on the development
machine now, and all four roles resolve to exactly what `models.yaml` names.
The machine gained them at some point after the entry was written and nothing
told the entry.

The second half was not stale, and is the part that mattered: *fail loudly
instead of degrading quietly*. `resolveRole` has always set `fellBack` when it
substitutes, and that flag has always been threaded through `chat()` into the
turn's stats — where **nothing read it**. Not one caller anywhere. A role
running a model the config does not name was invisible at every layer.

`roleAudit()` now answers it in one place (configured, resolved, and which of
ok / fallback / missing / provider), boot warns on a mismatch, the admin System
tab shows every role, and a substitution warns once per role per process so the
CLI sees it too. Five tests in `test/roleaudit.test.js`, including that an
unreachable Ollama gets an answer rather than an exception — a diagnostic that
throws when the thing it diagnoses is down is not a diagnostic.

> **Learned.** **A field nothing reads is not instrumentation, it is a comment
> in a slightly more expensive form.** `fellBack` was correct, plumbed through
> three layers, and load-bearing for nothing. The bug was never that the
> substitution went unrecorded; it was that recording felt like handling it.
> Worth grepping for the other end of any flag before trusting it: the
> consumer, not the producer, is what makes it real.
>
> Also: an entry describing the state of a machine ages badly. This one
> asserted six specific models were missing, and the machine changed
> underneath it. Entries that name environment facts should say how to check
> them, not what the answer was on the day.

### [x] Hosting blockers — what a stranger hits

*Priority: HIGHEST. No model. Nothing here is taste.*

Four things that made the box unsafe or wrong to hand to people who are not the
operator. All concrete, none needing the gateway — which is why they were done
the session the gateway stayed down.

- **[x] The dev account store cannot travel.** Not by an empty database and not
  by a reset step: `config/` is now excluded from the Docker build context by
  default with only the two committed templates re-included, and `/data` is a
  named volume that starts empty. `test/buildcontext.test.js` holds the
  property. `docs/DEPLOY.md` records what a fresh box starts with.
- **[x] An unconfigured operator identity is reported, not rendered.**
  `identityStatus()` in `src/ai/identity.js` answers missing / template /
  incomplete / ok, on `donorStatus`'s model, and the boot log and Admin →
  System both read it. `config/identity.yaml` is reset to the template; the
  real values are the operator's to enter.
- **[x] `uniqueSlug` no longer reads other accounts.** An owned deck gets an
  opaque four-character token whether or not anything collided, so its presence
  reports nothing. Ownerless decks — CLI, tests, single-operator installs —
  keep the readable counter.
- **[x] The report donor is per account.** `donorDirForDeck(deckDir)` resolves
  it from the deck's own owner, so no caller threads a user through and an
  admin rendering somebody else's report still draws it on theirs. An account
  supplies its own under Settings → Identity → Report template; anyone who
  uploads nothing falls through to the operator's default.

**Look-ahead.** *Surfaces nothing has ever run* needs a test account driving the
UI against a real deck, and that is now the way to check this work too — the
donor panel was verified by driving it as two accounts. *Measuring content
quality* is unaffected: none of this touches what a model writes. Nothing in
the roadmap wants the flat `decks/<slug>` layout changed, so the opaque token
was preferred to a `decks/<tenant>/<slug>` reshape that every path join, the
preview and download routes, the scheduler and the `deckscore` CLI would have
had to learn.

> **Learned.** Three of the four were worse than their entries said, and the
> reason was the same each time: each began as a single-operator design, grew a
> per-account version, and left the original behind as the silent default.
>
> **The account database was already in the image.** The entry read as
> housekeeping — a dev database that "must not travel". It was travelling.
> `.dockerignore` excluded `config/users.json` and `config/sessions.json`, the
> account store from *before* the SQLite migration, and named nothing about
> `config/forge.db`, which holds the same accounts plus password hashes, the
> encrypted BYOK vault and Auto usage. `config/uploads/` — users' own research
> documents — was not covered either. Both reached the image through `COPY
> config ./config`. Nothing at `/app/config` is read at runtime, because
> `FORGE_CONFIG_DIR` points at the volume, and that is exactly why it stayed
> invisible: an image layer is readable by anyone who pulls it whether or not
> the process opens it.
>
> The shape is the lesson, not the file. An allow-list of state to exclude
> fails on the unsafe side every time a subsystem adds something, and it had
> already failed twice over. Deny-by-default moves the failure to the loud
> side: forget to re-include a template and the image will not boot.
>
> **A suffix that appears only on a collision is still an answer.** The obvious
> fix for `uniqueSlug` is to replace the counter with a random token, and it
> does close the count — but a user who asks for a title and gets a clean slug
> has learned nobody else holds it, and one who gets a suffix has learned
> somebody does. Only an unconditional token says nothing. That is why the
> ownerless path keeps the counter rather than sharing the new one: a
> single-operator install has nobody to leak to, and `npm run deckscore
> perovskite-solar-cells-stability-challenges-2` has to stay typable.
>
> **`fail()` returns the response, not undefined.** Factoring the two donor
> uploads into one helper, the natural `return fail(res, 400, …)` inside it
> gives the caller a truthy value, its `=== undefined` guard misses, and the
> route answers twice. Any helper that can both reply and return has to say
> null in as many words.
>
> **Verifying it needed two accounts, not one.** Every per-account boundary
> here is invisible from inside a single session: one account uploading a
> template looks identical whether or not it overwrote everybody else's. The
> check that meant anything was A uploads, then B reads — and B still seeing
> the operator's default is the whole feature.

### [x] The report's structure — read from the template, not hardcoded

*Priority: high. The report is the graded artefact, and this was found on the
way to running it end to end. No model was available for the content half —
the TCET gateway is still wedged and local Ollama was in use for other work —
so everything below was verified by grammar analysis, by an obedient stub, and
by rendering real `.docx` files and reading them back with `pdftotext -layout`.*

Four defects, all on the report path, all of the same family as the five
"the right answer was unrepresentable" findings from the previous session.

**1. A team of four or fewer got a report with no body.** The section budget
was `targetSections(identity, {min: 4})` — the deck planner's "one part per
presenting member" rule, borrowed. The cap counted the TOTAL sections with a
floor of four, while the planning prompt separately requires the four-section
graded core, so every team of four or fewer spent its entire budget on the
frame and Theoretical Background, Application and Future Scope could not be
planned at all. `report-new` is solo by construction and could therefore only
ever emit Abstract/Introduction/Conclusion/References. It had already shipped:
`decks/topic-exploring-first-impressions-and-networ/report.yaml` has no body
section. The report's structure is now the institution's, not the team's.

**2. The section list was ours, not the template's.** The renderer never cared
what a section was called — `buildBody` emits `content[name]` for any name,
which is how the Image Credits appendix has always numbered and paginated
without being in the graded eight. What was fixed was the LIST.
`parseDonorSections` now reads the donor's own numbered heading run and
`reportStructureForDeck` hands it to the planner, so a college whose report has
a Methodology gets one by uploading its template. Bold is the discriminator,
not numbering: a reference list is the other consecutively numbered thing in
the document and starts at 1 too. Tables are skipped so the template's own TOC
is not read as a second copy of the structure.

**3. A section the topic earned was dropped.** `sanitizeReportPlan` matched
every planned name against the fixed eight and discarded the rest. The planner
may now add up to three sections of its own. Their POSITION is decided during
coercion because it cannot be recovered later — sorting by structure index says
nothing about where a section that has no index belongs — anchored to the last
structural section listed before it and clamped away from the final position so
an appendix cannot be planted after the References. The plan grammar's `name`
went 30 → 60 characters: 30 spells the eight fixed names and nothing else.

**4. The writer was told not to repeat sections it was never shown.** The
system prompt said "do not repeat wording already used in another section"
while `report.content` was built empty and never filled, so only the title ever
reached the message. Each call now carries the plan outline and the opening
line of every section already written — and only prose that passed its own
grammar, so a dropped section is not fed forward as something to avoid.

Alongside: `deck-from-report` read `meta.yaml` *after* planning, so a companion
deck was planned at the 24-slide default whatever the user set, and built its
brief by walking the graded eight, which would have silently omitted exactly
the topic-specific material the deck most needs.

> **Learned.**
>
> - **A rule that is right for one artefact can be wrong for its neighbour, and
>   sharing the helper is how it travels.** Sizing structure to the team is
>   correct for a deck — a talk is divided between the people giving it — and
>   wrong for a report, whose structure is set by whoever grades it. Nothing
>   flagged the reuse; `targetSections` simply took a different `min`.
> - **A test can encode a defect as an intention.** `planReport sizes the
>   section cap to the team — small team, small report` asserted the result was
>   exactly `[Abstract, Introduction, Conclusion, References]`. Someone read
>   that list as "a small report" rather than as "a report with no body". The
>   assertion was the reason nobody looked again.
> - **A stub that ignores the bound it is handed makes the whole suite blind to
>   bounds.** `fakeChat` returned six sections whatever `maxItems` said, so no
>   assertion in the file could reach a cap the real grammar-constrained model
>   is held to. Obedience has to extend to the section grammars too — the first
>   obedient stub still returned four paragraphs into an Acknowledgement that
>   allows two, and the dropped section read as a planning bug.
> - **Ask what the renderer actually requires before assuming a constant is
>   load-bearing.** `REPORT_SECTIONS` looked like the report's foundation. It
>   was one `filter` in `presentSections`; `IMAGE_CREDITS` had been proving the
>   renderer was general for as long as it had existed. The expensive-looking
>   half of this work was already done.
> - **When the section list stops being fixed, everything that walked it is
>   suspect.** `presentSections` was the obvious one. `reportBrief` in
>   pipeline.js walked it too, and would have dropped a custom section's prose
>   from the companion deck's brief without any error.
> - **A rendered artefact answers questions an intermediate cannot.** Rendering
>   `report.yaml` through the real donor and reading it back with
>   `pdftotext -layout` confirmed the two-pass TOC page numbers are exact on
>   every section including a custom one, and that the tail renumbers. Nothing
>   asserted on `report.yaml` could have shown that.

### [x] Metering in the unit the operator is actually billed in

*Priority: high, no model needed. `PRODUCTION.md` §2.3 called this the first
thing to do on the payments track, because nothing can be priced honestly until
it is done.*

The quota counted "requests". The operator is billed in tokens. `auto_events`
has had a `tokens` column since it was created and every call site wrote 0 into
it, so `weeklyTokens` was a cap nothing could reach and a 24-slide dense deck
with deep research cost exactly what a 10-slide sparse one did.

**The numbers were never missing.** `chat()` has always returned `promptCount`
and `evalCount` for both transports. Every caller above threw them away. What
was missing was somewhere to add them up, which is now an async-local meter —
the same shape as `src/account.js`, for the same reason.

**Four routes were spending with no quota check at all**, found while wiring
it: `report/generate` (the entire graded report), `script` (a model call per
slide), `sweep` (rewrites every slide) and `generate/resume`/`finalize` (the
rest of a plan, then the field-length, coherence, image and critic passes).

**Tiers**, so an account can be given headroom without raising the caps for
everybody. **Reserve-then-settle**, so a run that failed after two model calls
is charged for two model calls. Admin analytics reports the measured total and
shows the token limits as active; it no longer carries the pre-metering warning
that `weeklyTokens` is inert.

> **Learned.**
>
> - **A column that exists is not a feature that works.** `tokens` was in the
>   schema, in `recordAutoEvent`'s signature, in `checkAutoLimits`' comparison
>   and in the limit config. Every layer was built. The value was 0 at every
>   call site, so the whole chain was decoration — and it read as finished in
>   every file you might open to check.
> - **Two caps in different units silently disagree.** The token budget shipped
>   at 80,000 against a slide budget of ~4 decks a week; the estimator puts one
>   22-slide researched deck at ~244,000. A third of a single deck. It could
>   never bite because nothing counted, so the contradiction sat there. The
>   test now asserts the two budgets agree, in decks.
> - **Look for what a new subsystem reveals about the old one.** Wiring the
>   meter meant visiting every route that reaches a model, which is the only
>   reason anyone noticed that four of them had no quota check. The audit was a
>   side effect of the feature, not a task.
> - **Metering must follow the work, not the request, when the work outlives
>   it.** `/generate` returns as soon as the run is registered so a client can
>   drop and reattach; a request-scoped meter would have recorded almost
>   nothing for the most expensive operation in the product.
> - **An estimate is safe only because something reconciles it.** The
>   reservation has to be taken before the cost is knowable. That is tolerable
>   because `settleAuto` replaces it minutes later — without the second half,
>   every estimate would be a permanent charge and the constants would have to
>   be right first time.
> - **The estimate is still an estimate.** `estimateTokens` is derived with its
>   arithmetic written down rather than tuned, because the gateway is down and
>   nothing has measured a real run. It wants calibrating before anyone is
>   charged against it.
> - **Completion work includes removing the old warning.** The backend meter was
>   live while Admin still dimmed `weeklyTokens` and said every caller recorded
>   zero. A protection surface that contradicts its enforcement is operationally
>   worse than omitting the metric: the operator cannot tell which layer to
>   trust.

### [x] Add a slide to a finished deck, written like the others

*Priority: high. No direction needed — the primitive exists and the surface
does not.*

`insert_slide` and `append_slide` are in the ops grammar, `applyOps` handles
both, and a chat turn can already say "add a chart after slide 5". So the
capability is there and the feature is not, which is the worst of the two
states: a user who wants one more slide has to know to phrase it as chat, and
what they get back is written by the CHAT path rather than the writer.

That difference is the whole item. `writeSlide` gives a new slide the writer's
grammar scoped to its own type, a purpose from the plan, retrieved research for
that purpose, and the field-length and coherence passes afterwards. A chat turn
gives it the merged ops grammar, whatever research the turn happened to carry,
and no post-passes. The slide that comes out is visibly not a sibling of the
ones around it.

What it should be:

- **A first-class action on a slide**: "add a slide after this one", the way
  convert already sits on `/slides/:index/convert`. A route, an affordance in
  the deck view, not a sentence the user has to compose.
- **Content written by the slide writer**, not the chat turn. The insertion
  point implies a purpose: it sits inside a section, between two slides whose
  headlines are known, so a purpose can be derived the way `mintedSpec` already
  derives one for a padded slide. That purpose is also the retrieval query, so
  the new slide is drawn from the same research as its neighbours.
- **The plan updated too.** A deck whose `deck.yaml` has a slide its
  `plan.yaml` does not know about will lose it the next time anything replans,
  and `assignPresenters` will not give it an owner.
- **A type chosen, not asked for.** The user wants a slide, not a `feature-grid`
  — the writer already picks types against the composition rules, and the
  neighbours say what would not be a repetition.

**The motivating case is a run that stopped.** Someone generating a deck hits
their quota, or a run drops, and the deck exists but is short. Today the answer
is resume — which continues the *approved plan*. There is no answer for "the
plan is finished, the deck is fine, I want three more slides in the middle",
and after tiering that is exactly the shape of a user who has just paid for
more headroom and wants to spend it on the deck they already have.

> **Look-ahead.** This shares its whole spine with the turn grammar item above
> (§ *A turn's grammar is built from every type at once*): a first-class insert
> is a single-type write, so it takes `onlyTypes` and gets an exact grammar for
> free. Build it on `writeSlide` rather than on `runTurn` and the grammar
> question does not arise.

> **Learned.**
>
> - **A capability is not a feature.** `insert_slide` was in the ops grammar
>   the whole time and chat could emit it, which is why this read as done. What
>   was missing was a surface and — far more importantly — that the slide be
>   written by the WRITER rather than the chat path. The op existing is what
>   made the gap invisible.
> - **The writer must be shown the deck up to the insertion point.** It is
>   handed "SLIDES SO FAR"; passing the whole deck would tell it that slides
>   after this one had already been said.
> - **The type has to be decided before the grammar can be built.** `onlyTypes`
>   scopes the ops schema, so asking the model which type it wants would be a
>   round trip to answer a question the deck can answer itself. Choosing by
>   least-used family gives five different families over five inserts.
> - **The plan is not bookkeeping.** A slide in deck.yaml but not plan.yaml is
>   lost at the next replan and never given a presenter.

### [ ] A provider key, so the money figures stop being derived

*Blocked on the operator, not on code. Expected — a key is coming, but not
immediately, so nothing should be planned around having one this week.*

Everything monetary in `docs/ECONOMICS.md` rests on ~4 characters per token,
illustrative price bands, and a count of research-carrying calls read from the
source rather than observed. One 22-slide generation through any paid key
settles all three at once, and `meterSummary()` breaks the total down per role
so it reports exactly where the tokens went.

It is also now the cheapest it will ever be to run: per-slide retrieval took a
deck from ~1.6M tokens to ~135K, so the measurement run costs about a rupee at
the budget band.

**Until the key exists**, treat every ₹ figure as an order of magnitude and do
not publish a price against it. The constants in `src/usage.js` lean
conservative on purpose — they over-estimate, so a reservation refuses early
rather than overspending — which is the safe direction to be wrong in while
waiting.

The same key unblocks: the report content run, chat and convert turns through
the UI, `--upload` research, and the research-to-page flow. Those are the
sessions to plan for the day it arrives.

### [x] The free tier should be a trial, not an allowance

*Priority: high, and it decides what the paid tiers can be. No model needed.*

Every quota in `src/limits.js` is a ROLLING WINDOW — five hours, seven days —
and a rolling window resets. That is correct for fair use on a free campus
gateway and wrong the moment the key costs money: a user who waits gets
unlimited decks, forever, at the operator's expense. The exposure per account
is unbounded and cannot be budgeted.

A lifetime trial is bounded by construction. Measured against the shipped
per-deck cost (`docs/ECONOMICS.md`):

| free tier | exposure per signup | 1,000 signups |
|---|---|---|
| 4 decks/week, one semester | ₹110 – ₹439, *and it never stops* | unbounded |
| **3 decks, lifetime** | **₹5.15 – ₹20.59, once** | ₹5,100 – ₹20,600 |

Twenty-one times cheaper, and — the part that matters for a one-person
operation — a number that can be written on a page in advance.

**What to build.** `checkAutoLimits` counts events since a cutoff; a lifetime
cap is the same query without one. The pieces already exist: `auto_events` rows
are never deleted before 30 days (`pruneAutoEvents` would have to spare the
counter, or the count moves onto `users`), tiers exist, and `settleAuto` means
the count is of real spend rather than of estimates.

Keep the rolling windows on top as ABUSE protection, not as the product limit —
they stop a script, and the lifetime cap decides what is free.

**The open risk is signup, not metering.** A lifetime cap makes each new
account worth exactly three decks, so the pressure moves to making accounts.
Email confirmation already exists and is enforced whenever SMTP is configured
(`mailConfigured()`), which is the cheapest real deterrent and another reason
§1.2 is a launch blocker rather than a nicety.

> **Decide alongside this**: whether paid is a subscription or non-expiring
> credits. A student's need is bursty — nothing for two months, four decks in
> exam week — so credits fit the use and subscriptions fit the revenue.

> **Learned.**
>
> - **A rolling window cannot bound anything.** Every cap in the file was one,
>   which is right for fair use on a free gateway and wrong the moment the key
>   costs money: waiting refills it, so exposure per account is unbounded.
> - **Derive the counter from rows and the prune will refill it.**
>   `pruneAutoEvents` deletes past 30 days, so a lifetime cap computed from
>   `auto_events` would quietly reset every month — the exact property the cap
>   exists to remove. It is a running total on the account.
> - **The remedy has to reach the new limit.** `clearAutoEvents` is the
>   operator's only lever for someone wrongly capped, and it would otherwise
>   not have worked on the one limit that never recovers by itself.
> - **Two limits cannot both be the binding one in a test.** The trial and the
>   rolling caps needed separate fixtures; a test where the wrong one refuses
>   is a test about nothing.

### [ ] Prompt caching, if the numbers still need it

*Priority: low, and deliberately so. Blocked on a provider being chosen.*

The third of the three cost levers in `docs/ECONOMICS.md` §4, and the only one
not taken. Cached input typically prices near 10% of list, so a stable prefix
is worth roughly ten times.

**Retrieval has already taken most of what this would have.** A deck went from
~1.6M tokens to ~135K, and the remaining per-call payload is small enough that
another 10x on part of it is a smaller prize than it sounds. There is also a
real tension: caching wants a large IDENTICAL prefix and retrieval wants a
small variable one, so they partly cancel. The sensible combination is a cached
stable prefix — system prompt, slide catalogue, theme voice, and a small shared
research core — plus the short retrieved tail per call.

**Do not build it blind.** The wire format differs per provider (Anthropic,
OpenAI and Google all offer some form and none of them the same one), so this
waits until a provider is actually chosen, and then only if a measured run says
the cost still needs it. Guessing at three formats to save money that may
already be saved is the wrong order.

### [x] A BYOK owner can set a spending guard

*Priority: medium. No model needed.*

BYOK remains absent from the operator's Auto quota—the operator does not pay
for those calls—but is no longer an unlimited client from the key owner's point
of view. `src/byok-budget.js` gives every account a 180,000-token rolling
24-hour default, editable from Profile between 10,000 and 5,000,000. Every
actual OpenAI-compatible BYOK attempt reserves its worst case atomically before
`fetch`, so concurrent tabs, transport retries, chat, reports, scripts and
background repair all meet the same refusal. A successful attempt settles to
provider-reported usage; where an OpenAI-compatible endpoint omits usage, Forge
estimates from the prompt and returned text. A failed or timed-out attempt keeps
its reservation because it may have completed and been billed upstream.

The second boundary is per attempt: BYOK output is capped at 12,000 tokens,
automatic length-doubling is disabled, and transport failure gets at most one
retry. Auto keeps its larger recovery budget. The Profile panel shows used,
remaining and the ~134,600-token estimate for a typical researched 22-slide
deck before the user changes the guard.

Attaching or replacing a key now requires an explicit acknowledgement that the
provider bills the key owner's account and controls the final invoice. The same
contract is stated in the in-app Terms and Privacy surfaces, README,
`LOCAL_SETUP.md` and `docs/DEPLOY.md`: Forge's meter is a safety rail, while a
monetary cap in the provider dashboard is the billing backstop.

> **Learned.**
>
> - **Reserve attempts, not logical calls.** One `chat()` may make two HTTP
>   requests after a transport failure, and both may be billed. Guarding the
>   outer function would make the retry invisible.
> - **A timeout is not proof that nothing was spent.** The server may finish
>   after the client disconnects. Keeping the failed attempt's worst-case
>   reservation is conservative in exactly the direction a spending guard must
>   be conservative.
> - **Missing usage cannot mean zero.** Streaming and third-party compatible
>   endpoints do not all return the same usage frame. Prompt/response estimation
>   preserves the ceiling; the provider dashboard remains the bill of record.
> - **Caching and budgeting answer different questions.** Cached input can make
>   repeated prefixes cheaper but cannot bound a novel deck. This guard remains
>   useful if provider-specific prompt caching is added later.

### [ ] Selling it: tiers, checkout, and what a refusal offers

*Priority: high once money is involved, and blocked on two decisions plus the
legal work. No model needed for the code.*

`docs/ECONOMICS.md` §5 has the tier model and the numbers behind it; this is
the entry for building it. The metering underneath is done — tokens are
counted, reservations settle at actual spend, accounts carry a plan, and the
free tier is a lifetime trial that does not reset.

What is left, in order:

- **Settle subscription vs non-expiring credits** (`docs/BLOCKED.md` §1).
  Everything below depends on it: credits need a balance and a top-up, a
  subscription needs a renewal date and a cancel path. Building either before
  the answer means building both.
- **The checkout.** Razorpay or Stripe: an order created server-side, their
  hosted checkout, a webhook whose signature is verified, the account marked.
  A day or two — `docs/PRODUCTION.md` §2.1. The account system, the
  admin-gated settings layer and the per-account key store already give it
  somewhere to hang.
- **The refusal as a surface.** Half done: the usage panel shows the trial and
  how much is gone, and a 429 carries the tier and every remaining budget. What
  is missing is the moment of refusal becoming an offer, and that cannot be
  designed until there is something to buy.
- **Confirm the tier numbers against a measured run.** The margins in
  ECONOMICS §5 rest on a derived per-deck cost. Publishing a price against a
  derived figure is the one thing not to do.

> **Look-ahead.** The legal and entity work (`PRODUCTION.md` §2.2) is the long
> pole and is unaffected by any of the above — registration, KYC, GST, a
> published refund policy. It can start before a line of checkout code and
> should, because it is measured in weeks and the code is measured in days.

### [ ] Who this is sold to, beyond one college

*Priority: medium, and not an engineering item — recorded here because it was
discussed and would otherwise live only in a conversation.*

The structural read: **the college is the beachhead, not the market.** Every
engineering college in India runs some version of the same assignment against a
fixed template, and the product now reads the template rather than assuming
one — a different college's format is a donor upload, not a code change. That
is what makes the market bigger than one campus, and it is already built.

Which suggests expansion college by college — one student who likes it per
campus — rather than anything needing a marketing budget that does not exist.
The free trial is the advertisement: three decks is enough to finish one real
assignment and show somebody.

Two things follow from that and are engineering:

- **`Auto` must not name one institution.** Done — the tier is named for its
  role now, and the gateway's identity lives in its label and baseURL where it
  is true.
- **A second donor template is the cheapest possible test.** `parseDonorSections`
  reads a template's own heading run, and nothing has ever been run against a
  template that is not TCET's. One borrowed `.docx` from another college would
  tell us whether "it just works" is true or hopeful.

### [x] One-command self-hosting — local bundle, no deployment ceremony

*Priority: high. No model needed to build or verify the installation path. User
intent is explicit: Open WebUI-like local setup — clone, start, open it — with
no hosted gateway, domain, SMTP or deployment secrets required.*

The root [`compose.yaml`](../compose.yaml) is now the normal local install:

```bash
git clone https://github.com/Deepnar/presentation-forge.git
cd presentation-forge
docker compose up -d --build --wait
```

It starts Forge and a private SearXNG service, binds Forge only to
`127.0.0.1:8090`, persists the application in `forge_local_data`, offers one
private-owner setup on a fresh volume, and never requires a domain, SMTP
account, hosted-provider key or production secret. Model access is a choice
after the app starts: Settings →
Cloud accepts BYOK without Ollama, while Auto uses a host Ollama installation.
`docker compose exec forge env FORGE_CHECK_URL=http://localhost:5174 node
tools/local-check.mjs` proves the app is healthy and reports whether local
inference is visible or still needs model setup. The same bundle accepts
`FORGE_OLLAMA_HOST` for a trusted LAN endpoint. A random encryption pepper is
generated once inside the persistent volume, rather than falling back to a
published development value.

**The unit is one command, not one badly-supervised container.** The app,
LibreOffice and Chromium belong in Forge’s image; SearXNG remains an independent
private search service and Ollama remains the user’s model runtime, exactly as
Open WebUI relies on an external model endpoint. Merging all three into one
process image would make upgrades, health checks and failures worse while only
making the marketing sentence shorter.

The hardened hosted path remains
[`docker/docker-compose.app.yml`](../docker/docker-compose.app.yml): hosted
mode, Caddy/TLS, operator-owned secrets, mail and tenant controls. Its stale
quota environment names were corrected to the runtime’s current rolling caps
and 420,000-token lifetime trial; local convenience cannot weaken production.

The local contract is documented in [`README.md`](../README.md) and
[`LOCAL_SETUP.md`](../LOCAL_SETUP.md), including Docker Desktop on macOS/Windows
and Docker Engine on Linux. The runtime image now also ships `app/gallery`, so
the theme picker no longer becomes 34 Docker-only thumbnail 404s.

> **Learned.** Docker’s build context is part of the product experience and a
> security boundary. The legacy builder on the test machine ignored the former
> blacklist shape and uploaded roughly 950 MB; a deliberate allow-list reduces
> it to about 2.6 MB. An initial `config/*.yaml` allow-list was concise and
> unsafe because it would copy a self-hoster’s `identity.yaml` or `local.yaml`;
> only the two committed templates may cross the image boundary. A build can
> succeed while the app is still broken: the selective runtime copy omitted the
> gallery, so every theme thumbnail failed only in Docker. The Compose contract
> test now holds both boundaries, the local/production split and the host-Ollama
> override.
>
> Detached Compose returning does not mean the health check is ready. An
> immediate in-container check failed against a correctly built image because
> the API was still starting; the public command uses `--wait`, making service
> health part of the one-command contract instead of a timing guess.

> **Look-ahead.** This stays a two-service local bundle even if future optional
> integrations are added. A production deployment must continue to use its
> separate compose file and explicit secrets; the image may be shared, its
> security posture must not be.

### [x] Local authentication feels like a personal install

*Priority: medium. No model.*

The private local bundle now defaults to personal-owner mode. On a fresh data
volume, its only registration creates a verified administrator and starts that
owner's session; from then on registration is closed. The browser calls this
"Set up your workspace" rather than presenting hosted Log in / Sign up tabs.
Google sign-in, address confirmation and mail-based recovery are absent in this
mode rather than offered as flows that cannot work without SMTP.

Accounts were retained deliberately: the owner still owns deck workspaces and
the encrypted BYOK vault. Existing volumes are never rewritten or merged; if
accounts already exist, the install goes directly to login and all of those
accounts continue to work. Trusted legacy shared-machine installs can preserve
that behavior explicitly with `FORGE_LOCAL_MULTI_USER=1`. Hosted mode keeps its
normal registration, Google, verification and recovery behavior unchanged.

> **Learned.** Missing SMTP is not an authentication mode. The API now returns
> an explicit local-owner posture so every browser surface agrees, and the
> first-owner insert uses an SQLite `BEGIN IMMEDIATE` transaction so two fresh
> tabs cannot create two owners. Preserving the account boundary made the
> convenience change compatible with existing deck ownership and BYOK data;
> removing login entirely would have broken both.

> **Look-ahead.** The one-owner default belongs only to the localhost bundle.
> Internet-facing or untrusted multi-user instances continue through the hosted
> deployment with SMTP, verified addresses, secure cookies and operator
> controls; local convenience does not weaken that path.

### [~] A real product demo — GIF now, generation video after a model run

*Priority: medium. The truthful UI-only clips are done; an end-to-end generation
video is blocked on a provider key or Auto returning.*

The repository has three committed, locally hosted GIF/MP4 pairs made from
actual Forge output and UI. The README keeps the animated theme proof and drops
the static four-image table that repeated the same comparison:

- **Theme system:** one real stats slide crossing four themes. This makes the
  chrome/theme/content split legible without asking the viewer to trust a
  claim.
- **App workflow:** a local Docker session opening the public Green Hydrogen
  deck, inspecting its editable slide, then opening the real theme picker. It
  is explicitly captioned as inspection of existing work, not a fabricated
  generation story.
- **Briefing workflow:** a fresh private Docker session entering a topic,
  choosing deck settings, and opening the optional thesis/audience questions.
  It stops before the generation action because no model was available, and is
  captioned that way. The temporary capture stack made no model call.

What remains is a 30–60 second real model run: topic → briefing → approved
outline → deck → editable slide → report. It must name the backend used and is
blocked by the provider key/Auto recovery already recorded in
[`BLOCKED.md`](BLOCKED.md) §1; it must never be staged from a scripted UI.

The hosted demo / public URL is a separate later choice. A repo can earn stars
before it exists; the media makes output legible and the one-command bundle
makes trying it credible.

> **Learned.** Demo assets are product evidence, so their provenance matters.
> An initial capture was discarded because its deck title carried personal and
> institutional context. The committed capture uses only the repository’s
> public Green Hydrogen material, and `tools/landing.mjs` marks the six manual
> GIF/MP4 assets as protected so regenerating static landing renders cannot
> silently delete them.

### [ ] Surfaces nothing has ever run

*Priority: high. Some need a model, none needs the gateway specifically.*

Every path below is a real user journey with zero end-to-end runs behind it.
They are listed together because the answer to "does the product work" is not
knowable while they are unexercised.

- **[x] The browser UI against a real deck.** Driven for the first time, on an
  owned copy of the real generated deck: all four project pages, the slide
  grid, downloads and the export menu. **It found two defects that no test
  could see, one of them total.** Chat and convert *turns* remain unexercised
  through the UI — they need a model.
- **[x] Auth flows** — register, login, password reset, email verification.
  Run end to end for the first time via `npm run dev:mail`, which starts
  `tools/mailsink.mjs` alongside the app: register → confirmation mail →
  unverified login (allowed) → workspace write refused 403 `email_unverified`
  → confirm → forgot password → reset mail → new password → old credential
  dead, new one live, verified state preserved, reset token single-use.
  **It found one defect**, below.
- **`--upload` research**, **`report-new`**, **`deck-from-report`** — three
  entry points, no runs *with a model*. The report machinery below them has now
  been driven end to end without one: `generateReport` against the real donor
  with an obedient stub, through `renderReport`, to a `.docx` read back with
  `pdftotext -layout`. That found four defects (see *The report's structure*)
  and leaves exactly one question open — whether what the model WRITES into
  those sections is any good, which only Auto can answer.
- **[x] Presenter assignment with a real team.** Run for the first time, with
  a four-member team and `--slides-per-member 4`, and verified by rendering
  rather than by reading the deck object: team roster on the title slide, the
  one assigned member in every content slide's footer, dividers carrying only
  the slide number. **No defect** — the one thing in this session's list that
  was already right.
- **[x] Rate limits and quotas** under real load. Driven through the real HTTP
  routes on an isolated instance: 10 and then 30 simultaneous `POST /api/decks`
  against a budget of 2 admitted exactly 2. The expected TOCTOU **did not
  reproduce** — nothing between the check and the record yields to the event
  loop — but that safety was undocumented and one `await` from gone, and ten
  same-tick callers were all admitted. `reserveAuto` makes it structural.
- **[x] The vision critic loop.** Watched for the first time, on a real
  22-slide deck. It found one defect and the defect was real — a card body cut
  mid-word, read off the rendered PNG with every mechanical check clean. Its
  fix then failed, and could not have succeeded: the turn grammar is built from
  every slide type at once. **Two defects out of one round**, both above.

> **Learned (the browser UI).** Two defects, and the shape of both is the
> reason this item exists.
>
> **In-app navigation did nothing at all.** Every route transition changed the
> URL and left the view where it was — the project tabs, the sidebar's Themes
> link and the back button alike — and only a reload showed the page asked
> for. The `applyHash` subscription was written without a dependency array,
> the ordinary way to keep a handler's closure fresh, so it re-subscribed on
> every render. A hashchange then dispatches, the sibling `setHash` listener
> runs first, React flushes that render *synchronously* because hashchange is
> a discrete event, the flush runs the effect's cleanup, and the cleanup
> removes the listener while the same event is still dispatching. The DOM spec
> says a listener removed mid-dispatch is not invoked. Re-dispatching the same
> hash worked, because `setHash` was then a no-op and nothing re-rendered —
> which is exactly what makes it look like the router is fine.
>
> It was introduced by `c1dab18`, the commit that added the reset and verify
> screens, one day before it was found. `router.js` is pure and unit-tested and
> its tests still pass, because nothing was wrong with the helpers.
>
> **Export → Bundle (.zip) answered 401 for everyone.** `downloadBundle` was a
> raw `fetch` with no headers. The bundle is a POST under the deck workspace,
> and state-changing routes ignore the session cookie on purpose, so it carried
> no credential at all. Every other helper goes through `call()` or spreads
> `authHeader()`; bypassing the wrapper is what loses the header.
>
> **Both are browser-only by construction**, which is worth stating plainly:
> this repo has no component-test infrastructure, so neither defect was
> reachable from `npm test` and neither would be reachable by a test written
> today. That is a real gap and a decision to make, not an oversight to fix in
> passing — see the unchecked item below.

> **Learned (auth flows).** The reason these were never run is not that nobody
> got round to it. `mailConfigured()` is load-bearing beyond sending: with no
> SMTP the app marks new accounts verified on creation, so the verification
> path does not merely go untested on a dev box — it never executes. The
> missing piece was a mail server, not a test, which is why
> `tools/mailsink.mjs` is committed rather than improvised.
>
> **The defect it found was a screen lying about a success.** Confirming an
> address reported "that confirmation link has expired or has already been
> used" for a link that had never been used — and the address was confirmed all
> the same. The effect ran twice, the first call spent the single-use token and
> had its result thrown away by its own cleanup, and the second reported the
> token as spent. The only offer on that screen is "ask for a new one", which
> issues a fresh token and does it again: a loop with no exit that leaves the
> account already verified.
>
> The near-miss is the guard the code already had. A `let live = true` cleanup
> flag stops a stale render and does nothing about a request that has already
> gone — for an exchange that cannot be repeated, the guard has to sit in front
> of the call. `app/web/src/lib/singleflight.js` is that, and it is a shared
> promise rather than a done-flag so a second caller reads the same outcome.
>
> **The verification gate is narrower than its own docstring suggests.**
> `verifiedRequestOnly` reads as "reading is free, changing anything is not",
> but it only applies under the four prefixes `deckWorkspace` is mounted on
> (`/api/decks|reports|presets|briefing`). `/api/identity`, `/api/brand`,
> `/api/donor` and `/api/keys` are outside it, so an unverified account can
> write its settings — which matches what `docs/DEPLOY.md` promises ("can sign
> in, browse and hold its own Cloud key"), but the default-deny is per route
> *within* a mount, not per route. A new top-level prefix is not covered by
> anything. Worth knowing before adding one.

### [x] "Auto" is bound to one institution's name, not to a role

*Priority: medium, and it rises the moment this is hosted for anyone outside
the college. No model.*

TCET's CoE provides **a model endpoint and nothing else** — no support, no
quota administration, no relationship with this product's users. Two places in
the product implied otherwise and are fixed: the Legal and Contact pages routed
users to a "CoE coordinator" for Auto quota and access, which named a third
party as this app's support and access authority.

What remains is naming. The free tier is not a role in the code, it is the
literal id `tcet-auto` and the literal env var `FORGE_TCET_API_KEY`:

- `autoProvider()` (`src/cloud.js:224`) looks up `providers["tcet-auto"]`
- the encrypted operator key is stored under `provider = "tcet-auto"`
- every function in `src/limits.js` defaults `provider = "tcet-auto"`
- `kind: "tcet"` reaches a UI label

**This does not block replacing the upstream.** Point
`providers["tcet-auto"].baseURL` at OpenRouter, DeepInfra or any other
OpenAI-compatible endpoint and put its key in `FORGE_TCET_API_KEY`, and Auto
works with no code change — which is the honest answer to "what if TCET goes
away". The cost is that `config/models.yaml` then names one institution while
serving another, and the admin panel says so to the operator.

The fix is a rename to a role — `auto` / `FORGE_AUTO_API_KEY` — reading the old
names as fallbacks so no deployment breaks, and a migration for the
`global_keys` and `auto_events` rows keyed by the old id. Worth doing before
anyone outside the college is invited, not before.

> **Learned.**
>
> - **A rename is only safe if the old name still resolves, in BOTH
>   directions.** An upgraded install has the old env var in its compose file
>   and the old rows in its database; a fresh one has neither. Reading only the
>   new name breaks the first, and migrating without a read-fallback breaks
>   anything the migration cannot reach.
> - **Rename the rows, or the user sees a reset.** `auto_events.provider` and
>   `global_keys.provider` both held the literal. Left alone, spend history
>   would appear to vanish and an admin-uploaded key would appear to be gone —
>   both silent, both alarming, neither an error.
> - **The column DEFAULT is part of the rename.** `auto_events.provider`
>   defaulted to the old literal, so a fresh database would have started
>   stamping new rows with it. Nothing hit it, because every caller passes the
>   provider explicitly — which is exactly why it would have survived a review.
> - **The test fixture was already the compatibility test.** `modelchoices`
>   writes the old provider block and the old env var; it kept passing through
>   the whole rename, which is the evidence the fallback works. Only its `kind`
>   assertion needed changing, and that assertion WAS the defect.
> - **Keep the institution where it is true.** The gateway's `label` and
>   `baseURL` still name TCET, because that is whose gateway it is. What was
>   wrong was the tier, the env var and the id.

### [ ] Nothing can test the browser

*Priority: high. No model. Needs a direction agreed before any code.*

Three defects this session existed only in a running browser and none was
reachable from `npm test`: the confirmation screen spending its token twice,
in-app navigation doing nothing, and the bundle button answering 401. Two of
the three were total — a whole surface inert — and all three survived a suite
that grew to 516 passing tests.

The pattern is consistent. `router.js` is pure and unit-tested and its tests
passed throughout, because the helpers were correct; what broke was how a
component subscribed to an event. `api.js` helpers are one line each; what
broke was one of them skipping the wrapper. Neither is a logic error a unit
test could reach, and both are the first thing a person notices.

This repo has no component-test infrastructure and adding one is a real
decision, not a chore — jsdom plus a React test renderer is a dependency, a
second test command and a body of test code with its own upkeep. The
alternatives are worth weighing against it: a scripted browser pass over the
surfaces that matter, run before a release rather than per commit, would have
caught all three and needs no new dependency, since the tooling is already
used to find them. **Agree the direction before building either.**

**Option 2 has now been piloted, by accident (2026-09-05).** The app-sweep walk
drove every route in a real browser and measured contrast, tap targets,
overflow and heading order — which is exactly what a scripted pass would do —
and it found a real defect class in seven places that the 785-test suite could
not see. It also demonstrated the two things that decide whether the approach
is worth committing to:

- **It catches what reading cannot.** A fix that named `<a>` silently skipped a
  column of `<button>`s; the markup looked right and the measurement said
  otherwise.
- **The audit itself needs an audit.** Its first output was 22 findings on one
  route of which 11 were prose links WCAG exempts. A pass that cries wolf gets
  turned off, so the exemptions are as much of the work as the checks.

None of that chooses between the two options — a component test would have
caught the navigation defect this entry opens with, and a route walk would not.
But the scripted pass is no longer hypothetical, and its cost is now known
rather than estimated.

What is NOT in doubt is the trigger: a surface nobody drives is a surface
nobody has tested, whatever the suite says.

### [ ] Slides that look right but do not say anything

Raised by the owner 2026-11-12. The slide types fit almost always now; the
rarer and worse failure is a slide that fits and looks sensible at a glance
but, read carefully or presented aloud, does not get its message across —
labels without the claim they support, a diagram whose arrows do not say
why, a stat without what it means. Fit checks cannot see this. Needs: a
per-slide "what is this slide saying" check (the slide's takeaway must be
recoverable from what is drawn, not only from the notes), run on generated
decks, and a way for the composition to refuse a type that drops the point
(e.g. a crowded graph folded to labels only is legible but may no longer
argue anything — then it should become a different type, not just fit).
Belongs with content quality below and is judged against the gateway model.

### [ ] Measuring content quality

*Priority: high. `npm run deckscore` is the deterministic half and exists.*

The standing gap all through the sweep: everything fixed was mechanical, and
"is the output any good" was answered by reading, on the gateway, by a person.
That is the right answer and it does not scale — so it happened rarely and
nothing accumulated between times.

**Done — the deterministic half.** `npm run deckscore <slug>` scores a deck out
of 100 across five components, each carrying its findings: intact, fits,
grounded, varied, whole. It needs no model and no opinion, so two runs can be
compared — Auto against local, before a prompt change and after. The real
generated deck scores 73, and every point it loses is a defect this session
found by hand.

**What is left is the half a number cannot reach.** Whether the deck ARGUES
anything, whether the research is any good, whether the report reads well. That
needs Auto and a person. What would make it accumulate rather than evaporate:

- A small fixed set of briefs, generated on Auto, kept as a baseline to read
  against — so "the output got worse" is a comparison rather than a memory.
  **Still open; needs a key.**
- ~~The score recorded per generation, so a regression shows up as a number
  before anybody notices it by eye.~~ **Done.** `finalizeDeck` scores the
  finished deck and appends to an install-wide `config/scores.jsonl` with the
  backend that produced it; `npm run deckscore -- --history [slug]` reads it
  back. A regression is measured against the MEDIAN of recent runs rather than
  the previous one, because scores move several points between decks on subject
  matter alone and "worse than last time" would fire constantly. Too little
  history reports nothing rather than a verdict from one data point.

> **Learned.** The scorer's own first run reported `whole` at 0% for every deck
> because it counted the deck TITLE as a sentence cut off mid-way. A headline is
> a noun phrase and ends without a full stop by design. A measure that is wrong
> in the same direction for every subject looks like a finding and is a bug in
> the ruler.

### [ ] Small defects and papercuts

*Priority: low individually, and collected here so they stop being rediscovered
one at a time. Each has a named symptom and none needs a model to fix, though
two need one to CONFIRM.*

Moved out of `docs/PRODUCTION.md` §5, which was a second list of work items
running in parallel with this one.

- **[x] Image progress printed a slide index where a counter belonged.** The
  supply emits `{ index }` (the slide) and `{ done }` (the counter), and both
  the CLI printer and the UI read `index`, so a one-image deck reported
  `images 3/1`. Fixed, along with six status frames the UI could not label at
  all — the whole post-write half of a generation read as "Working…".
- **[x] `looksCutAtCap` false-positived on headlines and labels.** It flagged
  any field at its cap without terminal punctuation, which is true of every
  headline ever written. Fixed by looking for what a cut actually looks like —
  a dangling function word, a lone letter, an open hyphen — and treating a
  single-token value and Title Case held to the last word as deliberate. The
  bias stays toward flagging: a cut field that ships is worse than a rewrite
  that was not needed.
- **[x] The coherence pass missed three near-identical headlines.** Not a
  faulty comparison — there was none. The pass asked a reviewer about topical
  drift and about data with no point, and never about repetition. It is now
  computed rather than asked about, because deciding whether slide 21 restates
  slide 18 means holding the whole deck in view and the reviewer sees a digest.
  Dividers are compared but never rewritten, which is what exposes the real
  defect: slide 18 is a section divider and slide 21 is a `framework` with the
  identical headline. Four real duplicates across the nine decks on disk, no
  false positives.
- **`feature-grid` carries two lines of speaker-note debt on `minimal-muji`** —
  the only failure in the `--notes` sweep. **Diagnosed:** it is a 1pt gap, not
  the 2pt the sweep used to claim. `minimal-muji` sets body at 13pt by design
  and `reportFloor` was naming the role floor (14) rather than the effective
  one; that message is fixed. The remaining gap is real but small, and closing
  it means either cutting the `body` cap for every theme or changing the card
  geometry for one — neither obviously worth it for one theme, one type, and
  only with a note present.
- **`illustrated-points` with an empty seat leaves the lower half of the slide
  empty**, and the vision critic flags it as `blank`. Equally true of a
  four-item `bullets` slide, so the question is whether the layout should
  breathe differently when no picture is coming. *A decision, not a bug.*

### [x] Housekeeping found during the audit

*Priority: low.*

Found in the plan-to-picture session. **The content-level items moved to
*Small defects and papercuts* above** — they were listed in two entries at
once, which is the thing the working agreement now forbids. What is left here
is the repository hygiene half.

- ~~`config/identity.yaml` contains `institution.name: HACKED`.~~ Fixed under
  *Hosting blockers*: the file is reset to the template and `identityStatus()`
  reports an unconfigured default at boot and in Admin. The real values are
  still gone — they are the operator's to enter in Settings.
- ~~`tools/fonts.manifest.json` carries a drifted `used_by` list.~~ Fixed: the
  field is derived from the themes and `test/fonts-manifest.test.js` holds it
  in both directions — no family a theme names is missing, and no family no
  theme uses is carried. Six were, which is six typefaces fetched and installed
  on every machine and in every container for nothing; the manifest is 21
  families now. It drifted because it was maintained by hand and read by
  nobody, which is the argument for deriving it.
- ~~The account store holds well over a hundred throwaway test accounts.~~
  Still true on the dev box and no longer able to travel: `config/` is
  excluded from the build context by default. See *Hosting blockers*.
- ~~`uniqueSlug` appends `-2`, `-4` on collision against a global namespace.~~
  Fixed under *Hosting blockers*: an owned deck gets an opaque token
  unconditionally; ownerless decks keep the counter.
- ~~A monochrome theme can only carry three or four distinguishable greys.
  OOXML pattern fills are the real answer.~~ **The premise was out of date and
  the real defect was elsewhere.** See *Chart colours* below.
- ~~The report donor is install-wide.~~ Fixed under *Hosting blockers*:
  `donorDirForDeck(deckDir)` resolves it from the deck's own owner, and an
  account uploads its own under Settings → Identity.
- ~~`POST /api/decks/search` is unreachable for non-admins.~~ Fixed: the route
  moves above `app.use("/api/decks/:slug")`, which was matching it first with
  `slug = "search"`. `test/routing.test.js` boots the server and asks it over
  HTTP as a non-admin — the first HTTP-level test in the suite, and the only
  shape that can catch a route-ordering bug at all.

### [x] Repository-wide structural cleanup

*Priority: maintainability. No model needed.*

Audit every executable source file, reduce commentary that restates the code,
and split oversized modules along existing subsystem boundaries without moving
business logic into the HTTP layer or exposing layout tokens to content. Start
with `app/server/index.js`, whose route registration, authentication, account
settings, lifecycle jobs and static hosting have accumulated in one file, then
apply the same responsibility and dependency audit to the renderer, AI pipeline
and React surfaces. Preserve route ordering, public imports and observable
behavior with the existing test suite, production build and a rasterized render.

- **[x] Server composition pass.** Extracted authentication and abuse controls,
  account/provider settings, shared HTTP responses, and lifecycle/static-hosting
  concerns. `app/server/index.js` fell from 3,411 to 2,709 lines while keeping
  route order visible at the composition point. Verified with the full 808-test
  suite, Vite production build, and a real render/preview pass.
- **[x] Remove the ineffective model-mode dynamic import.** The same module was
  already in the initial graph through five static consumers, so the async load
  created no chunk and only obscured the dependency.
- **[x] Split the remaining server route families** (admin, deck artefacts,
  generation runs, identity/brand/donor) after adding route-table contract tests
  for each literal-before-parameter ordering dependency.
  - **[x] Workspace settings family.** Presets, identity overrides, brand assets
    and account/operator report templates now register from
    `app/server/workspace-settings-routes.js`. Shared upload validation remains
    one implementation, and focused tenancy/donor/preset tests plus the full
    suite hold behavior. The entry point is 2,405 lines after this pass.
  - **[x] Admin and analytics family.** Account roles, plan/quota controls,
    cleanup, storage inventory and system health now register from
    `app/server/admin-routes.js`. This also fixed the stats route's latent
    reference to a sweep-hour constant that had moved into lifecycle scope.
  - **[x] Deck artefact and report family.** Versioning, uploads, render/preview,
    scripts, slide insertion/conversion, exports, research and report operations
    now register from `app/server/artifact-routes.js`.
  - **[x] Chat and generation-run family.** Type specimens, creation, chat,
    report-to-deck conversion and resumable generation now register from
    `app/server/generation-routes.js`; the live-run registry moved with them.
- **[x] Split the renderer layout registry** by slide family while keeping one
  shared composition/fitting primitive layer and one public dispatcher.
  `src/layouts.js` is now a 15-line compatibility registry over core,
  lists/data, process/diagram and special families plus shared helpers. The
  former 5,199-line file and its 731 standalone comments are gone. All 34 × 74
  geometry runs and all 34 raster/OCR text-survival runs are clean.
- **[x] Split the large React views** by state machine and panel responsibility,
  then lazy-load route-level surfaces. Chat briefing controls, deck controls,
  admin panels, settings sections and slide-field descriptors now have explicit
  modules. Route surfaces load independently and the initial bundle fell from
  about 647 kB to 321 kB.
- **[x] Repair the extracted deck controls at their real render boundary.** The
  card menu now imports the React ref hook and shared tooltip it uses. All four
  project pages are enclosed by per-project recovery boundaries, so an isolated
  view defect cannot collapse the authenticated shell into a blank screen.
  Verified by opening a complete 17-slide project and navigating Deck → Report
  → Research → Script in the running browser.
- **[x] Repair the remaining extracted runtime dependencies.** A route-by-route
  browser pass and repository-wide undefined-symbol audit restored the imports
  used only by chat summaries and model controls, Admin, artifact actions,
  generation, report-to-deck conversion and local streaming. The provider-key
  flow now tests an unsaved draft without persisting it, uses the provider's
  configured Responses model where required, accepts opaque provider key
  formats, and explains when hosted key storage lacks its encryption secret.
  Slide-count copy now consistently distinguishes requested content slides from
  structural title, divider and closing slides.
- **[x] Revalidate the self-hosting boundary after the website repair.** The
  private Compose path remains local mode, persists a randomly generated vault
  pepper, keeps SearXNG private and exposes only the application on loopback;
  the production Compose path still requires its operator secrets before boot.
  Local setup documentation now points personal credentials to the actual
  Profile → Cloud surface instead of the former Settings location.
- **[x] Separate AI orchestration from its command-line adapter** after the
  resume, metering, repair and transport suites pinned the seam. The public
  pipeline API remains in `pipeline.js`; parsing, terminal output and process
  exits live in `pipeline-cli.js`. OpenCode providers can also declare their
  required stable per-conversation session header, with retries sharing one ID.
- **[x] Separate specimen assembly from specimen data.** The public specimen
  builder is 51 lines; the exhaustive one-slide-per-type payload is isolated in
  `specimens-data.js` without pretending that static fixture size is executable
  complexity.
- **[x] Refresh the public example showcase after the cleanup is complete.**
  Generate three current, contrasting decks through OpenCode Go using only the
  Muse 1.3 Contributor model. Exercise the complete briefing/question flow,
  image handling and representative product features; inspect every rendered
  page; then publish each PPTX with its report, script and PDF. Replace the
  README's old two-image showcase with a front-and-centre three-example table
  whose PDFs can be viewed on GitHub and whose remaining artefacts can be
  downloaded. Keep credentials and generated runtime state out of Git.

> **Learned.** File size alone is not a safe extraction boundary. The server's
> literal routes must remain ahead of `/:slug` ownership middleware, and its
> shared guards are used by routes outside the auth family. Registrar modules
> preserve both properties: the entry point owns ordering, while each subsystem
> owns its handlers and private state. A build warning also exposed a different
> kind of false split: dynamically importing a module that is already statically
> reachable cannot create a chunk.
>
> Raw uploads are a useful route-family boundary: brand images and donor DOCX
> files need different limits and signatures, but the authentication, replace
> semantics and error contract belong together. Pulling them into one registrar
> also exposed the repeated preset payload projection, which is now one helper.
>
> Comment removal is safest at a responsibility boundary: once a route family
> has a name and a small public registrar, section banners and historical bug
> narratives stop carrying the architecture. The server entry point now has a
> single file-purpose note and no standalone line commentary; its behavior is
> described by module names, tests, the architecture document and git history.
> After all route-family extractions, `app/server/index.js` is 516 lines rather
> than 3,411, and the full 808-test suite still exercises the same route table.
>
> Layout families can share drawing primitives without sharing ownership. A
> small public registry preserves the renderer contract, while imports make
> each family's dependencies explicit. Moving method bodies unchanged before
> improving them made the matrix and OCR sweeps meaningful regression proofs.
>
> React split points are panel contracts, not arbitrary line counts. Keeping
> state machines in route views while moving briefing, modal, settings and
> administration panels made dependencies visible without inventing a second
> state layer. Lazy imports address load cost independently of file structure.
> A successful production bundle does not prove that every extracted React
> component can render: unresolved identifiers remain legal JavaScript until
> the affected branch executes. Browser-driving the populated project route
> exposed both missing imports, while route-local error boundaries changed the
> failure from a blank application into an actionable recovery screen.
>
> Provider-specific transport requirements belong in provider configuration.
> A session ID is minted once per logical completion and reused by retries;
> unrelated providers receive no proprietary header.
>
> Muse's Responses transport, stable conversation header and portable JSON mode
> were exercised through three complete 17-slide runs. Finalization exposed two
> integration defects that unit-only checks had missed: a null optional chat
> override disabled repair calls, and PDF export deadlocked on a dynamic circular
> import. Both paths now complete under the real CLI.
>
> The public showcase is most useful as a set of complete workflows rather than
> isolated screenshots. The first Muse-only set passed file-level checks but
> failed visual review: blank renders, illegal control bytes and themes that
> looked substantially alike made it unsuitable as the front door. The corrected
> showcase uses the strongest existing local runs across Sci-Fi HUD, Letterpress
> and the academic theme. Each ships a GitHub-viewable PDF with its editable
> PPTX, report and speaker script. Model JSON is now cleaned of XML-illegal
> control bytes at the transport boundary.
>
> The repeated visual language was not a model limitation: separate generation
> commands discarded the theme stored by briefing and fell back to
> `warm-humanist`. Theme resolution now carries `meta.yaml` through generation
> and persists it on the deck. Public compatibility guidance distinguishes API
> support from presentation quality and requires inspection of rasterized output.
>
> A successful bundle is also not a complete undefined-symbol check: both Vite
> and the JavaScript runtime permit a missing binding to survive until its branch
> executes. The structural split therefore needed two complementary checks: a
> no-undefined source audit to enumerate latent failures, and a signed-in browser
> walk that opened the real populated branches. The latter caught the briefing
> summary and generation controls that an empty-route smoke test never reaches.
> The same end-to-end run proved refresh recovery by interrupting a 13-slide Muse
> run at 11 slides, resuming it, rasterising all 13 pages and inspecting the
> contact sheet. Muse was the controlled test model, not a product restriction;
> provider selection and opaque credential handling remain configuration-driven.

### [x] Publish the first self-hosted release

*Priority: immediate distribution checkpoint. No model needed.*

Version `0.1.0` is the first tagged public checkpoint: one-command private
Docker installation, BYOK or host-Ollama inference, bundled SearXNG research,
editable PowerPoint output, local-owner authentication, real README captures
and the cross-deployment BYOK spending guard. The release is intentionally
described as self-hosted software, not as an already available hosted SaaS.
The GitHub release is published at
<https://github.com/Deepnar/presentation-forge/releases/tag/v0.1.0> and carries
the briefing, app-viewer and four-theme demonstrations as both GIF and MP4—six
downloadable assets in addition to the automatic source archives.

> **Learned.** A release boundary is also a claims boundary. The useful product
> can be promoted now without implying that public hosting, paid plans or
> operator-funded inference already exist.

### [x] Establish the public contribution and support path

*Priority: immediate repository readiness. No model needed.*

The repository now separates bug reports, feature proposals, setup questions,
pull requests, conduct reports and private vulnerability disclosures. The
contribution guide carries the architecture boundary and real verification
commands; issue forms collect installation, platform and model-route context
without asking users to publish credentials. Discussions is the support and
idea surface, while reproducible product defects remain in Issues.

GitHub's community profile reports 100%. Discussions and private vulnerability
reporting are enabled; the repository description now names the self-hosted
Docker, BYOK and Ollama paths, and discovery topics include `docker`, `byok` and
`ai-presentation`. `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`,
`SUPPORT.md`, two issue forms and the pull-request template are all on `main`.

> **Learned.** A public repository needs routing as much as documentation.
> Without it, setup questions look like defects, security reports risk becoming
> public, and contributors cannot know that a valid PPTX still needs visual QA.

### [x] Give repository links a recognizable social preview

*Priority: immediate distribution polish. No model runtime needed.*

`app/gallery/social/repository-open-graph.png` is the 1280×640 GitHub social
card. It keeps the real Forge mark and short product promise inside a 64-pixel
crop-safe area, names the self-hosted Docker and BYOK/Ollama paths, and uses a
presentation stack instead of a fabricated application screenshot.

> **Learned.** Link cards are read at thumbnail scale. One product sentence and
> three deployment signals survive that reduction; a copied README feature list
> would not.

### [ ] Offer a repository funding link once a destination exists

*Priority: low. Blocked on an operator account/decision; no model needed.*

GitHub can surface `.github/FUNDING.yml`, but `Deepnar` is not currently enabled
for GitHub Sponsors—the Sponsors URL redirects to the ordinary profile—and no
Ko-fi, Buy Me a Coffee, Open Collective, Patreon or other funding destination
has been supplied. Choose and activate one destination first, then add only
that verified link and enable the repository funding display. Do not commit the
placeholder template or advertise a dead payment route.

---

## 11. Subtopic-first generation, run-safe budgets, source-mapped references

Asked for 2026-09-29: the briefing-to-research order is backwards for team
decks, a solo user cannot ask for a deep deck, a member cannot own several
subtopics, the report has no door from a finished deck, a BYOK cap kills runs
mid-deck, and no slide says which source each slide drew on.

### [x] Subtopic-first generation — split from knowledge, then research each part

*Priority: high. Needs a model to judge the splits; the plumbing runs local.*

Today research runs first (`deepResearch` spreads 5–8 whole-topic angle
queries) and the section count derives from team size
(`targetSections`: `clamp(members, 3, 8)` in `src/ai/team.js`). The model never
decides the talk's parts, so a 10-person team gets at most 8 parts, a solo user
gets ~3, and nobody can give one member two subtopics.

The new order: after the briefing, a cheap internal-knowledge call splits the
topic into ordered subtopics (intro → body arc → close, no web), the outline
gate approves count/order, and research runs per subtopic with a smaller
per-part budget, tagged into `research/notes.md` under per-subtopic headers.
Count rule: team mode defaults to presenting members; solo-deep mode takes an
explicit count; the member→subtopics mapping is editable at the gate (one
member may own several). The 8-section renderer ceiling stays until lifted
deliberately — a 9th part nudges a merge, it does not silently pass.

> **Learned.** Four things, all found against a live muse run, not reasoned out.
> Clamping the model's section indexes is not enough: it also starves parts,
> planning three slides for six approved parts and leaving the rest divider-
> only. The fix regroups content by section and mints one slide per starved
> part — and because that strips the dividers the earlier structural pass
> added, the structural pass must run again after the regroup, or the plan
> ships with no openers. Owner shares need the proportional rule (target run =
> ceil of what is left over who is left), or fewer parts than people piles the
> remainder onto the last member. And the split plus per-part research roughly
> triples the plan-phase model calls versus one whole-brief pass — the estimate
> the budget gate shows has to know that.

### [x] Solo-deep briefing mode and flexible sections

*Priority: high. No model needed for the briefing half.*

`slidesPerMember` × members currently sizes the deck, which strands a solo
user at 2–3 slides with no way to ask for 30. A `team | solo-deep` mode: team
keeps the member math, solo-deep asks subtopic count + slide count directly.
Sections stop deriving from team size entirely — they follow the approved
subtopics (see above). `distributePresenters` already handles any
sections-vs-members shape; only the planner cap changes.

> **Learned.** Two small things. `slidesPerMember` must be nulled for solo
> before it reaches `planDeck`, or `contentCap` shrinks the deep dive to
> 1×N — the old sizing rule is load-bearing in exactly one expression and
> invisible everywhere else. And `mode` stays out of `PRESET_KEYS`: a preset
> that fixed the mode would hide the per-member question from a team deck
> restored from it, because the walk skips preset-fixed keys.

### [x] Deck → report door, reusing the deck's own research

*Priority: high. No model needed for the door; needs one for the content.*

`POST /api/decks/:slug/report/generate` exists but neither the deck page nor
the report empty state links to it. Add "Generate report" on the deck page and
a "Generate from this deck's research" action on the empty report page. No new
research pass: the deck's `research/notes.md` is the source. Decks built with
research-source `none` have no notes file — fall back to briefing from
`deck.yaml` slides (the reverse of `reportBrief`) instead of throwing.

> **Learned.** The endpoint existed and both UIs lacked the door — one grep for
> the route would have shown the work was a button, not a pipeline. The
> fallback reuses `flattenSlide`, which already excludes notes/cites/presenter,
> so deck-derived "research" cannot leak a grounding flag into the report.

### [x] BYOK run-level budget — a cap must never cut a run mid-deck

*Priority: high. No model needed.*

`reserveByokCall` (`src/byok-budget.js`) reserves per call and throws 429 when
`used + requested > limit`, so a 1M-cap user whose deck needs 1.2M dies
mid-run with a half-written `deck.yaml`. Local stays unlimited; Auto keeps
hard caps (operator money). For BYOK (user's own key, the cap is a safety
rail): estimate the whole run at plan time, show cost-vs-cap with an explicit
continue choice, reserve once per run, settle actuals per call with no mid-run
throw. Overrun degrades (fewer gap queries, skip optional passes), never
aborts written slides.

> **Learned.** Three things. Context must be passed explicitly, not assumed:
> the background deck runs (`startDeckRun`) execute detached from the request,
> so the run needs the user id handed to it — the request's `AsyncLocalStorage`
> does not reliably reach work that outlives the response. Anonymous and CLI
> callers resolve to no user id and stay unmetered exactly as before; that is
> existing behaviour, deliberately untouched. And the estimate only guards the
> entry: underestimate and the run still completes (settlement grows the row),
> overestimate and the user meets a false refusal — so estimates err low.

<a id="legacy-source-mapped-references"></a>

### [x] Source-mapped references slide before the closing slide

*Priority: medium. Needs a model to judge wording; the mapping is deterministic.*

`references` / `bibliography` / `data-source` types and per-slide `cites[]`
exist, but the writer is never asked for cites and grounding matches claims
against the whole notes blob, forgetting which source each came from. Keep
per-source page texts beside the merged notes, match each slide's grounded
claims per source, and emit one `references` slide second-to-last (structural:
no presenter, out of sweep/trim counting) listing each source with "used on
slides …". Best-effort by construction — a figure matching three sources lists
three — and entries obey the 220-char item cap.

> **Learned.** Four things, each found by rasterising a real deck, none visible
> in unit tests. Substring claim matching lies: "25" matches "2025" and "3%"
> matches "13%", so every source claimed every slide — matching must be
> token-bounded on both sides, with `%`/`°`/unit-glue letters as legal right
> edges. Deduplicated claims break "at least two": one repeated figure is one
> distinct claim, so bare numbers need occurrence counting while unit figures
> (`26.1%`, `139 USD`) link on a single hit. Even then, long junk pages match
> by frequency — the actual fix is narrowing candidates to the slide's own
> part, which the per-subtopic page tags make free. And junk in, junk mapped:
> confining a polluted part's sources to its own slides bounds the damage but
> the corpus pollution itself (a "path" query absorbing PATH rail articles) is
> the relevance floor's job, still open.

### [~] Canvas-like in-website slide editor

*Priority: high — direction revised 2026-09-30: full free, human-only.*

What exists: `SlideEditor.jsx` (typed form modal over validated `deck.yaml`),
chat turns that edit by instruction, per-slide toolbar (punch/swap/image/
move/duplicate/delete), lightbox actions, plus the human-only bounded pieces
landed 2026-09-30 (blank of any type without AI, semantic reorder, tell-to-add
door, image upload with badge). What is asked now: the whole PowerPoint/Canva
experience — click into an editor mode and freely do anything (add/duplicate/
remove slides, write, move/resize, add pictures), and that is the final slide.

Design (not built): a human-only layout-override layer, not model output.
Content stays semantic; a per-slide human `layout` block (geometry + paint —
chrome stays locked: banner, crest, slide numbers are graded marks and never
overridable) wins at render time. Model grammars exclude it everywhere
(unrepresentable beats scrubbed); every AI pass (sweep, trim, coherence,
punch, critic, insert, convert) preserves it verbatim or refuses the slide
with a visible reason. Freeform stays the rasterised full-bleed escape hatch.
Slices: (1) schema + validation + grammar exclusion + preservation tests, no
UI; (2) renderer applies overrides (one layout first, then a shared helper);
(3) per-pass preservation audits; (4) the visual editor surface
(click-to-select on the rendered slide, drag/resize, paint, textboxes, images).
Still open: paint fully custom vs theme-palette-first; override semantics on
theme switch and type swap (likely reset-with-confirm).

### [~] Add-new-slides-by-telling

*Priority: medium. Machinery existed; the deck-page door landed 2026-09-30.*

Chat structural commands ("add a slide at the end titled X"), the
`/api/decks/:slug/slides/:index/insert` endpoint (`insertDeckSlide`), the
"+ Add slide" menu, and per-section "+ Add as slide" from the report page all
work. What was missing is reaching them from a finished deck without knowing
the phrasing: a visible "tell it what to add" entry on the deck page that
routes into the existing chat-turn machinery. Landed beside manual add: a
"Tell it what to add…" input under the Slides header appends one AI-written
slide via the chat turn (`append one new slide, keep the rest`), while
"+ Add slide" stays the no-AI blank path. Still open: behaviour validation
against a live model turn (append lands, deck re-renders).

<a id="references-links"></a>

### [x] References slide carries clickable links

> **Done 2026-12-23** with *one talk* (Finish line, *Internals*, 8): each
> reference carries its address, a link in the `.pptx`; one too long for a line
> gives the site's name. The text below is the state before it.

The source-mapped slide exists and works (see the §11 item): second-to-last,
part-scoped "used on slides …", top 10, 220-char plain-text items rendered
numbered with no URLs and nothing clickable in the `.pptx`
(`src/layouts/core.js:1172`). The Research tab already links every sourced URL
including papers (title → URL, paper badge on arXiv/DOI). Options for the
slide: (a) append short URLs within the existing cap, (b) hyperlink items in
OOXML — needs URLs in the schema, but items are bare strings today, so this is
schema + renderer work, (c) leave the slide human-readable and keep links in
the Research tab only.

---

## 12. V2.1 — agent-native re-architecture (program)

The V2.1 program turns the pipeline-plus-wizard into an agent-native
workspace: the model orchestrates, a deterministic compiler turns semantic
intent into an editable scene, and the browser editor and the PPTX exporter
consume the same scene. Historical external design inputs informed this program; they are not required
to continue development. The repository-native procedure is
`docs/DEVELOPMENT-PROTOCOL.md`, entered through `AGENTS.md` and
`docs/CONTINUATION.md`. The roadmap remains the sole work registry.

<a id="focused-development-validation"></a>

- [x] **Focused development validation policy —2026-10-27.** Human direction
  reduces CPU/GPU pressure and repetitive testing of accepted old functionality.
  Test new/changed behaviour and directly affected boundaries; reuse accepted
  evidence elsewhere. Broaden only for concrete failures, shared-core impact,
  unresolved risk or explicit release requirements. Independent review uses
  retained evidence plus narrow challenge checks. Update contributor/protocol/
  acceptance and role instructions together; preserve assertions, integrity and
  independent acceptance. I4's existing broad run completed before this direction
  arrived and is retained, not repeated. No feature scope changes.
  On2026-10-28, remove CONTRIBUTING.md's stale full-suite default and link this
  policy, including browser/build isolation and honest unavailable-backend totals.

  > **Learned.** Repeating every historical suite per small slice made validation
  > dominate delivery. A change-specific gate inventory preserves meaningful
  > checks while allowing scoped work to finish; exact exclusions keep its limits
  > visible. The protocol
  > governs later plans and current review.

Rules that govern this section: `docs/ARCHITECTURE.md` describes only what
is actually built; platform assumptions (MCP/OAuth/SIWC, Vercel
limits/Workflow/Blob/Cron, SearXNG deployment, editor licences) are
time-sensitive and must be re-checked against official docs when each phase
starts, never carried forward from the workdoc.

The `canvas` branch is rejected as an architecture (PNG background + proxy
rectangles + server overrides + server rerender) and stays unmerged. Its
requirement record — filmstrip, stage, autosave, drag/resize, custom
text/image/shape, human-only manual edits — is absorbed by V2-5 below.

### [x] V2-0 baseline + first vertical slice

*Phase 0 + Phase 1 + smallest Phase 2/3 slice, on branch `v2`.*

Baseline: `main` at `3d11971`, suite 850/851 (sole failure the known
`byok-budget` locale expectation, pre-existing). Golden fixtures for the
migration: the specimen deck (`src/specimens.js`, one slide per type),
`decks/type-batch1..8` (per-family regression renders), and real generated
decks on disk (`exploring-first-impressions-*`, perovskite). Representative
themes: `warm-humanist` (reference), `swiss-international` (grid),
`editorial-magazine` (two-column + editorial flag), `corporate-clean-blue`
(offset frame), `sci-fi-hud` (sidebar frame), `gradient-mesh-dark` (plate
representative).

Built, all behaviourally validated (26 tests + rasterised reads of all six
recipes on `warm-humanist` and a dark plate theme):

- `packages/model/` — `DeckIntent`/`SlideIntent`/`ContentBlock`,
  `SlideScene`/`SceneElement` (+ `managed|customized|detached`),
  `DesignSystem` seam over existing theme tokens, command types with
  apply/inverse, legacy bridge. Runtime validation is JSON Schema + ajv,
  the same pattern as `src/validate.js`.
- `packages/compiler/` — deterministic `compileDeck`/`compileSlide` for
  six recipes (title, content, comparison, media, chart, process);
  `recompileSlide` preserves `customized` geometry by `semanticRef` and
  keeps human-added elements; `detached` returns the scene untouched.
- `packages/renderer-pptx/` — scene to editable native PPTX (text runs,
  shapes, charts with real series data, tables, images, lines, groups).
- `packages/editor/` — `sceneToSvg` (same scene object) plus `demo.html`,
  direct manipulation of real elements (drag, inline edit, nudge,
  delete), no PNG proxy.
- `tools/v2-slice.mjs` — intent to scene/SVG/PPTX across six themes.
- Legacy bridge covers six slice types; unmapped types return `null`
  with an explicit `unmapped` list rather than degrading.

> **Learned.** Five things were not obvious beforehand.
>
> `allOf` + `additionalProperties: false` across `$ref`s rejects the base's
> own properties — the scene schema has to be one merged object, the same
> trap the legacy schema avoids by never composing that way.
>
> pptxgenjs `addText` takes a flat run list with `breakLine` on the run
> ending each paragraph; passing one object per paragraph writes
> `[object Object]` into the slide XML with every check green except a
> byte read of the XML. Unzip-and-assert on literal text is the cheapest
> guard for a new exporter.
>
> Its `addChart` takes `(type, data, opts)`, not `({type, data}, opts)` —
> the wrong shape throws inside the library, which at least fails loudly.
> The chart grouping lesson from the legacy renderer (`barGrouping`, not
> `barStacked`) transfers unchanged.
>
> No TypeScript compiler in this slice, deliberately: the repo convention
> is JS-only and a `tsc` build step would destabilise the existing suite.
> Contracts are JSDoc typedefs mapping 1:1 to future interfaces plus JSON
> Schema at the boundary, so the `.js` to `.ts` move is a rename with
> types already written. The full TS workspace lands with V2-1.
>
> Process/comparison cards span the full content height with one or two
> lines of text sitting at the top — honest (nothing overflows, nothing
> shrinks) but the same leftover-bottom shape TRAPS warns about. Cards
> that size to their content belong to the full Phase 3 compiler, not the
> slice. Plate themes rendered flat backgrounds in the V2 path at
> slice time (no Chrome raster yet); plate support landed as
> V2-3F-5, which this entry predates.

### [x] V2-1 TypeScript workspace and full contracts

*Depends on: V2-0. Blocks: everything below.*

Introduce the TS toolchain and the monorepo boundaries without changing
product behaviour: `apps/web`, `apps/mcp`, `packages/model`,
`packages/core`, `packages/renderer-pptx`, `packages/renderer-docx`,
`packages/editor`, `packages/tools`, `packages/agent`, `packages/search`,
`packages/search-searxng`, `packages/import-pptx`, `packages/import-docx`,
`packages/storage`, `packages/storage-neon`, `packages/storage-local`,
`packages/blob`, `packages/mcp`, `packages/skill`. Strict TS for new
packages. The migration is incremental and evidence-driven, never a
repository-wide JS to TS conversion: Node 24 executes erasable-syntax TS
natively with no build step, so converted files keep working under the
existing `node --test` path; `erasableSyntaxOnly` plus `verbatimModuleSyntax`
hold that invariant, and relative imports name the actual `.ts` file.
AJV stays the runtime validator (no Zod migration): JSON Schema remains
the source of truth, AJV validates at runtime, and `json-schema-to-typescript`
generates the compile-time types from the schemas — checked in per schema
(`intent.generated.ts`, `scene.generated.ts`) with a byte-for-byte drift
test, never hand-duplicated. Hand-written types are allowed only where no
schema is authoritative (internal command/bridge contracts); no schema is
created purely for ceremony. Legacy deck.yaml stays readable through the
V2-0 bridge, extended type by type. Slice A converts `packages/model`
(intent/scene/commands/legacy; `design.js` stays JS until the theme seam
is typed in core extraction) with mechanical import-specifier updates only.
Slice B adds the remaining domain contracts `Project`/`Artifact`/
`FileRef`/`SourceRef` plus the `DesignSystem` theme seam if the evidence
says it belongs here (see Slice B proposal). Structured `ToolResult` /
`ToolError` are explicitly out of V2-1: they belong to V2-8 Agent
Runtime, where the tool registry, permissions, revision behaviour, and
error semantics actually exist, and freezing that contract in the model
package now would be premature.

Done when: an old deck loads into V2 representation through package APIs
with no user-visible change, `npm run typecheck` is clean, and the V2-0
tests pass with assertions unchanged (import specifiers excepted).

> **Learned.** Slice B closed V2-1 with `Project`/`Artifact`/`FileRef`/
> `SourceRef` as schema-first contracts (generated types + AJV validators
> + per-domain tests), and the hardening pass corrected two real issues.
> First, `detached` was implemented as read-only — rejecting even manual
> commands — when the architecture means compiler-hands-off; the guard
> now rejects locked elements only, with five tests proving detached
> scenes stay manually editable without flipping state. Second,
> `json-schema-to-typescript@15.0.1` with `maxItems: -1` deletes schema
> maxima but preserves `minItems` (verified in its normalizer, not just
> its docs), and its `if`/`then` passes through without degrading the
> generated `Artifact` type — so export invariants live in schema,
> enforced by AJV, with plain optional fields in TS. `ToolResult` was
> deliberately kept out of the model package for V2-8, and `DesignSystem`
> stays deferred to V2-2 core extraction rather than freezing the
> current theme-loader shape.

### [x] V2-2 deterministic core extraction

*Depends on: V2-1. Blocks: V2-3, V2-5. Implemented as slices V2-2A..V2-2F
below — no monolithic move. All six slices landed and verified; the
boundary test holds with zero allowlist entries. Legacy `src/render.js`,
`src/layouts/*`, and `src/report.js` stay operational as
oracle/compatibility; nothing is deleted until equivalent V2 coverage
exists.*

Core must not import model providers, SearXNG, Neon, Vercel, auth,
Binaries (LibreOffice/Poppler/Chromium/sharp), pptxgenjs outside the
PPTX renderer, or app code — the import boundary is asserted by
`test/v2-core-boundary.test.js` (TypeScript-parser-based, direction
matrix plus narrow named allowlist entries), not by convention. The
model→src/theme allowlist entry is gone with `design.js`; no
model/core escape to `src/` remains.

### [x] V2-2A — deterministic foundation

*First slice. Landed: `packages/core` exists with canonical `fit.ts`
(pure diagnostics sink, no process globals) and `chartpalette.ts`;
`src/fit.js` and `src/chartpalette.js` are thin compatibility facades
delegating to core, so every legacy caller runs unchanged; scene
dimensions have one model-level authority (`scene-constants.ts`,
drift-tested against the schema consts); the boundary test enforces
package directions with self-tests. Full suite green, themematrix clean.*

> **Learned.** The `lab()` Y coefficient caught a transcription slip
> during the port (`0.1805` vs legacy `0.0722`) — caught by reading the
> diff line-by-line before committing, not by any test, because both
> values produce plausible colors. Verbatim ports get a coefficient-level
> re-read. Also: `measure()`'s legacy no-style path produced `NaN`;
> the typed core measures it at 12pt instead — no caller ever hits that
> path (all pass styles), but the difference is recorded here rather
> than silently assumed.

### [x] V2-2B — DesignSystem contract + normalization

Schema-backed `DesignSystem` in `packages/model` (`design.schema.json`,
generated type, AJV validation, drift coverage) holding renderer-neutral
normalized design only — no `raw`, no paths, no PptxGenJS options, no
agent voice. Pure `normalizeDesign({theme, style?, mode})` in core
(palette/mode resolution, surface derivation, role decoration, margins,
chart-series passthrough); theme/style filesystem+YAML loading stays in
an adapter outside model/core; `packages/model/design.js` loses `raw`
and the `src/theme.js` import; the compiler consumes the normalized
contract; golden normalization tests (themes × modes, byte-compared);
compiler output byte-identical (`cmp` proof). No `textStyle` vocabulary
in core — generic `{family, weight, size, line, tracking, transform,
color}` only, mapped per renderer.

> **Learned.** Four corrections shaped the slice. Alpha is three
> different legacy representations, not one: 8-digit hex contributes
> `AA/255` at full precision, 0–100 transparency inverts to
> `1 - t/100`, shadow `opacity` passes through directly — each pinned
> by tests including real values (`transparency: 94`, `#FFFFFF80`).
> `layoutPreferences` carries declared string/number/boolean values
> unresolved (no defaults copy ahead of V2-2C); `notion-clean` proves
> the empty-map path. Surface `accent` stays optional (section surfaces
> legitimately lack it) and `cardFill` normalizes to `palette.surface`
> when undeclared. The `src/theme.js` raw-IO delegation was safe
> precisely because no test pins its error strings and message
> construction stayed in place — behavior preservation checked by the
> untouched legacy suite, not assumed.
>
> Hardening follow-up: `shape.radius` was read as `shape.radii` from
> raw theme data, so every theme silently received fallback radii behind
> a valid schema and stable goldens. Fixed with explicit radii pinning
> (warm-humanist 0.24/0.40/0.12, zero-radii mono, compact overlay) plus
> a hand-written raw→normalized crosswalk across palette, type, grid,
> shape, shadow, layout, decor, and chart — which immediately caught a
> second bad assumption (warm-humanist margin bottom is 0.55, not the
> 0.7 fallback). Lesson: snapshots prove stability, only semantic
> assertions prove mapping.

### [x] V2-2C — layout vocabulary + geometry

Renderer-neutral `AXES`/`resolveLayout`/`layoutOf` (memoization kept
unless it blocks the API), frame constants and `frameBox`, list/section
policy, rotation `footprint()` math. Direct `slide.add*` behavior stays
legacy. Composition test splits (vocabulary moves, drawing stays);
`frameBox` policy test moves intact.

> **Learned.** The effective-frame boundary is what makes the ontology
> split work: the legacy facade resolves `sidebar + wide-type → full`
> and core geometry receives only the final frame, so core cannot
> distinguish an explicit `full` from a compatibility-selected one —
> and never needs to. `orthogonalFootprint` is deliberately named for
> what it is (90/270 swap, otherwise identity); general rotation waits
> for V2-5 editor demand, and V2 `checkBounds` stays rotation-blind
> rather than invert the model←core direction for zero current
> benefit.

### [x] V2-2D — PPTX bytes renderer

Promote `packages/renderer-pptx` to `renderPptx(scenes, {title, author,
company, ...}) -> Uint8Array` with `renderPptxToFile` as an explicit
Node adapter. No `src/render.js` extraction.

> **Learned.** The old `scene-to-pptx.js` had only two trivial callers,
> so it was deleted rather than facaded — no parallel implementation
> exists. PptxGenJS line shapes serialize as native `<p:sp>` with
> `prst="line"`, not connectors; the test asserts the true marker.
> PPTX binaries are never byte-compared across renders (ZIP metadata
> drifts); slide counts, native markers, metadata, and rasters are the
> equivalence proof. Unprojected scene fields (rotation,
> element-level `SceneElement.opacity`, locked/provenance metadata) are
> recorded, not redesigned —
> V2-3/V2-5 extend fidelity when real consumers arrive.

### [x] V2-2E — ReportSpec + deterministic DOCX renderer

Schema-backed `ReportSpec` model contract (compatibility bridge from
the legacy report shape acceptable), then `packages/renderer-docx`:
pure OOXML builders + donor-bytes assembly + `tocPages`-explicit final
render. Donor discovery, identity loading, and the LibreOffice/Poppler
pagination pass stay outside; the two-pass TOC becomes provisional
render → external pagination → deterministic final render.

> **Learned.** Three extraction realities. First, the generator names
> the root type from schema `title`, not the `name` argument — so the
> V2 schema carries `title: ReportSpec`, with validation semantics
> proven identical to legacy by differential verdicts over a document
> battery. Second, optional named properties beside a `$ref` index
> signature fail strict tsc and the generator cannot fix it — the eight
> documentation-only declarations left the schema with zero validation
> change (same battery proves it). Third, no caller consumed
> `assembleDocx`'s JSZip return outside `report.js`, so the facade
> re-wraps canonical bytes with no behavioral surface at all. Quirks
> preserved verbatim: duplicate By-lines, TNR, TABLE OF CONTENT
> wording, unrendered subtitle, em-dash fallback.

### [x] V2-2F — chrome/brand compatibility seam

Renderer-neutral chrome geometry/policy into core (constants, luminance
rules, branding-mode policy over explicit chrome data — never the old
slide-type sets, which stay legacy). Brand probing stays an adapter
concern resolving to asset reference + intrinsic dimensions, never
paths in core. Records the locked-scene-element contract V2-3 will use
to emit chrome. Legacy render pixel-identical (raster proof).

> **Learned.** The effective-frame trick from V2-2C generalizes: the
> facade resolves legacy answers (crest fallback order, unknown-mode
> mapping, type-set suppression, presenter fallback text) into plain
> core inputs, so core policy never learns identity, paths, or the old
> ontology. Two pins worth keeping: unknown branding modes behave
> minimal-like (only absent means full), and a fallback-only crest
> draws with zero heading reservation — both look wrong enough to
> "fix" and both are current behavior. Opacity crosses the boundary
> as 0..1 with the PptxGenJS `transparency: round((1-opacity)*100)`
> mapping living in exactly one facade line. Post-review correction:
> dark footer foreground becomes white, but only presenter text
> inherits the legacy 55% PptxGenJS transparency (opacity 0.45) — slide
> numbers remain fully opaque. The canonical plan now carries distinct
> presenter/number opacities so V2-3 scene emission cannot make dark
> slide numbers translucent.

### [ ] V2-3 presentation quality (revised direction — see V2-3A)

*Depends on: V2-2. Blocks: V2-4, V2-5.*

The original "grow the recipe catalog" framing is superseded by the
accepted quality architecture: semantic intent hardening, deterministic
composition planning, recipe families driven by meaning, then fit/QA and
theme compatibility — with measurement (V2-3A) preceding mechanism.

### [x] V2-3A — quality measurement + benchmark baseline

Establishes L1/L2 finding contracts, scene semantic projection,
deterministic gates (schema, geometry, identity, block representation,
chart fidelity), monotony heuristics, five benchmark packs, five
counterfactual pairs with a recorded indifference baseline, theme
semantic-invariance testing, a versioned L3 rubric contract (no judge
runtime), and a byte-identical compiler-output regression proof. No
schema, recipe, or behavior changes.

> **Learned.** Counterfactual pairs must hold compiled content constant
> to mean anything: the first draft varied titles/wording alongside
> intent, which made two pairs trivially "sensitive" through text
> differences. Tightened pairs (identical blocks, intent-only deltas)
> record true indifference across all five — the honest baseline.
> Silent loss is real and now measured: stat/table/quote blocks and
> recipe-ignored lists vanish without diagnostics today.

### [x] V2-3B — semantic intent hardening

Purpose: define the minimum structured semantic vocabulary required so
meaning that currently disappears before Layer C can survive into
deterministic composition. Landed: `rhetoricalRole` (11),
`relationship` (6, no none/process), block `emphasis`, `evidenceRefs`,
separate `outcome` and `uncertainty` dimensions, image-only
`mediaRole`, chart-only `measure` with the honesty matrix against
`chartKind`, `takeaway` floor, semantic validator, evidence collector,
structured counterfactuals with indifference baseline, novice-vs-expert
reclassified as agent/L3. Deferred as decided: `resultStatus`
(replaced by outcome+uncertainty), `seriesSourceIds[][]`,
`compositionHint`, recipe expansion, composition planning.

> **Learned.** The honesty matrix needed a capability gap, not a
> bigger enum: `distribution`/`association` are valid intent with no
> honest current encoding, so they validate while flagging the gap
> for V2-3D instead of forcing a lying chart. Orthogonality had to be
> proven, not asserted — the cross-product tests (primary/unfavorable,
> primary/favorable/inconclusive) are what prevent the next collapse.
> Counterfactual tightening from V2-3A generalized: structured pairs
> hold all compiled content constant, so indifference is meaningful.

### [x] V2-3C — deterministic deck + slide composition planning

Purpose: introduce the deterministic deck-level composition pass
between semantic intent and scene compilation. It consumes structured
semantics, content structure, DesignSystem constraints, and neighboring
composition choices — never parsed free-text audience/objective/
narrative/designDirection/visualDirection. It establishes deck rhythm,
density, composition-family selection, emphasis targets, and related
machine-actionable planning without fighting customized/detached
scenes.

Landed as `packages/compiler/composition.ts`: 12 selectable families
(taper/timeline/set-overlap/term-glossary deferred with recorded
reasons), honesty-first precedence (capability gap → data-table +
finding, override honored unless dishonest, carriers, relationship,
role, shape), structural density units, weak-streak rhythm subordinate
to semantics, internal variantKeys, media/outcome/caveat/takeaway
treatments, section breaks, selection-basis tracking. Six structured
pairs plan-sensitive; scene compiler byte-identical; history preserved.

> **Learned.** Sensitivity must be measured at the right layer:
> rhetorical-role context-vs-evidence differs only in variantKey, which
> the (theme-oriented) projection deliberately excludes — so plan
> comparison uses full plans while theme invariance uses the
> variant-free projection. Each answers a different question and
> conflating them would fake either result.

### [x] V2-3D — representative composition mechanisms

Purpose: grow beyond the current six recipes using the
semantic/composition architecture established in B/C. This is not
porting the legacy slide-type catalog; the family count stays
provisional until B/C establish the real semantic boundaries.
Implement the representative composition mechanisms necessary for the
benchmark decks and important presentation classes.

> **Learned.** Five things. (1) Uniform placement beats per-family
> special cases: one `placePrimary` helper carrying survival, tone
> frames, and caveats keeps all twelve families honest with a single
> code path to audit. (2) Proportional distribution with a last-resort
> canvas clamp guarantees finite/in-bounds/positive geometry for any
> block count — content may overflow textually (V2-3E's job), boxes
> never vanish. (3) `selectRecipe` stays exported but is no longer
> canonical; canonical compilation is plan-first with the legacy path
> preserved for compatibility tests and demos. (4) Takeaway realization
> legitimately changed two old counterfactual pairs (takeaway text now
> renders) — the history file stays byte-identical while the test
> documents exactly which elements differ and why. (5) Outcome tone
> must be structural (frames, accent restraint), never red/green
> semantics, or themes cannot carry it.

### [x] V2-3E — fit + scene QA + chrome emission

Accepted head: `001edec`.

Purpose: integrate canonical fit/budget behavior, complete
deterministic scene QA, and emit chrome as ordinary locked
compiler-provenance scene elements shared by browser/PPTX rendering.
Preserve all V2-2 chrome behavior, including the dark-mode
presenter/slide-number opacity distinction. Native editability and
customized/detached preservation remain hard invariants.

Sequenced as three slices; the parent stays open until all three land.

### [x] V2-3E-1 — typography truth + fit/budgets

Accepted head: `bf11408`.

Layer-C TextRuns carry resolved typography (`role/family/weight/
tracking/line`, `transform: upper` where declared) via one canonical
`resolveRunStyle`; every compiler text path is fit-aware (shrink-only
canonical fit inside mechanism-owned boxes, longest-word guard, stat
sub-budgets, deterministic FitDiagnostics via `compileDeckDetailed`);
PPTX/SVG project the resolved fields with no client autofit;
customized geometry is refit against the preserved box; detached
returns untouched; historical baselines byte-identical with a new
focused 3E-1 baseline beside them.

Corrections landed before acceptance: exact floor stops (no rounded
scale may emit below its effective floor), paragraph-stack fitting
canonicalized into `core/fit.ts` (`fitScaleStack`, shared
shrink-search and floor rule), vertical one-line/stat constraints
obey floor semantics (`fitLineHeight`), stored `fitPolicy` on text
elements so customized recompilation refits with the same policy,
SVG shares the core emphasis/transform helpers; then floor-safe
rounding on every canonical return (`finishScale`), mixed-style
stack fitting in core (`fitStyledStack` measures each paragraph with
its drawn style; `uniformFloorBound` holds the strongest floor ratio
across every run), and an emitted-run floor invariant across all
families/themes/legacy paths.

> **Learned.** Because SlideScene is the visual source of truth and
> renderers do not receive DesignSystem, typography used for fitting
> must be resolved into Layer C rather than existing only transiently
> in the compiler — otherwise the fitter measures one style while the
> renderer draws another. And fitting chooses sizes inside
> mechanism-owned geometry; it does not reposition later elements
> using heuristic text-height arithmetic — which is why the wrap fit
> sums per-paragraph canonical heights instead of measuring one joined
> string (joining loses paragraph breaks inside `lineCount`).
>
> Floor diagnostics and floor enforcement are separate requirements:
> reporting that a floor was crossed is insufficient if the emitted
> size still crosses it — a rounded clamp scale (21.9pt against a 22pt
> floor) is a defect the diagnostic cannot excuse. Customized
> recompilation must preserve compiler fit policy as well as geometry;
> otherwise a stat/one-line element can change fitting semantics after
> a human resize.
>
> A floor belongs to every drawn run, not to the representative style
> of its text element. Uniform scaling therefore needs the strongest
> floor ratio across all participating runs, and fitting a mixed-role
> stack must measure the styles actually drawn. Rounding is part of
> floor enforcement: a mathematically legal raw scale is still invalid
> if quantization moves the emitted size below its floor.

### [x] V2-3E-2 — deterministic QA completion

Accepted head: `82dcd44`.

`analyzeDeck()` consumes the compiler's own evidence instead of
re-measuring: `FitDiagnostic`s become stable L1 findings
(`text-fit-floor-hit`, `text-word-floor-hit`, with slide/element/
role/block evidence), and the same invocation's composition plan
drives takeaway-realization checks (`takeaway-not-realized`,
`takeaway-treatment-mismatch`). One compile, one plan, one
deterministic finding order. No generic overlap rule, no contrast
QA, no chrome checks (those wait for 3E-3 chrome to exist), no
scores, no L3. QA observes compilation and mutates nothing.

> **Learned.** Deterministic QA should consume evidence produced by
> the authoritative compiler operation rather than recreate the
> operation with a second heuristic. A second overflow estimator
> would create two competing truths for whether text fits.
>
> A deterministic validator can prove that an authored takeaway
> requested as a verdict was actually emitted as that verdict. It
> cannot prove that the takeaway is persuasive, important, or well
> worded; those are semantic/visual evaluation questions.

### [x] V2-3E-3 — chrome emission + projection

Accepted head: `001edec`.

Compiler emits canonical core chrome policy as locked
compiler-provenance scene elements (title banner, content crest,
presenter, slide number) from explicit adapter-resolved
ChromeInput; renderers project scenes only. No ChromeInput means
byte-identical chrome-free scenes. Coverage is total: explicit
chrome must name every slide exactly once, or planning fails
before emission. Crest reservation follows emission, never bare
configuration: a disabled or asset-less crest earns zero heading
width.

> **Learned.** Explicit chrome configuration must have total slide
> coverage. Silently skipping an unconfigured slide also disables
> the QA that would have caught missing institutional marks.
>
> A layout reservation must correspond to a feature actually
> emitted, not merely a configured asset ratio. Otherwise disabling
> a crest can leave an invisible geometry penalty.

### [x] V2-3F — theme/plate compatibility + full quality evaluation (accepted with G1 correction)

Purpose: run the completed V2-3 compiler through representative themes
and compatibility paths, execute the V2-3A benchmark suite against the
improved system, and establish evidence that presentation quality
improved rather than merely layout variety. The later L3
semantic/visual evaluation harness may be wired here once explicitly
authorized. Completion evidence must combine clean deterministic L1
gates, useful L2 findings, counterfactual sensitivity in the intended
directions, theme semantic invariance, benchmark quality evidence, and
human milestone review.

This first slice is measurement-only and now accepted: a reproducible
benchmark evaluation runner, machine-readable L1/L2 and
counterfactual results, visual contact sheets, a human-readable
quality gap report, and a ranked improvement backlog. No compiler,
schema, renderer, or mechanism changes.

Dependency: V2-3A → V2-3B → V2-3C → V2-3D → V2-3E → V2-3F → V2-4.

First-slice evidence: `docs/history/V2-3F-EVAL-1.md` (runner
`tools/v2-benchmark.mjs`, intents `test/v2-benchmark-intents.js`,
assertions `test/v2-benchmark-3f.test.js`). Five hand-authored decks
× five themes × {plain, chromed}: representation, chart fidelity,
and takeaway realization clean on all 50 cells; structured
counterfactuals 6/6 sensitive; free-text-only pairs correctly
indifferent; theme semantics invariant. L1 confined to one emission
defect (headline takeaway duplicated in 9 families, with a
consequent footer-band intrusion) plus honest comparison-side
overflow. Verdict: material improvement over V2-3A, not yet usable
as a set — data-heavy closest, research/technical one small fix
away, decision needs shorter sides or capacity work.

Ranked backlog (defects first, then weaknesses, then capabilities):

- [x] V2-3F-1 — headline takeaway duplicated in 9 families
  (comparison, data-table, metric, chart, sequence, hierarchy,
  media-led, framed-prose, escape call trailing `takeawayEls`
  unguarded; prose-list/card-grid already guard). Small fix with
  outsized effect: closes duplicate-element-id and the footer-band
  intrusion together. Implementation in review; do not start the
  next backlog item until it passes.
- [x] V2-3F-3 — vertical rhythm: content clumps top, dead space
  below. Composition-level distribution work, not fitter tweaks.
  Accepted head: `a4057a4`.
  Sparse frameless text recenters in its region before fitting;
  dense regions, frames, titles, takeaways, and caveats unchanged.

> **Learned.** Whitespace inside a card reads as panel design, but
> the same whitespace under frameless text reads as broken layout —
> so the rhythm fix centers only frameless running text (prose,
> escape, divider blocks, unframed prose), never card tiles, chart
> regions, or media. And a fitter-adjacent measurement belongs in
> the fitting module: keeping `heightOf` out of mechanisms.ts
> preserves the static guardrail that layouts never do height
> arithmetic, with no exception carved for this feature.
>
> A decoration positioned from an allocation must follow the carrier
> when the carrier moves: the evidence accent rule now tracks the
> primary's actual box (as the tone rail already does) instead of
> the full region, or sparse centered content inherits a full-height
> rail it never earned.
- [x] V2-3F-4 — table density: even row heights strand text;
  header indistinguishable from body. Accepted head: `2311160`. Compiler resolves one
  Layer-C table layout (row heights, header bold+fill, contract
  typography/padding/grid) consumed verbatim by PPTX and SVG;
  short tables compact to content, dense tables keep the region
  with even rows, values byte-exact, tables stay native.

> **Learned.** When two renderers each compute layout from the same
> region, they agree nowhere that matters — unify by resolving
> presentation once in the compiler and projecting it verbatim in
> both. And a "modest" visual distinction still needs a real
> channel: header bold plus a theme-surface fill survives themes
> where either alone would vanish (white-on-white surfaces, dark
> grounds).
- [x] V2-3F-6 — caveat detachment: caveats pin to region bottom
  far below short content; hug content instead. Accepted head:
  `c61d9b3`. Attached caveats follow centered carriers at a 0.1in
  gap; dense, framed, table, and custom carriers keep the
  region-bottom band by design.

> **Learned.** A reserved band is a budget, not a position: the
> caveat reservation guarantees room, but where the band sits
> should follow the carrier it qualifies. Cluster placement must
> be decided before fitting (never move-then-refit), and the
> attachment decision has to observe the same centered-vs-full
> geometry the carrier actually drew — otherwise the two drift
> apart again.
- [x] V2-3F-5 — plate backgrounds: 10/34 themes normalize to flat
  bg, cardFill alpha dropped. Accepted head: `c67c5cc` (includes
  the SVG/PPTX background-layer parity correction). Scene carries
  optional background decor/image plus shape alpha; compiler
  resolves cardFill, native decor, and per-surface plate assets
  with a divider surface-ink rule; `src/v2-plates.js` rasterizes
  plates outside the deterministic packages; PPTX/SVG project the
  same contract. Evidence: `docs/history/V2-3F-EVAL-2.md` (35-cell scene
  diff, benchmark parity, rasters, OOXML reads).

> **Learned.** Background fidelity loss was three independent drops,
> not one: plate HTML had no asset seam back into the scene,
> `cardFill` was never read and the scene could not carry alpha,
> and normalized decor was never emitted. Decor belongs in the
> scene *background*, not as elements — dressing-as-elements would
> trip geometry QA, pollute semantic projections, and complicate
> preservation; as background it is invisible to every content
> check by construction. And translucency without the plate
> beneath it is nearly invisible, so the alpha slice only pays off
> together with the raster path — the two could not be sequenced
> as separate milestones. The readability catch (dark title plates
> vs dark palette text) was found by rasterising and looking, and
> its fix follows the surface contract that already existed rather
> than inventing plate-aware colors: content plates never flip
> lightness, so dividers are the only family that reads surface
> ink.
- [x] V2-3F-7 — comparison side capacity: honest floor-hits on
  real decision copy. Accepted head: `2816389`. Sides measured
  first at nominal demand with peer-row alignment, support shares
  the remainder instead of the fixed 1.2in reserve; fitting
  verifies after final geometry. Evidence: `docs/history/V2-3F-EVAL-3.md`
  (50 cells L1 20 → 0, no new findings, rasters read).

> **Learned.** A fixed reservation for variable content is a
> constant deciding whether text survives: the 1.2in support
> reserve starved 1.0in sides while a one-line callout held
> 2.33in. Measure demand before dividing space, serve the named
> element first (the branching-flow diamond precedent), and let
> the fitter verify after geometry is chosen — never move-then-
> refit, and never shrink to buy room. The 0.25in planning slack
> is deliberately generous (trailing whitespace is honest, a
> spurious floor-hit defeats the slice), and scarce space splits
> proportional to need so overflow stays diagnostic, never
> silent.
- [x] V2-3F-8 — table-cell fitting and chart-internal typography
  (carried boundary from 3E-1). Accepted head: `e542479`.
  Per-cell capacity evaluation with honest overflow diagnostics;
  bounded native chart-typography contract shared by PPTX/SVG.
  Evidence: `docs/history/V2-3F-EVAL-4.md` (50 cells L1/L2 zero,
  stress rasters, OOXML reads).

> **Learned.** Unmeasured internals fail silently in both
> directions at once: the scene understates (one-line rows for
> three-line cells) while PowerPoint overstates (expanding rows
> past the contract) and the SVG understates differently (first
> lines only, no chart labels) — with zero diagnostics anywhere.
> The fix is true demand plus explicit findings, not tighter
> budgets: rows take wrapped heights, columns are recorded so
> measurement and projection agree, labels resolve once, and
> overflow diagnoses per cell and per label. Two subtleties
> earned their comments: height findings must fire on text past
> the row, not padding squeeze, or dense-but-honest tables flood
> (proven on a raster); and cell measurement belongs in the
> fitting layer because a static guard owns that boundary since
> V2-3E-1. Squeeze keeps region discipline as the valid vessel
> with the diagnostic as the honesty — growing past the region
> would trade one overlap for another.
- [x] V2-3F-9 — implemented-vs-planned visual differentiation.
  Accepted head: `3033193`. Block-level `status` intent
  (`implemented`/`planned`/unspecified) with deterministic status
  treatments emitted as native editable scene elements. Evidence:
  `docs/history/V2-3F-EVAL-5.md` (50 cells L1/L2 zero, counterfactuals,
  rasters read on four themes plain+chromed).

> **Learned.** A visual distinction with two independent readings
> survives every degradation: words need no legend and fill-vs-
> outline needs no color, so monochrome, color loss, and dark
> grounds each leave one channel intact — high-contrast-mono is
> the proof, fully legible in pure black and white. New bands
> must enter demand models the same slice they land, or the
> allocation promises fit on a budget the band then eats (caught
> at 10.4pt vs a 13pt floor, fixed by reserving the band in side
> and support demand). Closed fixtures stay closed: the
> structured counterfactual file requires plan-level difference,
> which status correctly never produces, so status pairs live
> inline rather than forcing a baseline open. Absence stays
> meaningful by emitting nothing — no reservation, no element,
> no claim.

> **Learned.** A shared emitter can be correct locally while its
> call sites violate cardinality. Takeaway realization requires
> both exact authored content and exactly one scene element for the
> selected treatment. Checking only that the expected ID exists is
> insufficient.

- [x] V2-3F final gate — comprehensive quality evaluation
  (accepted). Evidence: `docs/history/V2-3F-FINAL-EVAL.md` (~300 slides
  inspected across 12 families, 8 themes, plain+chromed;
  semantic fidelity machine-clean; diagnostics probed honest;
  zero P0s, one P1, six P2s). Recommendation was CONDITIONAL
  PASS with P1-1 as the agreed correction; G1 below discharged
  it, so the gate stands accepted at `fdc7cf5`.
- [x] V2-3F-G1 — P1-1 word-width calibration and reproducible
  evidence (accepted at `fdc7cf5`). Rendered calibration proved the six
  Head findings true positives (mid-word splits) and exposed a
  genuine hyphen mismatch (`2000-cycle` breaks cleanly but
  measured unbreakable): findings reclassified, word rules now
  measure hyphen fragments; plus a committed matrix driver
  (`tools/v2-eval-matrix.mjs`, deterministic manifest) and a
  curated evidence set (`docs/v2-3f-g1-evidence/`). Benchmark
  stays 50 cells L1/L2 zero; rasters pixel-identical across
  eras. P2 backlog intact.

### [x] V2-4 browser scene renderer

*Depends on: V2-3 (accepted at `fdc7cf5`). Blocks: V2-5.*

Render scenes directly in the browser from the authoritative
Layer-C scene: a reusable renderer package plus a read-only
viewer first (V2-4A), then fidelity slices for tables/charts
and selection/editing affordances (later slices, planned in the
V2-4A report). Fixed slide viewport in canonical units, zoom,
filmstrip from the browser renderer, selection — no editing
yet, and no PPTX-to-PNG dependency for the interactive canvas.
LibreOffice/Poppler stay as export QA only. The earlier
"moveable/selecto first, Konva fallback" direction stands or
falls on the V2-4A architecture audit: the decision record
(`docs/history/V2-4A-RENDERER.md`) will confirm, refine, or supersede
it with explicit rationale before any renderer code lands.

Done when: the browser scene visually matches the exported PPTX for the
golden fixtures without LibreOffice in the loop.

### [x] V2-4A browser renderer foundation and read-only viewer (accepted at `c5b564a`)

Implemented on this branch: ADR (`docs/history/V2-4A-RENDERER.md`,
native inline-SVG DOM, no canvas framework), shared-projection
additions (opt-in text wrap, image sources, locked/semantic
identity, byte-stable defaults), framework-free mount module
(`packages/editor/scene-dom.js`), standalone viewer page with
filmstrip/zoom/keyboard/deep-links, four committed fixture
decks (drift-checked), 25 linkedom contract tests + 3
real-Chrome smoke tests green. Visual eval
(`docs/history/V2-4A-EVAL.md`, `docs/v2-4a-evidence/`, driver
`tools/v2-4a-eval.mjs`): geometry/chrome/tables/plates agree
with PPTX; two projection-calibration findings scoped to
V2-4B (F1 display-type first baseline, F2 preview type
scale); charts structurally exact without axes (V2-4C).

- [x] V2-4B projection calibration — size-proportional first
  baseline + true px type scale, before/after evidence
  (accepted at `34a758b`). Fix landed in
  `packages/editor/scene-svg.js`
  (`pt2px`, margin+ascent anchor); 10 new contract tests, 7
  proven to fail on the V2-4A baseline; eval
  `docs/history/V2-4B-EVAL.md` + `docs/v2-4b-evidence/`; PPTX
  reference unchanged.
- [~] V2-4C chart fidelity — per-kind SVG geometry, axes,
  signed/multi-series/pie honesty, data-exactness tests (in
  review). Pure projector `packages/editor/scene-chart.js`
  over the unchanged scene contract; 24 invariant tests, kind
  cases proven to fail on the V2-4B baseline; eval
  `docs/history/V2-4C-EVAL.md` + `docs/v2-4c-evidence/`. Series colors
  explicitly interim; theme-resolved `series[].color`
  carriage tracked as follow-up.
- [~] V2-4C-1 chart-integrity correction — truthful micro-scale
  tick labels and explicit multi-series pie marking (in
  review). Step-exact decimals with scientific fallback,
  finite-mapping guard, hollow "(not shown)" legend entries;
  13 tests, 6 proven to fail on the V2-4C baseline; eval
  `docs/history/V2-4C1-EVAL.md` + `docs/v2-4c1-evidence/`. V2-4C stays
  pending alongside it.
- [~] V2-4C-2 multi-series pie preservation — Layer-B fallback
  to editable tables (in review). `renderBlockPrimary` swaps
  pie/doughnut with 2+ series (same id/ref,
  `chart-fallback-table` diagnostic + QA code); 11 tests, 7
  proven to fail on the V2-4C-1 baseline; eval
  `docs/history/V2-4C2-EVAL.md` + `docs/v2-4c2-evidence/`. No schema
  change.
- [x] V2-4D browser fonts — bundle the display faces themes
  reference; document residual fallback (accepted at
  `2509968`: `docs/history/V2-4D-EVAL.md` + `docs/v2-4d-evidence/`,
  7 inventory tests + 3 gated Chrome smoke tests green, 48/48
  gated captures with no missing faces, full suite 1489/1490
  with only the known BYOK locale failure).
- [x] V2-4E selection model — read-only multiselect,
  hit-testing, overlays, keyboard focus, inspector (accepted
  at `1a52170`: `docs/history/V2-4E-EVAL.md` + `docs/v2-4e-evidence/`;
  includes the pending/failed font-gate race correction).
- [x] V2-4F live scenes — stateless DeckIntent compilation
  over the accepted pipeline, viewer Live panel over the
  shared mount path, zoom-pan spacer (accepted at `c45a473`:
  `docs/history/V2-4F-EVAL.md` + `docs/v2-4f-evidence/`; gate report
  `docs/history/V2-4-FINAL-EVAL.md` + `docs/v2-4-final-evidence/`).
- [x] V2-4E selection model — multi-select, focus,
  overlays, bounds inspection; still no mutation. (Landed as
  the V2-4E slice entry above.)
- [x] V2-4F live scenes — server compiles deck scenes on
  demand; viewer leaves fixtures. (Landed as the V2-4F slice
  and gate entries above.)
- [x] Export-validation seam at the PPTX boundary (V2-4 gate P2-4) — resolved
  by independently accepted V2-5A `06a0211`, not deferred work. Direct
  `renderPptx` and its filesystem adapter refuse unsafe multi-series
  pie/doughnut and invalid/empty native payloads before writing bytes. The full
  `test/v2-export-preflight-5a.test.js` file passed again in V2-PPTX-ID's 376-case
  matrix. Later [shape-identity correction](#native-pptx-shape-id-uniqueness)
  preserves this refusal contract; it does not replace semantic preflight.

  > **Learned.** Caller compilation cannot protect direct scene exporters;
  > the canonical byte renderer owns loss-prevention checks. This older pending
  > duplicate entry had survived after its accepted implementation and tests.
- [ ] Browser-suite parallelism investigation (V2-4 gate P2-1, V2-5A audit,
  V2-5C hang data). The historical unbounded `send()` diagnosis is resolved:
  `tools/chrome-shot.mjs` now has a 30-second CDP dispatch timeout with cleanup.
  Current acceptance uses serial browser files, process watchdogs and no shared
  Vite-dist build overlap; V2-8G executed all 26 serial files successfully.
  Retain this isolation strategy. Any later attempt to permit parallel execution
  must measure process/build/output contention and LibreOffice/Chrome load;
  the old 0.4s/0.5s build-duration comparison did not rule out shared-output races.
  This entry does not require new parallelism or another harness rewrite before
  current bounded serial validation can run.


<a id="v2-acceptance-ci-parity"></a>

- [ ] **V2 acceptance CI parity.** Existing `.github/workflows/ci.yml` triggers
  for main pushes/PRs and runs default concurrent `npm test`; it does not provision
  the isolated acceptance PostgreSQL backend or retain source-bound visual/native
  evidence. It cannot replace the current V2 acceptance run during a busy local
  window. A separately bounded validation-tooling task should align the intended
  trigger, complete inventory, serial browser/build isolation, honest absent-backend
  handling, renderer/font prerequisites and retained original artifacts. Reuse
  existing CI where suitable; no paid runner or workflow execution is selected by
  this planning entry. This does not block the approved local I1 validation.

### [~] V2-5 real editor, commands, autosave

*Depends on: V2-4 (accepted at `5beba39`). Blocks: V2-8 (agent edits ride the same commands).*

- [x] V2-5A export safety, editor architecture, command
  contracts (accepted at `06a0211`).
- [x] V2-5B atomic command engine & revisioned history (accepted
  at `4d16a2f`).
- [x] V2-5B-1 concurrent safety + exact undo restoration
  (accepted at `4d16a2f`).
- [x] V2-5C native canvas editing — drag/nudge/delete, undo/redo,
  tombstone suppression (accepted at `b7915aa`).
- [x] V2-5C-1 drag coordinate fidelity — divide (not multiply)
  by rendered scale, per-axis scales, corrected scale tests
  plus Chrome displacement matrix (accepted at `b7915aa`).
- [x] V2-5D inline text editing + native insertion — direct
  text edit through one `element.updateText` per session,
  `element.add` UI for text/rect/roundRect, rich-text refusal,
  conflict preservation, overflow warnings, native export
  (accepted at `73eb531`).
- [x] V2-5E resize, style, and interaction hardening — eight
  resize handles through atomic `element.setGeometry`, shape
  styling through `element.setStyle` with `styleCustomized`
  preservation, cascaded insertion, in-flight text-commit guard,
  and layout-stable double-click (accepted at `b69472a`).
- [x] V2-5F multi-paragraph editing and text formatting —
  uniform-paragraph drafts with slot-attached styles plus
  paragraph-scoped `element.setTextStyle` under a
  `formatCustomized` ownership model (accepted at `f2d29c9`).
- [x] V2-5G native chart-data editing — `element.setChartData`
  with fail-closed pie/doughnut conversion, `dataCustomized`
  preservation, dock grid inspector, and native OOXML
  verification (accepted at `9d2b660`).
- [x] V2-5H native table editing — `element.setTableData` with
  full-matrix validation, `tableCustomized` preservation, dock
  grid panel, verbatim text fidelity, and native `<a:tbl>`
  verification (accepted at `cd7d069`).
- [x] V2-5I visual slide management — blank insert, deep
  duplication with deck-wide identity, atomic delete, drag and
  keyboard reorder, filmstrip multiselect, and revisioned
  detach, all through the engine (accepted at `7068972`).
- [x] V2-5J Layers panel and object arrangement (accepted at
  `dd4ab9b`) — authoritative layer tree with selection sync,
  `element.reorder` under a z-is-the-rank contract, user locks
  with system-chrome protection enforced at the canonical
  primitive, truthful hide/show, and native PPTX parity
  (`docs/history/V2-5J-EVAL.md` + `docs/layers-evidence/`;
  lock-boundary correction `docs/history/V2-5J1-EVAL.md`, same head).
- [x] V2-5K new-slide layout gallery — manual slide creation
  from editable Layer-C skeletons, independent of the AI
  composition selector. Small deterministic template registry
  (stable id, name, category, description, use case, preview,
  scene builder) producing valid scenes through the accepted
  `slide.insert` engine path: blank / layout / duplicate
  chooser over `+ Slide`, searchable category-filtered gallery
  with truthful same-scene SVG previews, human provenance +
  `customized` ownership, sibling-sampled theme fallback, and
  native PPTX export. Layout switching on existing slides is
  explicitly out of scope (future item below). Accepted at
  `fa557c4`: `docs/history/V2-5K-EVAL.md` +
  `docs/layout-gallery-evidence/` (headless 31/31, Chrome 9/9,
  fail-first proven on `dd4ab9b`, benchmark 50 cells L1 zero);
  legacy audit `docs/history/V2-LAYOUT-CATALOG-MAP.md` (74 types counted
  from the schema: 17 direct, 27 alias, 5 partial, 25 omitted
  with mechanics recorded).
- [x] V2-6A durable project storage and revision-safe save/load —
  accepted at `af812ad` (independent review clean; V2-6A-1
  correction included): versioned project documents
  (`packages/projects/`) over the existing SQLite database
  (`ProjectStore` seam), explicit save/load/list/rename/delete with
  optimistic concurrency, engine-revision vs durable-revision
  binding, confirmed-save UI with refresh recovery and a coalesced
  autosave lane, hosted session gating, and native export from
  stored documents (`docs/history/V2-6-PERSISTENCE-ARCHITECTURE.md`,
  `docs/history/V2-6A-EVAL.md`, `docs/v2-6a-evidence/`; headless 17/17,
  Chrome 5/5, fail-first proven on `fa557c4`).
- [x] V2-6A-1 ownership isolation and revision-safe renaming —
  accepted at `af812ad` (independent review clean): exact-match
  ownership through one canonical predicate (ownerless rows are
  never public, no silent claiming), and renames gated on
  `baseRevision` with transactional stale/noop outcomes carried
  through HTTP, client, and dialog (`docs/history/V2-6A1-EVAL.md`;
  `test/v2-projects-6a1.test.js` 18/18, fail-first proven on
  `a5fa83b`).
- [x] V2-6B durable project history, audit trail, and recovery —
  accepted at `0ec8aa4` (independent review clean): bounded
  recoverable snapshots (newest 20 per project, older rows
  audit-only) plus command-provenance audit records committed
  atomically with every save, revision-safe restore-as-new (stale
  refuses, pruned answers 410), baseline migration for pre-history
  projects, owner-scoped history endpoints, and a restrained
  Version History dialog with preview and guarded restore
  (`docs/history/V2-6B-EVAL.md`, `docs/v2-6b-evidence/`;
  `test/v2-projects-6b.test.js` 29/29,
  `test/v2-edit-chrome-6b.test.js` 4/4, fail-first proven on
  `af812ad`).

  > **Learned.** The stage going stale after restore exposed that
  > `attachEditor` only ever pushed scenes to the viewer on commits:
  > opening a project whose scenes differ from the fixture left the
  > viewer behind while the engine and filmstrip moved on — invisible
  > whenever fixture equals saved state, which is why two slices
  > never saw it. Seating viewer scenes at attach (without firing a
  > commit sync, so the one-sync-per-commit contract stands) is the
  > kind of seam that only a real content-changing open can verify;
  > the 6b Chrome restore assertion is now its guard. Also:
  > coalesced autosaves stay attributable by sending the envelope
  > ids committed since the last confirmed save, and audit rows must
  > structurally exclude op payloads (asserted per row) rather than
  > merely promise not to execute them.
<a id="v2-6c-acceptance"></a>

- [x] V2-6C hosted persistence and multi-instance safety —
  accepted at `97a12de` (phase three of V2-6):
  one ProjectStore interface over two adapters — SQLite unchanged
  by default, PostgreSQL 16 opt-in via `FORGE_PROJECTS_BACKEND`
  with an explicit URL — with DB-level transactions (row lock +
  compare-and-swap, no per-process mutex), honest 503 on
  misconfiguration (never silent fallback), a shared contract
  suite run unmodified on both backends, multi-process races,
  fault injection, and browser flows against Postgres
  (`docs/history/V2-6C-EVAL.md`, `docs/history/V2-6C-HOSTED-STORAGE.md`,
  `docs/v2-6c-evidence/`; contract 17/17 × 2, concurrency 11/11,
  faults 8/8, Chrome 3/3, fail-first proven on `0ec8aa4`).
  V2-6 parent stays `[ ]` until hosted readiness is verified.

  > **Learned.** Three things were not obvious beforehand.
  >
  > Idempotent DDL inside write transactions deadlocks in
  > Postgres: two concurrent writers both running
  > CREATE-IF-MISSING take the table/index locks in opposite
  > orders. The SQLite lane had masked this completely (one open
  > transaction per process, serialized in JS). Schema ensure
  > belongs outside transactions, memoized per pool.
  >
  > A dead checked-out `pg` client emits `error` with no listener
  > and crashes the process — separately from the pending query's
  > own rejection, so the failure arrives twice and the loud one
  > wins. Attach the swallow handler at checkout; the query error
  > still maps to `storage-unavailable` exactly once.
  >
  > Store resolution must sit inside each route's try block. At
  > module scope of the handler it throws past `mapStoreError`,
  > turning an honest 503 into a generic 500 — the misconfigured
  > fault test caught it, not review.
<a id="v2-7a-validation"></a>

- [x] V2-7A unified workspace foundation — phase one of V2-7
  (independently accepted at `fe749fb`, 2026-10-15): Workspace dashboard
  over the real project API with AI/layout/blank creation,
  `#/projects` + `#/project/:id[/history]` routes, and the editor
  unified into a top-bar / rails / contextual-inspector shell with
  present mode, leave guards, and an honest assistant placeholder
  (`docs/history/V2-7A-EVAL.md`, `docs/history/V2-7-FRONTEND-ARCHITECTURE.md`,
  `docs/v2-7a-evidence/`; creation builders 4/4 headless and complete
  final validation recorded below; independent decision in
  `docs/reviews/V2-7A-fe749fb.json`). No engine, adapter, or command
  changes; generation-to-project handoff explicitly scoped as
  the V2-7B blocker below.

  Final validation completed at `fe749fb` with 2127/2127 disjoint regression cases,
  a supplemental hosted login/save/export/reopen pass, build, typecheck and all 50
  benchmark cells. Bounded serial Chrome/build isolation and an ephemeral
  Forge-only PostgreSQL service were retained. Independent review of `3037faf`
  issued HOLD (`docs/reviews/V2-7A-3037faf.json`). Narrow corrections cover central
  route guards, authoritative dirty/save completion, failed-save retention through
  Done, discarded-document follow-up suppression, font-gated viewer readiness,
  hosted error metadata, narrow control reachability, monotonic undo expectations
  and complete-suite evidence coverage. No assertions are relaxed. Shell
  chart/table, redo/discard, pending drafts and narrow inspector behavior receive
  actual browser checks. Exact attempts and measurements are retained in
  `docs/history/V2-7A-EVAL.md`; the separate final review accepted `fe749fb` against
  pushed evidence `1888c6b`, independently rerunning 81 primary cases plus command
  gates and inspecting all 15 images. The prior HOLD is preserved as history. The separate BYOK
  locale probe still fails under en-IN; the existing Fit padding issue below is
  measured and recorded, without expanding the slice.

  Look-ahead: a shared route guard and the existing engine/project primitives also
  support a future generation handoff without adding another document or router.
  No generation, AI runtime, compiler, renderer or persistence feature is added.

  > **Learned.** UI status is not durable ownership: Done must preserve an
  > unsaved document, Save & leave must await newer edits, and Discard must
  > suppress writes without stranding the old document if replacement fails.
  > Binding can race font readiness; navigation can race browser history.
  > A real export click caught authentication that a bearer-only API probe missed.
<a id="v2-7b-candidate"></a>

- [x] V2-7B generation-to-project handoff — connect generated `deck.yaml`
  content to persisted, editable Layer-C projects. V2-7B-1 conversion/creation
  was independently accepted at `662f7d6`. Human direction approved the V2-7B-2
  explicit **Open in editor** action on 2026-10-16. That browser implementation
  is independently accepted at `03cc89e` with complete validation and a separate
  decision, for conversions admitted by B1.
  "Create with AI" opens legacy chat, whose completed presentations now offer
  the editor action while retaining legacy access. Conditional conversion and
  whole-deck refusals remain the B1 boundary; no full legacy parity is claimed.

  **Sequence.** Both approved slices are implemented. B2's final 199-file matrix
  passes 2233 cases plus a distinct hosted PostgreSQL browser/CLI/export case;
  full details and limitations are in [V2-7B-2-EVAL.md](history/V2-7B-2-EVAL.md).
  The separate reviewer accepted generation → project → edit → save/reopen →
  native-export for supported source decks. Broader V2-7 hosted/Vercel readiness
  and full legacy conversion parity remain outside this checkmark.
  Automatic navigation is outside the approved explicit-action slice.

  <a id="v2-7b-2-plan"></a>

  **V2-7B-2 approved task contract — explicit browser handoff.**
  Final validation (2026-10-16): corrected expired-session focus above the
  composer and reran all gates on source `03cc89e`; independently accepted below.
  Human direction on 2026-10-16 approved the explicit **Open in editor** action
  on completion cards and the existing deck page, with safe create/reopen,
  preservation, diagnostics and original-deck access as described below.
  Implementation is authorized; independent acceptance remains required.

  - **Baseline/dependencies:** independently accepted source
    `662f7d6a08647d431eded1ea17c5d13e7ca1c591`, separate decision
    V2-7B-1-662f7d6; planning checkout
    `924f157cad244d0c3888627e8f3ee5c97e51058a` on `v2`. Accepted imports,
    project stores/history, editor commands, authenticated downloads and guarded
    router are prerequisites to reuse, not replacements to build.
  - **Surface/scope:** add the same explicit action to completed deck
    chats (including threads with later turns) and the existing deck page.
    Preserve report actions and access to the original deck. Show progress,
    prevent duplicate submissions, create/reopen through the accepted HTTP
    service and navigate only after a successful response using the existing
    guarded router. An expired view, logout or changed source selection must
    not navigate when an older request completes. Cancelling departure leaves
    the created project available from Projects.
  - **Retry/data contract:** both entry points use one deterministic, versioned
    browser request identity per owner/source (the service supplies owner/slug
    scoping), stable across reloads, tabs and ambiguous network responses.
    Use the existing atomic receipts, never mutable `origin`, chat-local
    storage or an in-memory map as durable truth. Reopen the current human-edited
    project, never recompile it on retry. Source-change/deleted-target conflicts
    remain actionable refusals with access to Projects and the original deck;
    do not silently rotate identity, replace edits or resurrect deletion.
    Creating a second imported copy is outside this slice.
  - **Refusal/accessibility contract:** display structured conversion diagnostics
    for unsupported content/identity/fit, distinguish incomplete/changing source,
    auth/verification, unavailable storage and network errors, and keep the
    original deck usable. Controls have accessible names, keyboard activation,
    announced progress/errors and reliable focus after refusal. No successful
    import or saved state is claimed before server confirmation.
  - **Invariants/non-goals:** semantic intent → canonical compiler → editable
    scene; unchanged model/layout boundary, conversion coverage, ownership,
    security policy and revision checks. No new content mappings, portable
    assets/notes/source storage, automatic regeneration, project-list merger,
    cover thumbnails, agent runtime, framework migration or deployment.
  - **Evidence/gates:** correctness, data integrity, authorization, human-edit
    preservation and backward compatibility through the actual HTTP service;
    browser completion/deck-page entry, double click, reload/retry after an
    ambiguous response, cross-tab identity, owner switch and late-response
    cleanup; unsupported/incomplete source and deleted/changed imports;
    edit text/chart/table → undo/redo → save → dashboard reopen → history and
    authenticated native export. Verify keyboard/focus/Escape, desktop and
    narrow screenshots, unclipped diagnostics, inspector visibility and measured
    canvas stability. Inspect native OOXML and rasterized output. Deployment
    safety is limited to proving no deployment/migration is introduced.
  - **Regression/measurement:** extend the accepted complete test inventory;
    non-browser bulk, browser/build/plate owners in bounded serial isolation,
    isolated PostgreSQL contracts plus concurrency/fault tests, production build,
    typecheck and all 50 canonical benchmark cells. Measure cold/warm handoff
    and opening a 60-slide imported deck; record implementation SHA/backend,
    exact leaf pass/fail/skip/cancelled/unexecuted totals and visual evidence.
    Wait for a quiet shared-machine window before expensive checks. Unavailable
    PostgreSQL is unexecuted. Keep BYOK locale and pre-existing Fit overflow
    separate; do not absorb either into this feature.
  - **Look-ahead:** V2-8 can replace legacy generation while retaining the same
    saved project/command boundary. File/asset support belongs to V2-9 or a
    separately approved converter extension. Later list consolidation must
    consume durable identity rather than infer links from editable metadata.
  - **Acceptance/stop:** surface direction and bounded scope are approved;
    implement/verify and obtain a separate exact-commit ACCEPT/HOLD.
    Push focused source, tests, documentation and evidence only to `origin/v2`.
    Do not check off the parent before its full browser workflow is proven;
    stop after review/handoff without starting V2-8 or other feature work.

  **V2-7B-2 independently accepted (2026-10-16).** Exact source `03cc89e`,
  separate decision/report. Final 199-file matrix:
  2233 passing plus distinct hosted PostgreSQL double-click/CLI/export 1; no
  required skips/cancellations/unexecuted cases. Build/typecheck/50 cells pass;
  30 final images inspected. Independent 57/57 successful primary reruns and
  fresh native inspection support acceptance. The earlier independent 10 pass/1 fail
  restore timeout is explicitly unresolved, not green; its bounded investigation
  is [registered separately](#v2-7b-2-restore-timeout). BYOK locale, Fit and B1
  conditional coverage/refusals remain. Evidence-only capture settling corrected
  an offscreen chat-action image; original and replacement are retained.
  See [evaluation](history/V2-7B-2-EVAL.md) for exact totals and measurement boundaries.
  This closes the approved handoff; next-candidate implementation is not authorized.

  > **Learned.** Stable identity must outlive both UI entry points and ambiguous
  > responses; it belongs in server receipts, never editable origin metadata.
  > Invalidating stale work also needs visible recovery. A DOM-present action
  > may still be below a fixed composer, so evidence must wait for settled bounds.
  > A later passing run cannot explain an earlier untraced timeout: retain both
  > outcomes, inspect actual trusted events/requests and state uncertainty.
  > Look-ahead: future AI/runtime and project-list work can reuse the saved project,
  > command and durable receipt boundaries without synchronizing legacy copies.

  **V2-7B-1 approved task contract — conversion and durable creation boundary.**

  - **Baseline/dependencies:** accepted source
    `fe749fb41e744961df156e8b9dcf80f0155b4e0b`, branch `v2`; documentation recovery
    starts at `10bb104a1e3125fc69bbef5c64987bb4a34134ef`. V2-3 compiler, V2-4
    scene renderer, V2-5 commands, V2-6A/B/C stores/history and V2-7A shell are
    accepted prerequisites. Fresh planning spot checks: legacy bridge 3/3 and
    all-layout/manual-creation builders 4/4; protocol validator 0 errors/warnings.
    These are recovery checks, not validation of the proposed feature.
  - **Scope/rationale:** one shared, headless conversion-and-create service over
    the existing model/compiler and ProjectStore, with thin authenticated HTTP
    and CLI entry points. Inspect all 74 schema types and their content fields;
    record exact conversion coverage, including theme/style/mode, section and
    presenter metadata, visible `speaker_note` versus actual `notes`, citations,
    images, native chart/table data and semantic relationships. Implement
    faithful conversions supported by existing semantic/compiler primitives.
    Every remaining type/field must produce a specific refusal before any
    project is written; do not drop slides, truncate facts, flatten content,
    substitute a generic text dump or pretend partial coverage is full parity.
    New semantic/compiler mechanisms need a separately agreed scope extension.
  - **Creation semantics:** convert a validated, completed source snapshot;
    reject incomplete generation, invalid input, unsupported content and unsafe
    asset references before persistence. Both source access and target creation
    obey existing authorization; no cross-owner import or silent claiming.
    Source files remain intact. Repeating the same creation request, including
    simultaneous requests and retries after an ambiguous response, returns the
    same owned project rather than duplicates. A later edit to that project
    never triggers automatic recompilation or replacement. A changed source
    snapshot is a conflict requiring an explicit new import, not an overwrite.
    Keep source identity/provenance sufficient to diagnose that decision.
  - **Invariants/look-ahead:** generated content → validated semantic intent →
    deterministic compile → validated scenes → atomic project/history creation.
    The model receives no coordinates, fonts or palette values. Reuse theme
    normalization, plate/chrome policy, native renderer and owner-scoped store;
    any compilation orchestration shared with `compileLiveDeck` belongs below
    HTTP so the CLI uses it too. Retry identity must be durable on SQLite and
    PostgreSQL, not a process-local map. Do not repurpose the existing legacy
    `GET /api/decks/:slug/project` metadata response as a V2 document. The seam
    returns project identity and structured diagnostics so V2-7B-2 can navigate
    through the accepted guards and V2-8/V2-9 can reuse creation/asset boundaries
    without acquiring a second document or editing path.
  - **Non-goals:** chat/briefing redesign, browser handoff, AI editing/runtime,
    full legacy visual parity, new layout families, arbitrary PPTX import,
    general uploads/asset lifecycle, list consolidation/thumbnails, Fit or BYOK
    fixes, framework migration, paid infrastructure, deployment or production
    data migration. If existing assets cannot be represented safely through
    accepted primitives, refuse with diagnostics and record the dependency here.
  - **Acceptance:** supported content survives source → intent → scenes → store
    → reload → native export with stable order/identity and exact chart/table
    data, citations and the correct visible/notes distinction. Every audited
    unsupported case refuses atomically, leaving source and projects unchanged.
    Real HTTP and CLI calls share behavior. Retry/concurrency, storage failure,
    restart recovery, ownership and unchanged human-edited-project cases pass
    on both backends. Publish the precise supported/blocked matrix; leave the
    parent and browser-handoff entry incomplete.
  - **Common gates:** correctness, integrity, authorization, native PPTX,
    regression testing, evidence and backward compatibility apply directly.
    Ownership/undo apply to reopening and editing the created document: accepted
    commands must retain ownership and undo/redo; no regeneration is introduced.
    Browser interaction applies to opening the service-created project in the
    existing editor and guard/cleanup regression checks, not a new chat action.
    Accessibility/responsive checks protect that existing surface; there is no
    redesigned UI. Deployment-safety gate is limited to isolated test services
    and no production operations.
  - **Required evidence:** fail-first field/coverage and atomic-refusal tests;
    real CLI/HTTP source-owner and target-owner tests; duplicate-request races,
    response-loss retries, restart/fault cases on SQLite and owned PostgreSQL;
    edit/save/reopen, undo/redo and navigation checks using converted projects;
    native OOXML data assertions plus inspected slide rasters and screenshots.
    Measure conversion, persistence and existing-editor opening time at ordinary
    deck size and valid boundary sizes; report refused over-limit inputs too.
    Run non-browser bulk, all browser/build owners in bounded serial isolation,
    both store contracts and persistence/fault checks, production build,
    typecheck and canonical 50-cell benchmark. Freeze a new exact inventory and
    watchdog commands before expensive execution; extend the state schema and
    validator's milestone/check mapping together rather than relabeling 7A
    evidence as 7B evidence. Wait for a shared-machine quiet window. Unavailable
    PostgreSQL is unexecuted. Model-free fixtures prove conversion only; any
    live writing-quality claim requires a named hosted Auto run and economical
    budget use, never an Ollama substitute.
  - **Standing limits/report/stop:** preserve the separate BYOK locale failure
    and measured Fit padding defect. Report exact tested SHA/delta, backend,
    commands, leaf pass/fail/skip/cancelled/unexecuted totals, coverage/refusals,
    native/visual findings, timings, corrections and residual risks in a linked
    evaluation after authorization. Commit focused changes to `origin/v2`;
    require independent ACCEPT/HOLD for the exact source, without self-acceptance.
    Implementation approval covers this contract; stop on any required
    scope/security-policy change, or after the bounded slice's review/handoff.
    Acceptance permits planning V2-7B-2, not automatic coding of that next slice.
  **V2-7B-1 independently accepted (2026-10-16).** Exact source
  Decision: V2-7B-1-662f7d6, supplied by a
  separate reviewer context. Independent execution: 80/80 plus build, typecheck,
  protocol, 50-cell benchmark and native checks.
  `662f7d6`: all 197 required files / 2207 leaf cases pass, plus one distinct actual
  hosted PostgreSQL HTTP/CLI replay/export check. Build, typecheck and all 50
  benchmark cells pass. All 23 final images were inspected; exact 480×900 narrow
  geometry and native relationship preservation are retained in
  [V2-7B-1-EVAL.md](history/V2-7B-1-EVAL.md). B2 now completes the separately approved
  explicit-action workflow above; the B1 evidence remains its historical prerequisite.

  > **Learned.** Field/string survival is weaker than meaning preservation:
  > stat qualifiers must remain attached, context cannot become a fake step,
  > repeated section titles need their ordinal, and Before/After roles are
  > content. Real-server policy and cold-process races need direct checks;
  > static proxies and warm caches concealed both. Durable request identity
  > must survive edited metadata, deletion, restart and ambiguous responses.

  **Audited dependencies / limits (2026-10-16).** Fifty type names have
  field-gated converters; 24 refuse entirely. Supported names still refuse
  unaudited fields, capacity/fit failures and unsupported chart/table/flow
  semantics. Actual speaker notes and claim citations need accepted scene/source
  storage; media/freeform and institutional brand/identity need an audited
  portable asset/chrome adapter. These dependencies belong to the later
  V2-8/V2-9 or separately agreed conversion scope, not the V2-7B-2 UI action.
  Inherited operator/owner identity is included in refusal, preventing blank
  metadata from silently dropping institutional furniture. V2-7B-2 surfaces
  these diagnostics and retains the legacy deck when import refuses; it cannot
  advertise full legacy parity. See the linked evaluation for the exact matrix.

- [x] Repository-native development continuity — direct repository workflow,
  source-backed product/decision records, planner/implementer/reviewer roles,
  acceptance gates and schema-validated state. Implements the approved continuity
  protocol alongside final V2-7A validation; see `docs/DEVELOPMENT-PROTOCOL.md`
  and `docs/CONTINUATION.md`. Independently accepted with `fe749fb`: 18/18 current governance
  tests and a separate earlier cold-start audit, with findings corrected
  (`docs/v2-7a-evidence/CONTINUITY-VALIDATION.md`). Full evidence scope and retained
  output consistency now have negative coverage. V2-7A acceptance is sourced to
  the separate final decision; it does not authorize V2-7B implementation. Look-ahead: roles retain the existing engine/storage boundaries
  and work across future milestones without a provider-specific relay.

  > **Learned.** Accepted-baseline pointers must distinguish historical eval
  > recommendations from later acceptance. Documentation commits cannot embed
  > their own future SHA, so state names the code being evaluated. Browser
  > isolation must include build-only and indirect plate-render test owners,
  > and evidence reruns need unique
  > log paths. A cold-start read exposed contradictions green unit tests missed.
  > Per-document save suppression needs rollback on failed replacement, and
  > read-only mode must retain unsaved ownership. Direct disk samples can show
  > usable headroom despite high system PSI; headless desktop focus loss needs
  > tracing before it is classified as a product key-handler defect.
<a id="workspace-followups"></a>

- [x] Workspace followups after the generation handoff — saved first-slide
  covers, unified discovery and production-control separation are independently
  accepted in [V2-7C-1](#v2-7c-1-plan), [V2-7C-2](#v2-7c-2-plan) and
  [V2-7C-3](#v2-7c-3-plan). Discovery reuses the revision-scoped scene resource;
  the editor and standalone harness share one document and command implementation.
  AI editing remains V2-8. Registered Fit, restore-timeout and capture followups
  remain below; parent V2-7 hosted completion is still open.

  > **Learned.** Workspace discovery and production controls can change without
  > duplicating project identity or editing state. Each surface change needs its
  > own accepted behavior and settled visual evidence; successful prerequisite
  > slices do not validate the next one. Later agent/artifact work can reuse the
  > same revisioned documents and commands.

<a id="v2-7c-3-plan"></a>

- [x] V2-7C-3 production editor controls — **independently accepted 2026-10-18**.
  The human selected **Standalone scene viewer only** for the fixture selector,
  Live compiler, duplicate Projects dialog and developer diagnostics. Keep the
  project editor focused on the saved document, human editing and viewing.

  - **Baseline/task entry:** independently accepted C2 source
    `bf1bd8f7dbce827be04ed530b2e7330b385e8baa`,
    decision, checkout
    `abadb9ec3177cf265e578505c13dd829c0845a89`, branch `v2`.
    Source/evidence spot-checks confirm that checkout has no app/package/src/test/tool
    delta after accepted source. C1/C2 discovery and B2 explicit handoff remain
    prerequisites. The existing shared viewer already distinguishes embedded
    `#/project/:id` from standalone `scenes.html`; use that boundary.
  - **Scope/direction:** fixture selection, deterministic Live compilation and
    the saved-project harness dialog remain available in standalone scenes only.
    The embedded editor uses guarded Workspace/Projects navigation. Internal
    scene/element IDs, semantic references, compiler state and engine revision
    diagnostics stay in standalone visible readouts; production keeps descriptive
    slide/selection/locked/layout status, truthful persisted save/conflict states
    and every contextual formatting command. Preserve machine-facing data hooks.
    Retain previous/next, zoom/Fit, Edit/Done, text/shape insertion and pending-text
    Commit/Cancel, plus top-bar title/save/undo/redo/history/export/present and rails.
    Keep toolbar height stable and controls keyboard reachable on narrow layouts;
    no new Advanced menu or production shortcut to the developer harness.
  - **Invariants/non-goals:** one engine/document, same revisioned commands,
    pending edit/navigation/rename/save/conflict guards and authoritative native
    export. No compiler/model/schema/store/auth-policy changes. No redesign of
    contextual format controls, Fit correction, new insertion types, AI runtime,
    legacy removal, deployment, migration or paid infrastructure. Existing
    recovery reloads remain usable even though duplicate discovery UI moves.
  - **Look-ahead:** V2-8 consumes canonical scene/command APIs and stable internal
    IDs, not the visible diagnostic strings. V2-10 artifact unification can reuse
    the already accepted workspace destination. Mode-dependent presentation must
    not fork viewer state or duplicate command implementations.
  - **Gates/acceptance:** normal project UI has no fixture/Live/harness controls
    or raw diagnostic readouts; standalone retains their real behavior. Ordinary
    editing, read-only inspection, save/reopen, undo/redo, locks/layers, history,
    insertion, project switching and pending saves/text drafts still work. Verify
    truthful error/recovery and Escape/focus return, settled desktop/narrow/dark
    controls and no canvas shift on selection. Adapt only selectors/entry paths
    intentionally changed by this direction; preserve the original behavioral
    assertions and standalone guard coverage. Add complete dedicated Chrome
    coverage on SQLite and isolated PostgreSQL; include full7A in the focused gate.
  - **Required evidence:** extend the disjoint complete inventory, run all bulk
    files, bounded serial browser/build owners, PostgreSQL contracts and process/
    fault tests, production build, strict typecheck and all50 benchmark cells.
    Inspect current screenshots and rasterized authenticated native exports;
    record canvas measurements, actual backend/source and exact leaf totals.
    Browser/build/LibreOffice owners never overlap. Wait for an appropriate quiet
    window; never use other projects' databases or stop unrelated work. Common
    correctness/data/security/undo/ownership/native/browser/accessibility/response/
    regression/documentation/compatibility gates apply as regressions; deployment
    safety is out of scope because no deployment is authorized.
  - **Standing limits:** BYOK locale remains a separate failed probe; Fit, the
    recurring B2 restore timeout and existing canonical capture timing retain
    their owning entries. Missing PostgreSQL means unexecuted, never passing.
  - **Validation:** source `484875f`,206-file matrix2330/2330 plus1 distinct
    hosted case; focused37/37 and54 repeated backend cases pass; build/typecheck/
    all50cells pass;123 final images and7 native pages inspected. BYOK remains
    separate9/1; prior B2 timeout did not recur. [Exact evaluation](history/V2-7C-3-EVAL.md).
    Separate ACCEPT names exact source
    `484875ff5c826a34028889ed2fc6118bfdc407ad`; independent69/69, build/type/
    protocol/50cells and8 native pages verified. Both existing and fresh visual
    evidence were inspected. Owned test container removed and5544closed; pre-removal
    database count unavailable as explicitly recorded, not inferred0.
  - **Review/stop:** preserve exact implementation SHA and attempts, scoped fixes,
    files, totals/performance/limitations and acceptance recommendation. Use one
    separate high-effort reviewer for exact-source ACCEPT/HOLD; the implementer
    cannot accept itself. Push focused commits to `origin/v2`, preserve the three
    unrelated untracked items and stop after C3 review/handoff. No dependent feature.

  > **Learned.** A loaded project has edited-scene state even when no unsaved
  > mutation exists; read-only text must follow persistence state. Human labels
  > and machine identity need separate presentation without changing hooks or
  > command IDs. Moving the duplicate discovery dialog requires preserving its
  > standalone switch guards while proving production Workspace navigation.
  > Look-ahead: V2-8 and V2-10 can retain the same IDs/commands/resources; no future
  > item needs the removed visible diagnostics. Fit and capture timing remain
  > separate defects, not reasons to fork the viewer or relax test assertions.

<a id="v2-7c-2-plan"></a>

- [x] V2-7C-2 project-list consolidation — **independently accepted 2026-10-18**.
  Before this slice, Projects listed legacy generated decks/reports while
  Presentations listed saved editable projects. One Projects destination now
  discovers both, with distinct original/copy entries, search and type filters.

  - **Baseline/task entry:** independently accepted source
    `f79ae07d6ad1696da3106a2a1148ae0ce7f58f51`,
    C1 decision; planning checkout
    `aa309357166e091eb008643eef2134e43964d2d1` on `v2`. Runtime/tests are
    unchanged from that accepted source. C1 cover lifecycle and B2 explicit
    conversion/reopening are prerequisites, not work to recreate.
  - **Approved direction:** **one Projects grid** containing both saved editable
    presentations and generated decks/reports, with search/type filters and clear
    type labels. Keep originals and saved copies as distinct entries; the sidebar
    Projects shortcut opens this page. The human's “ok start” follows the explicit
    recommended-grid proposal and authorizes this bounded slice. Implementation
    starts from checkout `519088738ce4ea5d0162ba81d54e4db5282f31fd`.
  - **Bounded behavior:** consolidate discovery/navigation and
    duplicated list affordances, preserving chats, keyboard search, legacy
    content-search access, report-only projects and report/research/script routes.
    Each entry opens its existing destination. Generated content retains the
    explicit Open in editor action, conversion refusals and original access;
    list reads never create or migrate a project. Existing creation, rename,
    deletion, history, export and saved-cover behavior remain available in the
    applicable entry context. Deletion targets must identify the selected copy.
  - **Data/lifecycle invariants:** reuse canonical authorized metadata reads and
    typed, source-qualified identities rather than matching titles/slugs across
    stores. Do not invent durable lineage from mutable origin metadata, hide
    copies, merge documents, change ownership or delete both copies together.
    Preserve C1 near-viewport work/cache bounds and scene authority. Isolate
    source loading/errors with truthful partial-result and retry states; stale
    query/account responses cannot publish or silently act under a new session.
  - **Non-goals:** artifact/document/store unification, schema migration,
    automatic conversion, new report/file/agent capability, cover redesign,
    toolbar polish, Fit, the older restore-timeout investigation, unrelated
    canonical capture cleanup, deployment and paid infrastructure. These remain
    separate roadmap items. No framework migration or new security policy.
  - **Look-ahead:** V2-8 project tools and V2-10 artifact unification can consume
    a typed read projection without mistaking this discovery catalog for a new
    persisted project model. Preserve canonical document IDs, command paths,
    routes and import receipts so later artifact work does not need to undo an
    inferred merge. Toolbar polish follows this list slice separately.
  - **Gates/evidence:** correctness, authorization, compatibility, read-only data
    integrity, browser/accessibility/responsiveness and evidence apply. History,
    undo/redo, regeneration and native export are regression invariants. Test
    both entry kinds, report-only sources, colliding names/identifiers, search,
    type selection, partial failures/retry, stale queries, identity changes,
    navigation guards and correctly scoped destructive actions. Prove real
    owner/admin/local behavior on SQLite and isolated PostgreSQL as applicable.
    Inspect desktop/narrow/dark/empty/error views after settled rail transitions
    and verify hit targets and preview/card bounds. Extend the complete test
    inventory; run bounded serial browser/build owners, PG contracts/faults,
    build, typecheck, 50-cell benchmark and native regressions. Wait for a quiet
    shared-machine window before expensive checks. Preserve BYOK locale and
    other standing limitations separately; unavailable services are unexecuted.
  - **Acceptance/stop:** once direction is supplied, record it and the final
    bounded contract before coding. Retain exact source, counts, commands,
    visuals, performance and corrections; separate independent ACCEPT/HOLD is
    required. Push scoped work to `origin/v2`; preserve unrelated files. Stop
    after this slice's review/handoff without starting toolbar or agent work.

  **Completion.** Exact source `bf1bd8f7dbce827be04ed530b2e7330b385e8baa`,
  separate ACCEPT,
  [evaluation](history/V2-7C-2-EVAL.md). All approved entry/navigation/search/lifecycle and
  copy-scoped deletion behavior is implemented. Selected 205-file matrix 2320 plus
  distinct hosted 1 pass, zero final skips/cancellations/required unexecuted cases;
  independent 109/109, build/typecheck/50 cells and actual native checks pass.
  106 finalized images and seven native pages inspected; reviewer also inspected
  44 fresh browser captures and three fresh native pages. The original B2 timeout
  remains failed and unexplained despite its unchanged passing retry. BYOK locale,
  Fit and canonical capture timing remain in their existing entries. No next
  toolbar/agent feature, deployment or migration was started.

  > **Learned.** A unified list is a source-qualified read projection, not durable
  > lineage: colliding titles and identifiers must keep both documents visible.
  > Independent source failures and account/query lifetimes need their own fences.
  > Modal containment, errors and invoker restoration share one lifecycle; actual
  > StrictMode exposed cleanup ordering that production alone did not reveal.
  > Existing fixture servers must isolate every newly visible canonical source.
  > Look-ahead: V2-8/V2-10 can reuse canonical IDs, commands, receipts and this typed
  > projection without undoing a document merge. Later unchecked workspace work
  > now starts with toolbar direction, with discovery preserved as built.

<a id="v2-7c-1-plan"></a>

- [x] V2-7C-1 saved-project first-slide covers — **independently accepted on 2026-10-17**.
  Human direction selected real first-slide previews above the existing card
  title/actions in the current Projects grid. This is the first bounded workspace
  polish slice; list consolidation is now accepted in C2; toolbar direction remains
  in the workspace followups entry.

  - **Baseline/task entry:** accepted source
    `03cc89ef233db5469066599391cbaac68c2fc646`, separate
    B2 decision; planning checkout
    `b8dc42504d28eec63269cffa55a86ec1fca003c1` on `v2`. Existing project API,
    stores/history, saved scene SVG projection and font loader are prerequisites.
  - **Scope/behavior:** a real first-saved-slide preview above each saved-project
    card's title and current actions. Clicking its labeled preview opens the same
    project. Preserve the slide's proportions inside a fixed 16:9 preview region;
    loading, blank slides and unavailable previews retain that space and leave
    Open/History/Rename/Export/Delete available. Saved edits, first-slide reorder,
    deletion and history restoration must be reflected on dashboard reopening.
  - **Data boundary:** shared headless first-slide projection over canonical
    ProjectStore reads, exposed through a thin authenticated JSON cover route.
    List metadata remains small; never fetch every full deck for thumbnails.
    Return only requested identity/revision and first scene, with no persistent
    thumbnail files or schema migration. Existing owner/admin/local access policy
    applies, with private no-store responses and version mismatch refusal.
  - **Browser lifecycle/performance:** near-viewport loading with bounded parallel
    work, cancellation on departure, bounded memory-only revision cache and
    sign-in invalidation. Render only after canonical scene validation and the
    existing font gate, using the existing sceneToSvg renderer. Late/stale results
    cannot replace a newer preview or survive an account change. Preview failure
    is local to that card, with retry and no false saved/render-success claim.
    Bound oversized preview responses and stalled work; don't introduce a worker
    fleet, background rendering service, browser screenshot cache or paid storage.
  - **Invariants/non-goals:** no scene/intent/engine/native-export mutation,
    compiler/layout changes, model calls, data/security-policy changes, project
    list merger, cover picker, uploaded cover, editor toolbar work, Fit fix,
    restore-timeout investigation, AI runtime, deployment or migration. These
    existing roadmap tasks are not silently absorbed or reordered.
  - **Gate applicability:** correctness, authorization, read-only integrity,
    browser/accessibility/responsiveness, compatibility and evidence all apply.
    Undo/redo, regeneration and native exports are regression invariants; covers
    do not introduce mutations. Deployment safety means proving no deployment,
    migration or new retained artifacts, not claiming hosted launch readiness.
  - **Verification:** pure projection/cache/cancellation tests; actual authenticated
    HTTP on SQLite and isolated PostgreSQL; browser real production server/CSP
    covering grid cards, blank/layout/imported/detached/hidden/content variants,
    saved edits/reorder/restore/reopen, keyboard, narrow/dark views, failure/retry,
    deleted/stale targets, account switch, loading bounds and cleanup. Measure
    response bytes, many-project request concurrency, first-visible-preview time
    and card bounds before/after loading. Compare SVG to the same saved scene and
    inspect final desktop/narrow screenshots. Existing render/native regression
    suites preserve fidelity; no new live writing-quality claim is needed.
  - **Complete regression:** extend the full current inventory with focused cover
    unit/HTTP/Chrome files, then run non-browser bulk, bounded serial browser/
    build/plate owners, isolated PostgreSQL contracts/import/concurrency/faults,
    production build, typecheck and all 50 canonical benchmark cells. Retain the
    unchanged BYOK locale failure separately. PostgreSQL unavailable means
    unexecuted, never passing. Inspect quiet-window CPU/memory/I/O before expensive
    checks; never stop unrelated work or use another project's database.
  - **Acceptance/report/stop:** retain baseline and exact implementation SHA,
    executed pass/fail/skip/cancel/unexecuted totals, corrections, measurements,
    screenshots, limitations and separate exact-source ACCEPT/HOLD. Push focused
    changes/evidence to origin/v2; no self-acceptance. Stop after this slice's
    independent review and handoff, before list consolidation or other features.
  - **Look-ahead:** covers are a disposable read projection of saved scenes, not
    new project truth. Later unified lists can consume the same identity/revision
    resource; cloud artifact lifecycle and asset adapters remain independent.

  **Completed and independently accepted.** Exact source `f79ae07`, compared
  with accepted B2 `03cc89e`; decision/report.
  The approved surface, bounded read/cache lifecycle, real saved revision updates,
  failure recovery, account invalidation and actual dev StrictMode are implemented.
  The complete 202-file matrix passes 2278/2278 plus one distinct hosted supplement
  (2279 total), with zero fail/skip/cancel/unexecuted required cases. Focused 44,
  repeated PG Chrome 12/HTTP 9, build/typecheck/50 cells and 39 inspected images pass.
  Independent review reran 87 primary cases plus one narrow diagnostic, native
  three-page export, type/protocol/50 cells; all passed. See
  [evaluation](history/V2-7C-1-EVAL.md) for exact counts and performance boundaries.

  > **Learned.** A preview is a disposable saved-scene read, but its view, account,
  > asynchronous preparation and browser font faces each have a lifetime. Clearing
  > a failed promise does not reset a failed FontFace; static WOFF fallback can
  > mask a WOFF2 outage. Actual resource failures exposed both retry defects.
  > Responsive screenshots can precede a rail transition even after fonts/cover
  > readiness; settled geometry/hit targets distinguish capture timing from a
  > persistent layout defect. Cross-cutting guidance is in TRAPS.md.
  > **Look-ahead/completion propagation.** List consolidation can reuse the same
  > project identity/revision cover resource. No schema, asset store, editing
  > authority or renderer fork needs removal. The parent followup now starts
  > with consolidation; Fit, toolbar, prior restore timeout and AI remain separate.

<a id="catalog-loading-layout-stability"></a>

### [ ] Catalog source-loading layout stability

The saved-project grid can be interactive while generated-deck/report discovery
is still pending. A controlled V2-8B review trace shows that removal of the loading
status row moves Open upward32px, allowing a previously measured point to hit
Delete instead. This is inherited catalog geometry, unchanged by the durable core;
its confirmation dialog prevents immediate deletion. Agree a bounded frontend
polish contract for keeping card actions stable as source loading settles, while
retaining truthful partial/error states. The V2-8B correction waits for settled
reads/stable hit targets in the remount test; it does not fix this product layout.
Evidence: controlled trace
and HOLD review. The original untraced sequence remains
unexplained beyond its observed wrong Delete action; controlled evidence is distinct.

<a id="viewer-fit-content-box"></a>

- [ ] Viewer Fit content-box accounting — the scroller's 24px padding on
  each side is currently included in the fit input, so a 720px stage lives in a
  720px border box with 768px scroll width; the last24px are initially offscreen.
  The same calculation/padding exists at accepted `97a12de`, so this is a
  pre-existing viewer defect, not a V2-7A selection shift. Validate content-box
  fit while preserving zoom/pan and the no-reflow editing contract. Measurement:
  `docs/v2-7a-evidence/canvas-hosted.json` and final visual review.
<a id="v2-7b-2-restore-timeout"></a>

- [ ] Investigate the isolated V2-7B-2 history-restore browser timeout.
  Preserve the independent 10-pass/1-timeout attempt and compare trusted event
  targets, settled control geometry and restore request/response traces on a
  bounded reproduction; determine product failure versus harness dispatch/timing
  before changing either. Successful canonical PostgreSQL 11 and instrumented
  reruns do not establish the first timeout's cause. Evidence is retained in the
  independent B2 review; no product regression has
  been established. During C2 source `bf1bd8f` validation the unchanged SQLite
  file reproduced the restore wait timeout (10 pass/1 fail); one unchanged bounded
  complete-file retry passed11/11. Both logs and exact per-file selection are
  retained in [C2 evidence](history/V2-7C-2-EVAL.md). This recurrence remains unexplained;
  the C2 dialog-helper correction does not establish its cause. This is a validation
  followup, not conversion/feature scope.
<a id="v2-7b-2-source-retry-timeout"></a>

- [x] Classify and correct the traced completed-chat source-retry gesture miss observed during
  V2-8A validation of `f5591f7`. The unchanged SQLite B2 file passed 10/11 but
  timed out waiting for the saved editor after retrying a source read; this is
  a different case from the history-restore timeout above. Retain the first raw
  attempt, trusted pointer/hit-target/geometry traces and import request outcomes.
  The full-file diagnostic reproduced the same source-retry wait failure: trusted
  down hit the action, up 3.4ms later hit its explanatory paragraph after a 26px
  vertical move, click targeted the ancestor and no import request was sent.
  This establishes a harness gesture miss for the traced reproduction; the exact
  original untraced sequence remains unknown. The test helper now waits mount
  animations/fonts, uses instant nearest scrolling and 3 consecutive settled,
  unobscured center comparisons before trusted dispatch. Complete corrected file
  passes 11/11; the final helper diagnostic passes 1/1 with down/up/click all on the
  stable action and one dark import200. Full refrozen 209-file matrix2393/2393 plus
  distinct headless 1 and independent 148/148 accepted at `d4f446c`; no product code or
  assertion changed. The older restore timeout above
  remains unexplained. Retained attempts/traces.

  > **Learned.** An enabled hit-tested button can move between separate trusted
  > press/release calls; stable visible geometry is a prerequisite for dispatch,
  > not an arbitrary sleep or a reason to bypass the real click handler.

<a id="v2-7c-1-narrow-capture"></a>

- [ ] Settle responsive rail geometry before canonical narrow screenshot capture.
  Preserve existing assertions and wait for the relevant transition plus stable,
  unobscured preview edges and action hit targets. C1 review established transient
  resize occlusion, not persistent layout failure, and supplied a separate passing
  RAF/hit-target diagnostic and settled main capture. Consolidate that evidence
  gate into the canonical harness without a fixed sleep or weakened bounds.
  Exact review/provenance.
  The same canonical evidence cleanup should wait for completed C2 search requests
  before no-match capture and scroll the B2 handoff action above its fixed composer.
  Supplemental settled captures already exist in prior reviews; C3 preserves the
  canonical limits and supplies its own settled toolbar views. Keep this bounded
  harness work separate from production layout changes.

<a id="mixed-run-svg-parity"></a>

- [x] (built since; `scene-svg.js` lays styled runs out one by one) Render mixed-style paragraph runs faithfully in SVG before advertising
  their visual parity in Assistant editing. V2-8A's headless fixture exposes an
  inherited difference: scene/native PPTX retain the second run's italic/size/
  colour, while `packages/editor/scene-svg.js:textSvg` joins paragraph wording
  and applies the first run's style. The same difference exists before and after
  the content edit; exact scene preservation does not prove per-run SVG fidelity.
  Keep canonical run data, ownership and geometry; design wrapping/baseline parity
  against real native rasters without flattening styles. This is separate renderer
  scope, not a V2-8A tool rewrite or an implicit feature authorization.

<a id="native-pptx-shape-id-uniqueness"></a>

- [x] Audit and correct canonical native PPTX nonvisual shape-ID collisions.
  Independently accepted on 2026-10-22 at `45c2c4c`, following the explicit narrow
  correction request. The inherited V2-8D/E slide 1 IDs `[1,2,3,2]` now export as
  `[1,2,3,4]`. The canonical renderer reserves all existing IDs, retains first
  lexical identities and changes only later duplicates; ambiguous shape-target
  references refuse export. Scene geometry/styles/native content and relationships
  remain exact. Already-valid archives retain their bytes; old exports are not
  silently rewritten. [Contract/results](history/V2-PPTX-ID-EVAL.md),
  independent ACCEPT.
  Required 376/376 across 19 files, typecheck and 50 cells passed; independent 271/271
  plus 5 overlapping repeats, 54-part audit, 161 original hashes and nine fresh raster
  pages/six pixel-identical comparisons establish the bounded correction.
  Interactive Microsoft PowerPoint remains unexecuted; no full interactive-
  fidelity claim. Legacy generation retains its separate audit below.
  Original discovery,
  [Open XML identifier reference](https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.presentation.nonvisualdrawingproperties.id?view=openxml-3.0.1).

  > **Learned.** Independent table and ordinary-shape counters can collide despite
  > valid-looking rasters. Reserve later IDs before allocating replacements, and
  > never guess an ambiguous reference target. Same-archive auditing proves native
  > payload preservation without fresh-export timestamp exceptions. Look-ahead:
  > imported/grouped/connected/animated objects must preserve their identity graph;
  > this generated-output adapter is not a general imported-file repair API.

- [ ] Audit legacy generation exports for the same upstream shape-ID formula.
  V2-PPTX-ID deliberately corrects the canonical scene renderer; legacy
  `src/layouts/core.js` and `src/layouts/special.js` still call PptxGenJS native
  tables directly. Shared library behavior makes collisions a concrete risk,
  but no legacy consumer failure has been established by the V2 fixture.
  Reproduce against representative legacy decks and apply the same generated-
  output identity contract if affected, with preserved native parts/rasters.
  Do not infer legacy fidelity from the V2 correction or rewrite legacy layouts.

- [ ] Remaining slide-management direction — explicit relayout/reset policy
  beyond the accepted V2-5I insert/duplicate/delete/reorder/multiselect/detach
  surface. Agree preservation rules before implementation; persistence is already
  provided by V2-6A/B/C, not a prerequisite still to build.

Editor capability boundaries (planning only for the remaining scope):

- **Layers beyond V2-5J** — grouping and overlap-management affordances;
  tree, selection sync, reorder, lock and visibility already shipped in V2-5J.
- **New slide from layout library** — accepted in V2-5K
  above (gallery of editable slide skeletons; the legacy 74
  slide-type vocabulary maps to it via
  `docs/history/V2-LAYOUT-CATALOG-MAP.md`). AI generation must NOT be
  rigidly constrained to those 75 types: the flexible
  composition architecture remains the generation path. Both
  systems produce Layer-C scenes.
- **Layout switching on existing slides** — changing a
  populated slide's composition after creation. Needs semantic
  content mapping, preservation of human edits, and explicit
  treatment of unmatched objects; never discard existing
  content to fit another template. Future slice after V2-5K.
- **Frontend consolidation** — a coherent PowerPoint/Canva-like
  editing workspace, saved projects, and an integrated AI
  assistant, not a pile of unrelated developer tools. Related to
  (not a duplicate of) V2-7, which covers the hosted shell.

Direct manipulation of real scene elements (the `demo.html` primitive
grown up): inline text, drag/resize/rotate, nudge, multi-select,
snapping, align/distribute, z-order, layers, group/ungroup, lock,
copy/paste, undo/redo, add text/image/shape/line, chart/table/diagram
editing, slide add/delete/duplicate/reorder, notes, contextual
properties. Every mutation is a command with an inverse through the V2-0
seam; agent operations use the same command system as human edits.
Manual-edit preservation has automated tests (the V2-0 suite is the
seed). No tldraw without an explicit licensing decision.

Done when: a user builds and revises a slide without opening a schema
form, and a later agent content change preserves their geometry.
Additionally, and explicitly: browser direct manipulation executes the
shared command path rather than mutating scenes directly (the current
demo page writes `element.paragraphs` in place — that seam must close
here); inline human text edits have defined semantic/scene ownership so
an unrelated agent semantic edit never silently overwrites them; human
deletion of a compiler-generated element has defined persistence
semantics (suppression/tombstone representation to be designed, not a
local workaround) so a later recompile does not resurrect it;
delete/restore participates in undo/redo; agent and human mutations use
the same command/revision machinery; detached scenes remain manually
editable; and only an explicit relayout/reset operation may
intentionally discard applicable manual overrides.

### [ ] V2-6 cloud persistence and artifact lifecycle

*Depends on: V2-1 (storage interfaces). Independent of V2-2..V2-5;
do not let it jump the queue ahead of the editor.*

Storage interfaces with Neon/Postgres (durable: users, projects, files
metadata, sources, intents, scenes as JSONB, revisions, runs, encrypted
provider-connection references) and Vercel Private Blob (uploads,
exports, previews) adapters; filesystem/SQLite adapters for local mode.
Core never imports Neon/Vercel. Durable project truth until user
deletion; generated exports/previews/temp files get TTLs with an
"Export expired / Generate again" state, never whole-project deletion.
Vercel Cron over an idempotent metadata-driven cleanup endpoint replaces
the in-process sweep. No SMTP dependency for retention.

Phase one (V2-6A, accepted at `af812ad`) binds the durable
project locally first: versioned scene documents over the existing
SQLite database behind the `ProjectStore` seam, with revision-safe
save/load proven — see the V2-6A entry under V2-5 above and
`docs/history/V2-6-PERSISTENCE-ARCHITECTURE.md`. Phase two (V2-6B, accepted
at `0ec8aa4`) adds bounded history and restore. Phase three (V2-6C,
accepted at `97a12de`) supplies PostgreSQL behind the same seam.
The remaining cloud lifecycle work concerns other metadata/artifacts, migration
and deployment operations; preserve the existing TEXT document fidelity rather
than assuming the earlier JSONB proposal is the implemented project store.

Done when: no hosted project depends on local disk, and an expired
export regenerates from intact project state.

### [ ] V2-7 hosted web shell

*Depends on: V2-4, V2-6. Do not port old pages 1:1.*

Next.js App Router + TypeScript is the recommended consolidation (UI,
API, auth callbacks, MCP endpoint, Blob signing, cron, agent endpoints)
— explicitly not because Vercel requires it. If keeping Vite/Express
reduces migration risk, keep it; the editor/core migration outranks the
framework migration. Four surfaces only: landing, projects, project
workspace (filmstrip + canvas + agent/inspector rail + notes), settings.

Done when: the V2 project workflow (prompt to editable deck to export)
runs end to end on Vercel.

### [ ] V2-8 agent runtime + provider-independent search

*Depends on: V2-5 (commands), V2-6 (project state). The product payoff;
needs direction on scope before building.*

<a id="v2-8a-scope-proposal"></a>

- [x] **V2-8A tool/context foundation — independently accepted on 2026-10-18 at `d4f446c`.**
  The human selected **Tool/context foundation first** on2026-10-18 after the
  continuation request. Accepted
  baseline `484875ff5c826a34028889ed2fc6118bfdc407ad`
  (C3 decision); planning checkout
  `7f3b276eba6ea709b8002002e742fb3f3c1d13bd`, branch `v2`.

  **Approved direction: validated tool/context foundation first.** Deliver a
  complete headless boundary that a later runtime and Assistant panel can reuse,
  with real behavior rather than empty provider interfaces. Typed, AJV-validated
  tool requests/results/errors; bounded project/slide/selection reads; narrow
  semantic text/chart/table data edits mapped to canonical revisioned command
  batches through an injected authoritative document executor. The model-facing
  projection excludes resolved geometry, theme tokens, credentials and unrelated
  deck content. Trusted application code retains actual IDs/ownership/revisions;
  caller authority is not a model-supplied field. Selection and explicit target
  handling, stale/unknown/locked/cross-owner refusals and exact preservation are
  exercised with the actual engine, including atomic failure and undo/redo.
  Instruction composition includes core policy plus only applicable skill/context,
  with deterministic budgets and explicit truncation/refusal behavior. A bounded
  scripted caller proves the seam without pretending to be live model quality.
  No dispatcher bypasses the existing engine or establishes a second document.

  **Unselected alternatives:** existing-project
  Assistant editing first (a visible vertical slice including the required safe
  tool/runtime primitives), or topic-to-deck generation first (provider/search/
  research/compiler orchestration before existing-project assistance). These are
  alternatives were presented before the human selected foundation first; they
  are not part of the current implementation authorization. A UI-first choice needs the concrete Assistant
  interaction contract agreed before changing that surface.

  **Look-ahead:** subsequent bounded slices supply durable run ownership,
  cancellation/restart/idempotency and budgets; tested provider capability adapters;
  visible Assistant integration; Forge web/paper/project search and source-aware
  generation. The two materially different adapters and common search required by
  parent V2-8 remain full-milestone gates. V2-9/10 consume the same tool/context/
  source boundaries; V2-11 can adapt tools without a second agent; V2-12 supplies
  provider UX. Existing Express/Vite, AJV/Node24 and ProjectStore seams remain;
  no framework adoption, schema/store migration or infrastructure purchase is
  selected by this proposal. Preserve current Auto reference/local-support policy.

  **Foundation-first invariants/non-goals:** no model-authored coordinates,
  colours/fonts or raw scene/command escape hatch; same engine revision/ownership/
  tombstone/chrome rules; durable and engine revisions remain distinct. No new
  Assistant UI, live provider adoption, durable run store, search deployment,
  unattended mutation, agent delegation, new generation/composition, imports,
  persistent undo, Fit/capture/locale fix, legacy removal, paid infrastructure,
  production migration or deployment. No claim of complete V2-8 or live quality.

  **Concrete implementation/evidence:** strict Node-native TypeScript in tools,
  agent and skill packages, AJV schemas/generated types for external requests,
  and dependency/typecheck boundary coverage. Reads page project/slide metadata
  and selection; content projections allowlist text/chart/table fields and refuse
  oversized results explicitly. Mutations change existing text runs (retaining all
  run/paragraph styling), chart data or table cell wording only, retaining existing
  row/column counts and resolved layout. Results have discriminated exact nested
  schemas, not generic data objects. Trusted caller binds the
  live engine, owner/actor, readable slides, editable targets, selection and limits;
  those grants never come from model arguments. Atomic edit batches reject duplicate
  writes to the same text run or data target, invalid indices, hidden/locked/ancestor-locked targets and stale
  revisions before execution; engine refusal remains final authority. No project
  persistence or run store is added, so no durable save or cross-process execution
  claim is made. The same live engine supports interactive undo/redo. Input/output
  and instruction budgets fail closed; caller data is cloned at entry and raw
  exceptions/credentials are never echoed. Use a scripted headless evidence driver
  for representative edits/exports and exact before/after preservation.
  Focused tests are test/v2-tools-8a.test.js and test/v2-context-8a.test.js;
  the complete206-file prior JavaScript inventory plus these2 bulk files and the
  existing TypeScript generated-usage runtime test is required (209files), including
  all26 serial owners and4 PostgreSQL contract/process/fault files. Build/typecheck/
  canonical50cells and inspected representative SVG/native exports remain required.
  Existing serial Chrome evidence supplies unchanged-UI regression verification.
  Record exact source, backend, counts, earlier failures and unexecuted cases. Behavioral tool/schema/budget/context/policy tests plus real-engine
  preservation/undo/redo/atomic-refusal tests; assert credentials/tokens/geometry
  never appear in model input and irrelevant slides are omitted. Exercise the
  headless entry point on representative text/chart/table scenes, including
  conflicting revisions, malformed input and locked/detached/customized scenes.
  Keep complete regression inventory and shared-resource isolation appropriate
  to the approved scope, strict typecheck, build and50-cell benchmark; compare
  representative SVG/native exports for exact content and untouched geometry.
  Common correctness/security/data/ownership/undo/native/backward-compatibility/
  evidence gates apply; provider quality, new browser UX and deployment gates do
  not become executed claims in the headless scope. Full milestone browser/durable/
  two-provider/search validation remains mandatory in its later approved slices.
  PostgreSQL absence means unexecuted applicable checks, never a pass. BYOK locale,
  old B2 restore timeout, Fit and capture timing retain their separate entries.

  **Review/stop:** one separate high-effort review supplies exact-source ACCEPT/
  HOLD; no self-acceptance. Focused commits and evidence to `origin/v2`; preserve
  unrelated work and quiet-window constraints. Stop after the approved slice's
  review/handoff; later slices need their own direction/authorization. This
  approval authorizes only this foundation slice. C3 was the task-entry baseline;
  the separate V2-8A ACCEPT now advances it to `d4f446c`.
  Do not start the next runtime/UI slice.

  Completed at `d4f446c`, reviewed in `2c82f86`. The 209-file matrix 2393/2393 plus 1 distinct
  headless case; focused 59/59; build/type/50cells pass. Independent 148/148 plus
  build/type/50cells and real native/XML checks; 91 final and 19 fresh images inspected.
  The full failed source-retry sequence, corrections and original untraced limits
  remain explicit in [evaluation](history/V2-8A-EVAL.md). The owned PostgreSQL service was
  removed after a durably saved 0-database count;5544closed. Independent rerun omitted
  2 ignored original PPTX binaries from backup; original hash/scene/render/TAP witnesses
  remain, fresh checked archives are committed separately with new hashes. No
  original archive recovery is claimed. Known Fit/capture/locale/restore/mixed-run
  SVG issues retain their own entries; parent V2-8 and later features remain pending.

  > **Learned.** A content boundary needs exact nested result contracts too;
  > a generic data object defeats typed projection guarantees. Table cell structure
  > owns resolved layout, so wording tools preserve existing dimensions. Canonical
  > ownership flags preserve edits through regeneration while the envelope records
  > agent identity. Exact scene preservation does not establish mixed-run SVG
  > fidelity. Look-ahead: durable/provider/UI work can bind the same trusted scopes,
  > revisioned tools and bounded context without another document or layout path.
  > Reusable gesture/ignored-artifact backup failures are recorded in TRAPS.md.

<a id="v2-8b-scope-proposal"></a>

- [x] **V2-8B durable run core — independently accepted on 2026-10-19.**
  Continuation resumes from accepted implementation
  `d4f446c7b2fcae851c37d1a46288cf91317c38b4`
  (independent decision), planning checkout
  `c8d6fafca67836369c6e8cf4a4b88d1391a1405a`, branch `v2`.
  The human selected the recommended durable-core direction on 2026-10-19.
  This contract is approved for implementation, verification and independent review.

  **Approved direction:** complete the server-owned durable run core before
  adding live providers or the Assistant surface. A headless scripted caller
  exercises real scoped tools and saved projects through start, claim, bounded
  execution, cancellation, process death and recovery. Runs survive client
  disconnects and worker restarts. This is a reusable production primitive, not a
  fake chat interface or a claim of conversational generation.

  **Alternative requiring a different contract:** Assistant editing first,
  delivering a visible existing-project editing flow together with the necessary
  durable execution and tested provider seam. That option needs the panel's
  interaction/draft/approval behavior and provider direction agreed before code.
  Do not switch to renderer polish or another milestone while this choice waits.

  **Entry seams and look-ahead:** the accepted tools bound a live EditorHandle;
  their duplicate identifiers and undo are session-local. The SQLite/PostgreSQL
  ProjectStore already commits project revisions and history atomically, but has
  no durable run leases or tool-step receipts. The engine revision starts at zero
  and is distinct from the saved project revision. Extend these seams explicitly;
  do not wrap an unrelated save after an edit and call that crash-safe execution.
  Later provider, Assistant, search, file and plugin work must reuse this core.
  Preserve the existing Express/Node stack and both store backends. No framework,
  external queue, paid service or deployment platform is selected by this proposal.

  **Bounded implementation if selected:** typed/schema-validated run state,
  immutable trusted owner/project/scope binding, request identity, persisted
  deadlines and step/failure budgets, lease ownership with fencing, checkpoints,
  terminal outcomes and cancellation. Recheck project ownership/existence and
  editing scope at every durable effect. A stale worker cannot commit after
  cancellation or lease loss. Resolve cancellation versus commit by transaction
  order; a completed commit stays committed and cancellation prevents subsequent
  effects. Process restart must neither reset budgets nor replay committed edits.

  Persist bounded owner-scoped validated semantic step/checkpoint data and concise
  results needed for recovery, never credentials, raw scene copies, arbitrary
  model prompts or unrelated document content. Records follow project ownership
  and deletion; no new sharing policy or independent retained deck is introduced.
  Additive run/receipt tables are developed and tested only in isolated databases;
  applying schema changes to production is outside authorization. Project payload,
  durable history and the applied-step receipt must commit together on both
  backends, using the canonical command validation path. Keep run, engine and
  project revisions distinct. Session undo remains session-only; existing durable
  history remains the restoration mechanism. No model layout/style escape hatch.
  No exactly-once promise for future external provider/network side effects.

  Supply shared headless control/worker entrypoints that a CLI and later thin HTTP
  surface can use. Browser/SSE lifetime must not own execution. This slice uses
  deterministic scripted caller responses; it does not adopt a live provider or
  pretend provider quality has been evaluated. The existing legacy generation
  lifecycle and normal editor behavior remain supported.

  **Non-goals:** Assistant UI or new public HTTP/auth policy, provider SDK/adapters
  or live gateway calls, search/research, new composition/imports, persistent undo,
  autonomous delegation, legacy replacement, Fit/mixed-run renderer/capture/locale
  corrections, infrastructure purchases, deployment or production migrations.

  **Acceptance and verification:** schema/state-machine tests; real two-process
  lease races and fencing; cancellation before/during/after a commit; duplicate
  identity/replay and stale project revisions; forced process death before and
  after the atomic receipt boundary; durable restart/deadline/budget enforcement;
  malformed/foreign-owner/deleted/protected target refusals. Prove all-or-nothing
  project/history/receipt behavior and preservation of human edits, geometry,
  styles, tombstones and detached scenes on SQLite and isolated PostgreSQL.
  Measure bounded trace sizes and local claim/commit/recovery latency without
  production percentile claims. Export a genuinely persisted edited project,
  inspect OOXML and rasterized native/SVG output, and preserve ignored artifacts
  before any rerun. Distinguish exact scenes from inherited mixed-run SVG fidelity.

  Extend the current complete 209-file inventory with the new contract/process/
  fault cases; retain all 26 browser/build owners in bounded serial isolation.
  Run complete non-browser bulk, backend contracts/faults, production build,
  typecheck and canonical 50 cells. Identify exact source, real backend and every
  pass/fail/skip/cancel/unexecuted count. Wait for a quiet machine before expensive
  checks; unavailable PostgreSQL leaves applicable suites unexecuted. Common
  correctness, data integrity, ownership/security, canonical undo/regeneration,
  native, compatibility and evidence gates apply. Browser/accessibility/responsive
  behavior is unchanged-UI regression evidence; live provider/new UI/deployment
  gates are explicitly out of scope. Preserve the standing BYOK locale failure,
  old restore timeout, Fit/capture/mixed-run SVG and original-PPTX provenance limits.

  **Review correction (2026-10-19):** the independent source audit found that
  schema-valid receipts could contradict earlier project revisions or aggregate
  counters. Strengthen cross-record plan/tool/revision/failure consistency and
  active-cursor validation, with fail-first shared SQLite/PostgreSQL corruption
  cases. This is a bounded correctness correction within the approved contract.

  **Independent remount correction (2026-10-19):** source501f2f8 received HOLD
  after an independent full7A repeat27/28. A controlled real generated-source
  response reproduced32px status-row reflow between Open measurement and trusted
  dispatch, activating Delete. Correct only the remount test readiness (settled
  source reads, fonts/mount motion and stable visible target), preserving all3
  loops and single-save-machine/revision1 assertions. Refreeze and rerun the full
  required matrix. The inherited UI issue is [separate](#catalog-loading-layout-stability),
  not additional runtime scope. Retain both the original untraced failure and
  controlled evidence, without claiming exact original-cause proof.

  **Review/stop:** after the human selected this direction, freeze the implementation
  contract and required check mapping before coding; keep the accepted V2-8A
  baseline until one separate high-effort reviewer issues exact-source ACCEPT/HOLD.
  Commit focused scoped changes to `origin/v2`, preserve unrelated untracked work,
  and stop after review/handoff/owned-service cleanup. No following provider/UI
  slice is authorized by this proposal or its eventual correctness acceptance.


  **Completed and independently accepted.** Exact source
  `1fb39ff75cd473ecaf2884232d5d7465d50a9af2`, compared with accepted V2-8A;
  independent decision/report. Shared headless APIs/CLI,
  immutable scoped semantic plans, database-time leases/fencing, durable attempt
  budgets, cancellation and atomic project/history/receipt checkpoints are built
  on both existing backends. Restart preserves committed cursors and human edits.
  Checkpoint-integrity and pooled-listener defects were corrected; scoped remount
  test readiness resolved the later independent HOLD without weakening assertions.
  The complete 212-file matrix passes 2462/2462 plus 2 distinct persisted native cases,
  with 0 fail/skip/cancel/unexecuted. Focus 69 repeats and locale 9 pass/1 standing fail are
  separate. Build/type/50 cells pass;99 fresh images inspected. Independent current
  execution 65/65 plus build/type/protocol/50cells passes; earlier 204 on unchanged
  runtime source 501f2f8 remains explicitly historical, with 34 overlap. See
  [evaluation](history/V2-8B-EVAL.md) for exact execution/provenance and limitations.

  > **Learned.** Individually valid checkpoint/receipt objects can still encode
  > an impossible history; reconcile every step against immutable plan and revision
  > progression. Reserve attempts before execution so process death cannot refund
  > budgets. Transaction final guards must use the database clock and preserve
  > already committed reservations on rollback. Pooled-client listeners have the
  > checkout's lifetime. Browser status-row removal can move Open to Delete's old
  > point; actual-response traces distinguish this from an engine/save regression.
  > Cross-cutting guidance is in TRAPS.md.
  > **Look-ahead/completion propagation.** Providers and Assistant reuse the
  > durable core and trusted semantic tools; provider calls stay outside database
  > transactions. The parent now starts with provider/UI/search integration, not a
  > replacement run store or queue. No persistent session undo, external exactly-once
  > promise, new framework or production deployment is implied. Remaining Fit,
  > capture, catalog loading geometry, locale and SVG work stays separately scoped.

<a id="v2-8c-provider-boundary"></a>

- [x] **V2-8C provider exchange boundary — independently accepted, 2026-10-20.**
  Accepted baseline `1fb39ff75cd473ecaf2884232d5d7465d50a9af2`; entry checkout
  `405a062a9c1bbc9e2358457913f87907cf6b1bb7`, branch `v2`, push `origin/v2`.
  The continuation request starts the next dependency; the standing direction is
  to use the recommended choice without repeating the scope question. Deliver
  the headless provider boundary before a new Assistant interaction surface.

  **Bounded contract:** a typed provider-neutral exchange interface, explicit
  capability negotiation and real HTTP adapters for OpenAI-compatible Chat
  Completions and Anthropic Messages. Use the existing Node fetch/AJV stack,
  configured models and injected operator credentials; no framework, SDK, Gateway,
  model default, account setting or deployment adoption. Consume the accepted
  bounded instruction/context/tool catalog, normalize text/tool calls/refusals and
  usage, and validate every tool name/argument against that scoped catalog before
  returning a proposal. Actual edits still use canonical tools and revision checks.
  Unknown tools, schema/layout/authority escape fields, duplicate IDs, malformed or
  truncated output and unsupported capabilities refuse without a document effect.
  No implicit capability inference from model names and no silent downgrade.

  Bound requests, responses and time; cancellation covers headers/body; avoid
  automatic retries, redirect credential forwarding, raw error-body disclosure and
  provider-owned search. Keep network work outside project transactions. New
  adapters are internal operator-configured primitives, without new user credential
  storage, public transport or automatic app wiring. A provider result is a proposal,
  never a grant, saved revision or claim of completed editing.

  **Evidence/acceptance:** protocol fixtures must exercise actual HTTP on both
  materially different wire formats, auth/header and system/tool placement, usage,
  terminal reasons, malformed tools, cancellation, oversized bodies, status errors
  and timeout. Provider-produced semantic batches must pass through the real durable
  runtime on SQLite and isolated PostgreSQL, preserve human styling/geometry and
  unrelated scenes, refuse stale/protected/foreign-owner targets and export genuine
  persisted text/chart/table output. Existing tools/context/runtime tests remain.
  Full inventory expands 212 files with three provider files; browser/build owners
  remain serial. Run non-browser bulk, PostgreSQL contracts/process faults, build,
  typecheck and 50 cells; inspect screenshots/native rasters and exact bounds.
  Live commercial endpoints and hosted content quality are explicitly unexecuted
  without suitable credentials; fixture protocol evidence cannot advertise live
  provider qualification or satisfy the parent two-provider/common-search gate.

  **Look-ahead/non-goals:** later Assistant and conversational runtime integration
  reuse normalized exchanges and the existing durable core. This slice supplies a
  complete exchange boundary; it does not persist model transcripts, implement an
  autonomous multi-turn/provider loop, streaming/vision/files/reasoning or structured
  output modes, source search, new generation, UI, provider settings, persistent
  undo, legacy removal, Fit/catalog/SVG/locale fixes, infrastructure, production
  migrations or deployment. Unsupported features are explicit capabilities, not
  placeholder success. Keep Auto quality/local-support policy unchanged.

  **Early review correction:** context-supplied schemas alone were insufficient:
  a permissive replacement admitted noncanonical proposals. Fail-first cases on
  both families now require refusal; shared canonical tool validation and canonical
  catalog comparisons prevent layout/authority fields before any durable edit.

  **Usage correction:** raw input counters have different cache semantics across
  APIs. Normalize cache-inclusive totals exactly once, retain optional breakdowns
  and reject invalid counters. Preserve the cancelled first-source attempt and
  fail-first evidence; refreeze and rerun every final-source gate.

  **Validation recovery:** the final-source coordinator was paused for shared I/O
  pressure, then lost during a host restart. Retain saved successful jobs, rerun
  the unacknowledged selection file and all remaining jobs behind quiet-window
  guards. The lost ephemeral service has no saved pre-removal database count;
  replacement PG execution and later cleanup require their own exact identity.

  **Completion:** exact source `e41d509c20fca21a70b9a0c587ccb83684aee7e6`
  received separate ACCEPT. The 215-file inventory
  passed 2529/2529 plus 4 distinct persisted provider/native cases: 2533/2533
  primary checks, with 137 repeats separate. Independent execution passed 320/320:
  308 inventory leaves, 4 overlapping native cases and 8 additional probes.
  Build/type/50 cells passed in both contexts. All 115 packet images and 45 fresh
  independent images were inspected. The locale probe remains 9 pass/1 standing
  failure; no required case was unexecuted, skipped or cancelled. Local 120-slide
  opening samples were 1541–1543ms; canvas movement stayed below 0.05px. Current
  owned PostgreSQL was removed after a saved/fsynced zero-database observation
  and port 5544 closure. Resource/host-restart and inherited rendering limits
  remain explicit; parent V2-8 is incomplete and no next feature is authorized.

  > **Learned.** Provider-supplied context metadata is not tool authority: compare
  > the canonical catalog and independently validate complete requests. Input-token
  > totals have protocol-specific cache semantics. Fixture HTTP plus persisted
  > native output can prove the exchange/edit boundary while leaving live quality
  > unqualified. The typed boundary reuses the accepted context/runtime seams, so
  > later conversational integration need not replace the command engine or store.

  **Gates/stop:** correctness, ownership/data integrity, canonical edit preservation,
  native/regression/compatibility/documentation gates apply; unchanged browser UI
  supplies interaction/accessibility/responsive regression evidence. Live-provider
  qualification, new UI and deployment gates are outside this bounded contract.
  Preserve standing locale/timeout/Fit/capture/SVG/archive-provenance limits.
  Wait for a quiet machine before expensive validation, preserve all evidence and
  original untracked work, require one separate high-effort exact-source reviewer,
  and stop after this slice's review/handoff/owned cleanup. No next feature follows
  automatically. [Evaluation](history/V2-8C-EVAL.md) indexes implementation and results.

<a id="v2-8d-provider-run-preparation"></a>

- [x] **V2-8D provider-backed run preparation — independently accepted, 2026-10-20.**
  Accepted baseline `e41d509c20fca21a70b9a0c587ccb83684aee7e6`; entry checkout
  `8e966552149f87686d624a05bfc55feab1dcbd76`, branch `v2`, push `origin/v2`.
  The new continuation and standing recommended-choice direction authorize this
  next bounded dependency. Prepare one provider turn against current durable
  project content, then allow an explicit host action to queue its edit proposal
  through the accepted run core. No new UI or live credential setup is required.

  **Contract:** a headless, backend/provider-injected preparation/queue boundary.
  Exact-schema bounded requests carry trusted project revision, scope, request ID,
  request text, one to four context reads, deadline and output/context limits.
  Take an exact-owner snapshot in a short local transaction, validate grants, and
  compose semantic-only context through accepted tools. Network I/O stays outside
  transactions and makes one attempt, with cancellation/deadline bounds. Return
  bounded text/refusal or read-only tool results without effects. For edit output,
  merge calls from the same revision into one canonical atomic content batch;
  reject mixed read/edit output, duplicate/invalid writes and oversized batches
  before any queue or project effect. Preflight through the real command engine.
  Stale, protected, foreign-owner and malformed requests refuse without mutation.

  Queue only the exact opaque proposal returned by this host instance, keeping
  private cloned plan/authority separate from visible metadata. Recheck current
  durable revision, ownership, cancellation and deadline at the commit boundary.
  Repeated queueing of the same proposal uses the existing run request/digest
  identity and returns its durable run without duplicate effects. Conflicting
  proposals sharing a request ID refuse; an explicit new preparation may make
  another network request and incurs no network exactly-once guarantee. Existing
  worker/CLI claim/advance/cancel/status executes queued edits and owns recovery.
  Queuing is never reported as completed editing. No prompt, raw response, key,
  transcript or new journal/table is persisted; existing semantic plans/history
  are the sole durable effects. A prepared proposal is ephemeral across restart;
  a queued run retains accepted cross-process recovery.

  **Acceptance/evidence:** both real local HTTP wire families, SQLite and isolated
  PostgreSQL; exact text/chart/table and human styling/geometry preservation,
  unrelated-scene privacy, queued restart/execution/history restoration, atomic
  refusal, concurrent human saves, conflicting IDs, input/output budgets, invalid
  outcomes, cancellation/deadline during network and at queue commit. Test opaque
  proposal tampering, owner mismatch, deleted projects and already-queued replay.
  Expand the full215-file inventory by three focused files (218 total); retain
  all26 browser/build owners serially, PostgreSQL/process/fault contracts,
  build/typecheck/canonical50 cells and fresh inspected browser/native evidence.
  Count every leaf, repeat, skip, cancellation and unexecuted case. BYOK locale
  remains a separate standing failure. Live provider/Auto quality and interactive
  PowerPoint remain explicitly outside fixture qualification.

  **Look-ahead/non-goals:** Assistant apply/preview and later conversation
  orchestration reuse this boundary; shared search and source-aware generation
  retain the parent milestone contract. The current opaque proposal is deliberately
  confined to one host instance/invocation. Hosted cross-request approval waits need
  an explicitly agreed durable proposal/identity contract, or preparation and queue
  must stay within one worker turn; never serialize this object as a public token.
  That is the exact seam for later hosted interaction, not a new store in this slice.
  No autonomous/multi-turn loop, new public
  HTTP/CLI credential configuration, Assistant UI, transcript persistence, new
  auth/data policy, provider defaults, search, generation, framework/SDK/Gateway,
  streaming/reasoning/files, persistent undo, unrelated render/locale fixes, paid
  infrastructure, production migration or deployment. Keep existing Auto/local
  policy and exact model/layout/ownership boundaries. One complete atomic
  preparation/queue contract is the slice, not a partial conversational runtime.

  **Implementation/validation:** frozen source `8c1e5c4` includes narrow fixes
  for JSON object uniqueness validation and PostgreSQL refusal classification.
  Complete current-source validation passed2643distinct checks plus134separate
  repeats, build/type/50cells and115inspected images. A preliminary source audit
  found no confirmed blocker; separate final execution passed358/358 and
  accepted exact8c1e5c4. Independent repeats352inventory
  leaves and4native cases plus2new probes; do not add358 to2643distinct primary
  checks. Independent build/type/protocol/50cells passed. All115packet and45fresh
  images were inspected;3898snapshot files restored/hash-verified and10new
  independent originals retained. Exact owned PostgreSQL cleanup saved/fsynced
  zero project databases before removal and verified5544closed. No blocker remains.
  Preserve failed development attempts separately from final-source results.

  **Gates/stop:** common integrity, ownership, canonical edit, preservation,
  native/regression/compatibility/documentation gates apply; unchanged UI supplies
  interaction/accessibility/responsive regression evidence. Live quality/new UI/
  deployment gates are outside this scope. Wait for measured quiet headroom before
  expensive validation, preserve all prior originals and unrelated untracked work.
  Require one separate high-effort exact-source ACCEPT/HOLD and stop after review,
  owned cleanup and handoff. [Evaluation](history/V2-8D-EVAL.md) records exact results.

  > **Learned.** Validated sanitized objects may still need ordinary JSON identity
  > before structural uniqueness comparison. Deliberate domain refusals must cross
  > both backend rollback boundaries without becoming generic storage failures.
  > Frozen metadata is separate from private cloned authority; independent mutation/
  > alias probes confirmed that distinction. A host-instance proposal deliberately
  > does not become a cross-request token. Look-ahead retains the explicit hosted
  > lifecycle seam above; queued execution reuses the durable primitive rather than
  > requiring another scene/store. Reusable failure modes are in TRAPS.md. Parent
  > V2-8 remains incomplete; acceptance permits planning only, then this slice stops.

<a id="v2-8e-bounded-tool-conversation"></a>

- [x] **V2-8E bounded tool-conversation preparation — independently accepted, 2026-10-21.**
  Accepted baseline `8c1e5c4e193340dd64ef3e68cd27bfe8ac55e23c`; entry checkout
  `15e357c93bf301fd61867dd10e06a8921286568f`, branch `v2`, push `origin/v2`.
  The new instruction to start the next immediate work, with the standing direction
  to use recommended choices, authorizes this bounded dependency of V2-8. Existing
  single-turn preparation remains supported with its current behavior.

  **Contract:** add a headless conversation operation to the accepted provider
  runner. One worker invocation may execute canonical scoped reads, send correctly
  correlated tool results through either accepted HTTP family and continue until
  text/refusal or one atomic edit proposal. Model content never controls scope,
  owner, layout, budgets or queue authority. No project edit occurs during the
  loop. Edit batches preflight through the same command engine, then return the
  exact opaque proposal for an explicit host enqueue; existing workers execute it.
  Mixed read/edit responses, invalid/mismatched results, duplicate call IDs and
  protected/foreign targets refuse. Every exchange/read group checks the current
  exact owner/project revision; a concurrent human save invalidates the invocation.

  Strict generated requests reuse the accepted request/scope/read contracts and
  add explicit limits: 1–8 exchanges, 1–32 model tool calls and 1–32768 aggregate
  reserved output tokens. Each call reserves its entire requested output allowance
  before network I/O, including when usage is absent; no silent budget reset/refund.
  Context budgets include all tool wrappers and accumulated read history. The
  whole invocation is bounded by the earlier of its absolute deadline and 120 s;
  cancellation covers every await and no failed call is automatically retried.
  A bounded immutable trace reports step/outcome/tool names/counts, timing and
  reservation/usage metadata, never prompt text, read content, raw response or keys.
  Text/refusal/budget/error outcomes create no durable run or project-row mutation.
  Failed reads stop the invocation rather than feeding unvalidated failure content
  back to the model. Ephemeral histories/proposals remain confined to one host
  instance; only explicitly queued canonical plans use accepted durable recovery.

  **Look-ahead:** the operation is the worker primitive for later Assistant and
  shared-search integration. Provider-neutral read rounds translate to ordinary
  Chat Completions tool messages or Messages tool_result blocks. Canonical result
  schemas preserve semantic-only context. No replacement framework/provider stack,
  second scene, new persistence or stateless public proposal token is introduced.
  The previously recorded hosted cross-request lifecycle seam remains unresolved;
  this invocation does not claim restartable model conversation. Later user-turn
  history, search tools and visible approval need their own agreed contracts.

  **Acceptance/evidence:** both real local HTTP protocols and both persistent
  backends must execute multi-read-to-edit and read-to-answer flows; cover scoped
  privacy, exact call/result correlation, budgets at every boundary, repeated IDs,
  invalid/injected outcomes, timeout/cancellation, human-save/deletion/owner races,
  proposal tampering/replay, worker restart, history and human styling/geometry.
  Retain all accepted tests and add three focused files: 221 inventory files
  (187 bulk, 26 serial browser/build owners, 8 PostgreSQL). Build/typecheck and all
  50 benchmark cells, complete Chrome shell and fresh inspected browser/native
  evidence remain required. Preserve all historical evidence and original PPTXs
  before generators; run browser/build owners serially behind measured headroom
  and watchdogs. PostgreSQL absence means unexecuted cases, never passing. Standing
  BYOK locale and inherited Fit/SVG/capture/provenance limits remain separate.

  **Non-goals/stop:** no Assistant/UI, new public HTTP/CLI credential surface,
  persistent conversation/prompt/transcript journal, cross-request approval store,
  search or source generation, layout authoring, streaming/reasoning/files,
  provider defaults, auth/data policy, paid infrastructure, production migration
  or deployment. Fixture plumbing is not live provider/Auto quality qualification.
  Require one independent high-effort exact-source ACCEPT/HOLD; stop after this
  slice's review, owned cleanup and handoff. [Evaluation](history/V2-8E-EVAL.md) records
  evidence and limitations without self-acceptance.

  **2026-10-21 stop:** the human ended the session during validation of frozen
  `c71d65e`. Bulk2359/2359, serial23/26files171/171 and focused93/93 passed;
  55focused cases overlap completed bulk, yielding2568distinct executed leaves.
  No leaf failed, skipped or was cancelled. The coordinator stopped between files.
  Remaining validation is the covers/catalog/toolbar browser files, seven other
  PostgreSQL files (the new38-casePG conversation contract already ran focused),
  planned final build/type/50cells, native supplements, full visual inspection,
  separate locale probe and independent execution/decision. None is waived.
  Paused evidence retains raw
  results,38fresh screenshots and5actual fresh original PPTXs;11shell captures
  have recorded inspection. Historical4067files/78PPTX and5canonical originals
  were restored/hash-verified. The owned service was removed after a saved/fsynced
  zero-database observation;5544closed. Resume only this approved validation with
  fresh owned-service identity, measured headroom and full current-evidence snapshots.
  The old coordinator cannot blindly resume after restoration: merge saved fresh
  captures/originals or rerun affected serial generators before final assembly.
  Independent source audit found no confirmed blocker but ran0tests/issuednoacceptance.

  **2026-10-21 continuation:** the human resumed the same approved slice. Retain
  complete frozen-source results and merge the hash-verified paused captures/actual
  PPTXs using a fresh full-current-evidence snapshot and a newly recorded owned
  service. The runbook gives the bounded recovery command;
  no product source change, acceptance or parent milestone advance is implied.

  **Complete validation:** exactc71d65e passed the221-file2733/2733matrix plus
  4distinct persisted/native conversation scenarios (2737primary distinct).
  Focused93 and resumption17 are separate repeats. Build/type/actual50cells and
  inspection of115hashed images passed; the separate locale probe remains9pass/1fail.
  All9evidence gates passed with0required implementer cases unexecuted. The separate
  reviewer accepted exact c71d65e, executing504/504
  successful checks and separately9pass/1standing locale failure. Its498packet
  repeats and6additional probes are not added to2737distinct primary cases.
  Build/type/50cells,115packet images and54fresh images were independently checked.
  All4443evidence files/96PPTXs plus5canonical originals were restored/hash-verified;
  10fresh original archives were preserved. The owned service was removed after a
  saved/fsynced actual0-project-database count; exact absence/5544closure verified.
  [Evaluation](history/V2-8E-EVAL.md) retains resource, provenance and residual limits,
  including the inherited [native shape-ID collision](#native-pptx-shape-id-uniqueness).
  Parent V2-8 remains incomplete; no further feature is authorized by this decision.

  > **Learned.** Conversation budgets must include serialized protocol wrappers and
  > accumulated read results; reserving requested output and recording known usage
  > are separate obligations. Immutable trace metadata must be attached before the
  > exact opaque proposal is frozen/registered. This bounded host-instance loop
  > supplies the next orchestration primitive without inventing another document
  > or durable transcript; explicit queued plans retain existing recovery. The
  > hosted user-turn/approval lifetime seam remains in the parent scope below.

<a id="v2-8f-shared-search-boundary"></a>

- [x] **V2-8F shared Forge Search boundary — independently accepted.**
  The 2026-10-21 instruction to continue with the next immediate item, together
  with standing authorization to use recommended choices, selects the already
  specified shared-search dependency before Assistant integration. Task-entry accepted
  baseline `c71d65e189387684aac89ca9994acf8a9ff865c1`; entry checkout
  `661eedc70f3c3f8a4290449303438d391fe97755`, branch `v2`, push `origin/v2`.

  **Bounded contract:** introduce a typed provider-neutral web-search boundary and
  a SearXNG HTTP adapter. Trusted host binding supplies the project identity and
  operator configuration; the query cannot select endpoints, credentials, owner
  grants or layout. Strict schema-backed requests constrain query, result count,
  host diversity, language and time range. Normalize ranked web results into the
  existing SourceRef contract, with project-scoped content-derived IDs: unchanged
  citation content keeps its identity across retrievals; changed content mints an
  ID. Return bounded plain-text title/excerpt and HTTP(S) citation URLs, removing
  credentials and executable markup. Duplicate URLs and per-host selection are
  deterministic. Surface discarded malformed rows and partial upstream results.

  The HTTP operation bounds headers/body time, bytes and normalized output, honors
  cancellation before dispatch and throughout body reading, rejects redirects and
  never retries automatically. Failures contain stable sanitized codes, never raw
  response bodies or operator endpoint details. Model providers do not own search;
  local fixture requests exercise the real SearXNG protocol. Existing legacy
  search/research behavior remains supported without automatic rewiring.

  **Look-ahead:** later web_search tool integration consumes this boundary through
  canonical scoped authority; paper_search/project_search retain separate adapters
  and source kinds. Shared SourceRef identity supports later source persistence,
  citations and file intelligence without a second document. Hosted user-turn /
  approval lifetime remains the separate seam in the parent scope. No vendor
  search, framework replacement or provider-specific result shape enters context.

  **Non-goals:** no Assistant/UI, public route, model-tool catalog expansion,
  automatic live research, page fetching, source/transcript persistence, owner or
  data-policy change, credentials setup, new infrastructure/deployment, academic /
  project search adapters, or accepted layout/native-renderer corrections. Live
  SearXNG availability and hosted Auto quality remain distinct from protocol tests.

  **Acceptance/evidence:** strict input/result and identity tests; real local HTTP
  success/error/redirect/malformed/partial/oversize/stalled-body/cancellation and
  non-cooperating transport cases; immutable configuration and no raw leakage.
  Retain the complete accepted 221-file inventory plus two focused search files:
  189 bulk, 26 bounded serial browser/build owners and 8 PostgreSQL files. Execute
  build/typecheck/all 50 benchmark cells and inspect current browser/native
  regression evidence. Preserve all-current evidence/originals before generators,
  wait for measured sustained headroom, and isolate an explicitly owned PostgreSQL
  service. Missing PostgreSQL is unexecuted. Keep locale and inherited visual /
  native identity / provenance limitations separate. Exact commands/totals/source,
  failed attempts, corrections and performance belong in [the evaluation](history/V2-8F-EVAL.md).
  **Complete validation:** frozen0cab854 passed223files/2782leaves plus4distinct
  persisted/native scenarios (2786primary distinct);48focused repeats stay separate.
  All166PostgreSQL cases, build/type/all50cells and115hash-reconciled images passed;
  separate locale9pass/1standingfail remains. All4653evidence files/106PPTXs plus
  5canonical originals were restored/hash-verified;13fresh actual originals retained.
  Exact source `0cab854` was independently accepted
  on 2026-10-21. The reviewer executed 595/595 primary leaves: 588 inventory repeats,
  4 native repeats and 3 additional probes; 592 overlap the packet and are not added
  to 2,786. Locale independently remains 9 pass / 1 standing failure. An initial
  unacknowledged 477-leaf report after outer exit 143 is retained and excluded;
  all 477 were rerun with recorded exit 0. The reviewer inspected 115 packet / 54
  fresh images and 16 native ZIPs, restored all 4,918 evidence files / 119 PPTXs plus
  5 canonical originals, and preserved 10 fresh actual originals. Build, typecheck
  and actual 50 cells (409 ms) passed independently. Exact owned-service cleanup
  saved/fsynced a fresh actual zero-project-DB observation before removal;
  exact-ID absence and port 5544 closure are
  verified. No parent completion,
  next feature or deployment is authorized.

  **Initial source audit:** the separate reviewer ran0tests/edited0files and found
  timer starvation on infinite empty chunks and forbidden package imports in9d2a659.
  Root retained fail-first reproductions and corrected both without changing the
  accepted dependency matrix. Adjacent-block word concatenation was also reproduced
  and corrected. Refrozen3e38f24 passed80/80expanded checks plus typecheck before
  full regression; none of these preliminary findings supplies acceptance.

  Review, exact cleanup and handoff complete this slice; the parent and dependent
  features remain unchecked.

  > **Learned.** Citation identity must describe bounded citation content, not query,
  > rank, backend or retrieval time; it does not prove full-page integrity. A byte
  > cap alone does not bound immediately resolved empty reads: monotonic deadlines,
  > event-loop yielding, fixed storage and cancellation before reader unlock each
  > cover a separate failure. Keep Node/schema/HTML work behind host adapters so
  > the pure package contract respects the unchanged dependency graph. Shared
  > search now supplies a primitive for later canonical tools without introducing
  > another document or making provider/Assistant integration implicit.

<a id="v2-8-audit-followups"></a>

**2026-10-22 architecture gap audit — documentation-only assessment completed.**
Entry checkout `ee52b50bac2ce5704eda39a89ae959259497f331`; accepted source at audit entry was
`0cab854bce04b862060829812a9ab6ff0b765fd9`. The
[audit](history/V2-8-ARCHITECTURE-GAP-AUDIT.md) inspected current source, schemas, test
contracts and retained evaluation/review records. It executed zero tests/evaluations,
made no live API/inference/search calls, started no services or subagents, rendered
nothing and changed no product code, dependencies, runtime state or accepted state.
Keep the existing native runtime; no LangGraph/LangChain/LlamaIndex/SDK/framework
migration is selected. Framework version compatibility remains unqualified.

The following entries clarify the parent scope and newly identified missing
contracts. Their later explicit authorizations and completions are recorded below;
unchecked entries are **not authorized implementation milestones**. P0 is
required for the claimed first Assistant capability, P1 before public/hosted release,
and P2 conditional improvement. An editing-only interface must not claim the full
research-and-creation parent is complete. The request to start the immediate next
thing was prepared as the concrete transport correction contract below. The later
2026-10-22 clarification permits writing code but forbids API-backed models and
local inference. Only that separate transport correction is authorized; this audit
  remains inspection-only. Later explicit requests authorized the separately
  accepted native-ID correction and the durable turn/approval contract below.
  Its human approval, overnight deferral, explicit resume and independent
  acceptance are recorded there; prior-slice acceptance did not supply that choice.

| Priority | Canonical work entry | Intent / rationale |
|---|---|---|
| P0 — complete | [Model transport resource bounds](#model-provider-stream-resource-bounds) | V2-8G independently accepted at f3e784a; qualified the read-loop/cleanup correction while preserving wire/error/usage/tool contracts. |
| P0 — complete headless boundary | [Turn and approval ownership](#assistant-turn-approval-contract) | V2-8H independently accepted at22e7c97; durable bounded visible turns and atomic approval reuse the existing run queue. Hosted routes/UI remain in their own entry. |
| P0 for research claims | [Canonical search and source integrity](#assistant-search-source-integrity) | J1 canonical research and J2 private source registry are accepted. J3 read-only reference/locator checks are independently accepted before durable citation mapping and research-backed creation; no claim-verification or public activation is implied. |
| P0 for full parent creation | [Semantic creation](#assistant-semantic-creation) | Bridge model-authored intent into existing compilation/preserving application; existing content tools cannot create decks. |
| P0 | [Assistant surface and orchestration](#assistant-surface-integration) | Existing-deck dependency order is approved: I1 transport and I2 headless worker independently accepted; authenticated submission is independently accepted at2ba82cb; host policy and exact wake are accepted; the existing-deck Assistant is independently accepted in I8; remaining capability/context/live qualification retains separate contracts. |
| P0 basic / P1 distributed | [Trace and spend admission](#assistant-trace-budget) | Make context/tool/instruction provenance observable, preserve unknown usage, and prevent parallel requests/retries bypassing account allowances. |
| P0 pilot / P1 release | [Assistant qualification](#assistant-live-qualification) | Separate deterministic correctness from real-model usefulness, injection resistance, grounded claims and human slide quality. |
| P2 vision; P0 honest quality gates | [Visual feedback](#assistant-visual-feedback) | Reuse deterministic checks and native renderers; qualify optional vision behind read-only revision-bound artifacts and bounded semantic proposals. |
| P2 conditional | [Retrieval scale and optional orchestration](#assistant-retrieval-scale) | Add derived caching/lexical/hybrid/vector/parallel work only when a real corpus or measured workload justifies it. |

<a id="assistant-turn-approval-contract"></a>

- [x] **V2-8H durable user-turn and approval ownership — independently accepted.**
  The 2026-10-22 continuation starts **V2-8H contract preparation**, from accepted
  `45c2c4c` and planning HEAD `2e0e40d`. The concrete recommended policy, atomic
  queue/cancel seams, recovery behavior and required evidence are prepared in
  [the bounded contract](history/V2-8H-EVAL.md).
  Plan `9ead920` passed a separate read-only
  readiness review at `8599638`; this grants
  no implementation acceptance or human data-policy approval by itself.
  **Human approval received on 2026-10-22:** the prepared V2-8H contract and
  recommended project-linked owner-only visible chat until explicit clear/project
  deletion, bounded storage/proposals, no raw provider/tool transcript or hidden
  reasoning, and existing deck/history preserved when chat is cleared.
  **Explicit stop:** implementation is deferred until the human resumes; do not
  start it tonight, schedule it, or re-ask this already approved retention choice.
  **Resumed on 2026-10-23** by explicit continuation. The nine validation gates
  and 229-file inventory are frozen in `v2-8h-evidence/validation-plan.json`;
  implement within this approved headless contract,
  preserving offline-only validation and the later independent acceptance gate.
  The headless implementation is frozen and independently accepted at `22e7c97`,
  with bounded schemas, project-child
  storage, the host-only proposal/receipt bridge, atomic decision/queue/cancel
  composition and CLI parity. Draft independent source review identified UTF-8
  load/admission symmetry, pre-dispatch recovery sequencing and final publication
  fences; corrections and later binding/fixture changes are recorded below.
  Final exact-source validation passes2898/2898 across all229 primary files
  (bulk2481,serial208,allninePostgreSQL209), plus4distinct persisted/native
  scenarios and90separate focused repeats. All nine gates, build/type/50cells and
  root inspection of115images are complete;13original native archives pass the
  per-part nonvisual-ID audit. Standing locale remains9pass/1fail separately.
  The reviewer also completed165/165 repeated primary checks,typecheck,all115image
  inspection and native/archive/hash verification before a usage-limit interruption.
  Owned-service cleanup is complete: saved/fsynced actual0DB count before stop,
  initial immediate identity check retained as failed, later read-only absence and
  5544refusal verified. On2026-10-24 the same reviewer recovered the acknowledged
  checks, reverified source/cleanup and issued ACCEPT
  for this exact source. Parent V2-8 remains incomplete. No dependent feature,
  API/local inference, deployment or migration is authorized; stop afterH.
  Independent source review held `464c6d7` for cancellation rollback permitting
  pre-dispatch recovery after abort. Narrow correction `b095bba` persists the
  matching turn's cancellation, with fail-first reproduction and 40 corrected
  unit/SQLite/process passes. Complete exact-source gates and acceptance remain
  pending on the replacement source; no dependent work is authorized.
  The first `b095bba` matrix attempt passed76 focused and2473/2474 bulk; its one
  boundary-test failure exposed new schema I/O outside the named adapter and a
  stale test policy for the accepted PPTX ID helper. Correction `cc3ed18` reuses
  the adapter and grants JSZip only to that exact helper; affected38 cases and
  independent10 boundary/unit cases pass. Complete replacement-source gates and
  final acceptance remain pending; partial prior results remain historical.
  Independent review then found a mutable binding reference could switch project
  identity after authorization: clear could delete another same-owner conversation.
  Correction `ac87496` snapshots all seven public bindings before any await. All
  seven new SQLite regressions fail on old product source; corrected development
  unit/SQLite/process47/47 and typecheck pass. The prior cc3 matrix's76 focused,
  2474 bulk and73 browser cases remain historical in the
  partial assessment.
  All nine gates must execute afresh on the correction before acceptance.
  The ac87496 full attempt passed90 focused, then bulk2480/2481. An isolated
  unchanged runtime file passed26/27 with a different150ms admission failure;
  controlled-clock development passed60/61, exposing another process-startup lease
  assumption. These remain failed evidence, not productpasses. Source `22e7c97`
  stabilizes five deadline/rollback fixtures with controlled DB time and starts
  process workers before unchanged short leases;69 affected both-store/process
  cases pass. All assertions, realprocesskills/expiry and actual storage remain.
  Complete229-file validation restarts with bulkconcurrency1. See the
  retained timing assessment.
  The browser remains the primary editor; native PowerPoint qualification concerns
  exported files and is not a requirement to edit a project in the browser.
  Existing low-level `converse` histories and WeakMap proposals remain deliberately
  host-instance ephemeral. The new headless turn service composes durable turn,
  proposal/decision and bounded provider-attempt records over the existing backend,
  without another scene, edit cursor or queue. Private binding snapshots retain
  owner/project identity through asynchronous work; opaque IDs also bind expected
  revisions, immutable plan digest, cancellation generation, expiry, retention-policy
  version and existing run ID. Decision replay and approval+enqueue use the internal
  atomic queue seam; the public exact-object enqueue contract remains unchanged.
  Stored visible chat does not automatically become provider context. Pre-dispatch
  recovery and ambiguous dispatched attempts have distinct fences and never imply
  automatic rebilling. The approved bounded retention/clear/export/access policy
  stores no raw wire messages, read results or hidden reasoning. The human approved
  that policy explicitly; the architecture audit supplied no approval. See the
  [minimum-state analysis](history/V2-8-ARCHITECTURE-GAP-AUDIT.md#critical-seams-and-minimum-durable-state).

  **Look-ahead.** Authenticated routes and the Assistant must reuse this accepted
  turn/run authority, saved generation/revisions, expiry and explicit decisions.
  They must settle editor drafts before saved-revision capture; stored visible chat
  is not automatic cross-turn provider context. Search/source integrity, semantic
  creation and account spend retain their separate contracts. No future subsystem
  needs another scene, queue or serialized approval capability.

  > **Learned.** Durable visible text, volatile provider continuation and run
  > authority have separate lifetimes. Cancellation must survive result rollback;
  > trusted mutable bindings must be copied before any await; private-body and
  > metadata caps need dispatch reservations and bounded old-generation settlement.
  > Exact clock-boundary fixtures should advance actual injected database time,
  > while process tests retain real kills, short leases and expiry after bootstrap.
  > A successful stop may precede observable auto-removal; preserve the original
  > count and failed immediate observation, then verify state read-only. Reusable
  > failure modes are in TRAPS.md; no new feature follows from a green matrix.

<a id="assistant-search-source-integrity"></a>

- [ ] **Canonical search tools and project-scoped source integrity.**
  The accepted J1 headless seam below supplies canonical web_search, correlated
  provider continuation, trusted query disclosure and ephemeral SourceRefs. Base
  sessions, queued plans/receipts and initial reads preserve their earlier tool
  subsets. Extend durable turn/research orchestration only through a separately
  agreed authority contract, retaining H generation/revision/approval bindings.
  Any public source integration must also specify transaction-wait/cancellation
  semantics; bounded payloads/cardinality alone do not bound parent-lock waits.
  Accepted J2 below supplies immutable owner-private web-snippet registration,
  resolution and bounded lifecycle, retaining F/J1 IDs without replacing legacy
  paths. Accepted J3 below checks explicit saved target/source references and
  snippet-relative locators without persisting attachment. Accepted J4 below
  supplies revisioned scene-owned metadata and clear/edit/history semantics.
  Accepted J5 supplies private source-aware copy and J6-1/J6-2 qualified CLI/browser
  source-notes export. Accepted J6-3 supplies read-only saved Sources inspection.
  Visible slide/printed presentation and verified claim-support policy retain
  separate contracts before dependent implementation.
  Add separate paper/project adapters under their own contracts. Verify source-to-block/slide/export
  mappings; distinguish claim support from matching IDs/numbers and retain
  unsupported/uncertain outcomes. Prompt-injection fixtures and eventual labeled
  live/human qualification remain required. No page-fetch/SSRF permission, vector
  store or unbounded search loop is implied.

  <a id="assistant-web-research-preparation"></a>

  - [x] **V2-8J-1 bounded canonical web research preparation — independently accepted.**
    Human approved scoped implementation/query disclosure on2026-10-27, pinned
    a9edeba before code. Frozen sourcef161901 is separately
    accepted, from accepted I8b9c2d20 and entry
    HEAD2e6bf40. [Contract](history/V2-8J-1-PLAN.md) and [evaluation](history/V2-8J-1-EVAL.md)
    record the distinct granted inspect-only entry, canonical schemas/history,
    bounded injected search/model continuation and accumulated ephemeral sources.
    Base/durable/H/host/Assistant authority stays closed to search; no persistent
    source/query/transcript, public transport, activation or model run is added.
    Backend query logs remain governed by the configured backend policy.
    Selected153/153, finaltypecheck0 and independent2/2 pass. All root attempts
    185=181pass/3fail/0skip/1cancel overlap; the first integration timeout cause
    remains unresolved, while corrected complete integration4/4 passes. Earlier
    fixture/compiler errors and type-only source applicability remain retained.
    Independent fail-first review reproduced cross-factory reuse atcff2e73;
    corrected private shared consumption and full canonical request binding are
    independently verified. No blocking finding or owned persistent service remains.

    **Look-ahead.** Durable registry/locator/retention and research-backed semantic
    creation can reuse these immutable IDs, grant/catalog and normalized result
    seams. They retain separate direction/policy and authority contracts; no
    second document/queue or automatic public research activation follows.

    > **Learned.** A runner-local consumed flag cannot enforce a shared capability:
    > ownership of single-use state must follow the trusted object across factories.
    > Request IDs alone do not bind disclosed text or readable slide scope. Capture
    > the full canonical request before awaits, refuse mismatches before consumption
    > and keep resource counters/output bounds over the entire invocation and DTO.
    > Stable snippet IDs prove identity, not factual support; metadata must survive
    > terminal text without being promoted into a verified source registry.

  <a id="assistant-project-source-registry"></a>

  - [x] **V2-8J-2 immutable project web-source registry — independently accepted.**
    Human approved scoped retention and implementation on2026-10-28, pinned6416e1b
    before runtime, after the separate technical
    readiness review. Frozen source6d51cd4 is
    independently accepted from J1f161901 and entry
    HEADf84c015. [Contract](history/V2-8J-2-PLAN.md) and [evaluation](history/V2-8J-2-EVAL.md)
    record explicit selected-source registration, immutable owner-bound identity/
    resolution, bounded snapshot paging and atomic storage/clear/delete on actual
    SQLite/PostgreSQL. Selected normalized snippets stay private until source clear
    or canonical project deletion; chat clear and Version history preserve them.
    Source clear is not history-restorable. Deck/history/H authority is unchanged;
    no queries, transcripts, full pages or automatic research registration are added.

    Selected57/57, typecheck0 and independent actual-PG challenges2/2 pass, all
    final0fail/skip/cancel. All root attempts107=95pass/12fail retain overlap and
    the five corrected fixture errors/seven reproduced PostgreSQL refusal failures.
    The source-only error bridge preserves original refusals through rollback
    without changing H. Strict DTO/capacity assertions are preserved; explicit
    null page limits refuse. Final source capture and reviewed list-only
    applicability resolve the early source-path omission without rewriting old runs.
    Owned PostgreSQL was removed once after saving/fsyncing the actual0-user-DB
    catalog; independent absence and private-credential cleanup checks pass.
    No blocking finding, required unexecuted gate or owned persistent service remains.

    **Look-ahead.** Stable F/J1 source IDs and independent catalog generations
    support later citation mapping without a second document. Source attachments,
    verified locators/claim support, paper/file adapters, public integration and
    source-aware copy rebinding remain separately gated. Public integration must
    resolve inherited transaction-wait/cancellation semantics. No live model/search
    call, production migration, activation or dependent implementation follows.

    > **Learned.** Identity-equivalent repeats must preserve first retrieval
    > provenance without spending capacity. Byte caps must precede strict decoding;
    > metadata integrity does not certify unrequested bodies. Deliberate domain
    > refusals must cross rollback before their meaning is restored. Bounded
    > cardinality is not a transaction wall-clock bound.

  <a id="assistant-citation-reference-checks"></a>

  - [x] **V2-8J-3 headless citation-reference and snippet locator checks — independently accepted.**
    Human approved the read-only foundation first on2026-10-28, pinned8a01b6c before
    runtime, after separate readiness of exact
    plan31ac753. Frozen source `edda5ec` is independently
    accepted from J2 `6d51cd4` and planning entry
    HEAD `14aabf6`. [Contract](history/V2-8J-3-PLAN.md) and [evaluation](history/V2-8J-3-EVAL.md)
    record exact saved slide/element, retained source and optional snippet-relative
    UTF-8 quote checks in one owner/document/catalog snapshot. Target/source/locator
    observations stay independent; claim support is always not-assessed. Existing
    J2 read validators and canonical parent locking are reused without nested
    transactions or wider source/H interfaces. No new retained content, attachment,
    schema/command/history/copy/export/public/provider-context authority is added.

    Required50/50 (new pure7/SQLite5/PostgreSQL5, affected J2 registry27, boundary6),
    supplemental governance2/2 and typecheck0 pass. Root52selected product executions
    ran once, all0fail/skip/cancel; no product/assertion correction was required.
    State enum, aged admission and pre-child launcher errors remain separately
    documented; no unexecuted test was labeled green. Independent new actual-PG
    challenges2/2 pass on a docs-only descendant with identical runtime bytes:
    competing SAVE snapshot coherence and the combined10000/10001 traversal bound.
    Root cleanup saved/fsynced the actual0-user-DB catalog before one exact-ID
    removal; independent absence/private-credential verification passed.
    No blocking issue, required unexecuted gate or owned persistent service remains.

    **Look-ahead.** These are staleable snapshot observations, not saved
    source-to-block mapping or attachment authority. Later writes must re-enter
    canonical revision/catalog/approval authority. No quote/snippet enters history;
    persistent citation attachment, clear/copy remapping, native presentation and
    verified claim support remain separate contracts in this parent.

    > **Learned.** Valid UTF-8 JSON may still contain escaped lone surrogates;
    > encoding them can silently repair the evidence. Scalar validity must precede
    > locator slicing. Unique scene shape is not unique live element identity,
    > and per-slide traversal caps do not enforce a whole-request bound. A source
    > match and an existing target still do not establish an attached citation.

  <a id="assistant-citation-lifecycle"></a>

  - [x] **V2-8J-4 revisioned citation metadata and lifecycle — independently accepted.**
    Human approved bounded metadata/history and cited-copy/export containment
    on2026-10-28, pinned b0cb7aa before runtime after separate plan readiness.
    Frozen source `665cd04` is independently
    accepted on2026-10-29 from J3 `edda5ec`, after
    pushed packet ef1d11ac audit. Root committed the stable decision unchanged
    at452bc61e. [Contract](history/V2-8J-4-PLAN.md) and [evaluation](history/V2-8J-4-EVAL.md)
    record scene-owned unverified IDs, source generations, optional ranges and
    content hashes; no new snippets/quotes/claims or stored support/approval.
    Exact-owner headless attachment/removal/inspection reuse canonical commands,
    project/catalog snapshots and atomic history. Edits, undo/history, duplication
    and exact-ID regeneration preserve unresolved/stale metadata without restoring
    cleared sources. J4 initially refused cited copy/native export; qualified J5 copy
    and J6-1 notes export are separately recorded below. Generic paths still refuse;
    existing uncited behaviour and tool/H/Assistant authority remain unchanged.

    Selected pure13/SQLite7/PostgreSQL7/boundary14=41/41, typecheck0 and independent
    new actual-PG challenges2/2 pass. All root attempts68=66pass/2fixture-fail/
    0skip/cancel retain overlap and corrected history-trigger verification order;
    rollback assertions are unchanged. A passing LF negative probe disproved a
    review hypothesis; its original harness/assessment mistake remains explicit.
    Final independent packet audit reported0errors. Root saved/fsynced actual0
    catalog before one exact-ID removal; independent absence/private-credential
    verification passed. No blocker, required unexecuted gate or owned service
    remains. Acceptance authorizes later planning only.

    **Look-ahead.** Scene-owned unverified records avoid another document/receipt
    ledger and preserve session undo200 beyond durable payload20 pruning. Future
    source-aware copy must rebind project-scoped sources and the live editor
    together; native citation presentation needs explicit privacy/surface direction.
    Content equality and range validity never establish factual support. Research
    orchestration, provider context and semantic creation retain separate gates.

    > **Learned.** Stored metadata must remain distinct from a fresh qualified
    > operation: otherwise history either revives cleared evidence or rejects
    > legitimate undo after pruning. Duplicate orphan tuples need containing-scene
    > scope rather than automatic retargeting. Fault verification can itself enter
    > idempotent writes; the reusable trigger-lifetime trap is recorded in TRAPS.

  <a id="assistant-citation-project-copy"></a>

  - [x] **V2-8J-5 source-aware project copy and safe live-editor adoption — independently accepted.**
    [Concrete contract](history/V2-8J-5-PLAN.md), from accepted J4 `665cd04`, is independently
    ready for direction at `1b37cdd6`;
    Human approved the bounded retention/editor-handoff contract on2026-10-29
    (“ok continue” after the concrete approval question); implementation is authorized,
    exact implementationf6487737 is independently accepted.
    Five source-inspected contract gaps were resolved: mutable-input capture,
    commit uncertainty, dirty-copy router authority, save dispatch/publication and
    Assistant drafts. Those were planning corrections. Frozen candidatef6487737 has
    selected39/39 (pure6/SQLite6/PostgreSQL6/HTTP+CLI5/router11/Chrome5), typecheck0,
    production build and three inspected settled screenshots. All root114leaves
    =102pass/12fail retain two expected fail-first regressions and corrected fixture
    errors; assertions remain. Four independent source findings on adoption are
    corrected. New independent actual-PG challenges2/2 and source/evidence audit338/0
    complete; actual0catalog was saved before single exact-ID cleanup, with independent
    service/private-file/process absence verification. No J5 blocker remains.
    Human resource direction requires bounded low-priority serial checks with owned
    process monitoring; high global PSI alone is not attributed to this project. Copy only
    referenced snippets into the same exact owner's new project, atomically
    rebinding source IDs and preserving original retrieval provenance. Each copy
    retains snippets independently of the original's clear/delete; stale/missing/
    foreign/corrupt source references refuse the whole operation. No source bodies
    become public, provider context or admin-readable through this capability.
    Copy live unsaved scenes; a newer saved source revision alone must not block
    the existing Save-as-new conflict-recovery action. Use existing controls with
    guarded fresh-engine/router adoption, preserving later edits/drafts and undo
    when adoption is deferred. The inherited awaited-response regression is now
    reproduced by executing the original J4 handler with an isolated delayed
    response (baseline1fail, no DOM/browser claim); retained evidence is in
    [J5 evaluation](history/V2-8J-5-EVAL.md). Final real-browser5/5 exercises the corrected
    current adoption and draft/navigation/restore guards; no retroactive baseline
    DOM claim is made.
    Generic cited create and unqualified native export remain refused. Existing uncited CRUD
    permissions remain; admin CRUD supplies no private-source authority. Explicit
    creates have no automatic retry or exactly-once promise; lost responses leave
    creation unknown, requiring workspace inspection before a deliberate retry.

    **Look-ahead.** Copy retains project-private sources without portable disclosure
    or a second scene/history document. Later citation presentation can use the same
    canonical metadata, but requires its own privacy/surface direction; provider
    context/research/semantic creation receive no authority from copying.

    > **Learned.** A successful server copy is distinct from permission to replace
    > a live editor. Route history must succeed before source release; drafts,
    > viewport and pending restoration need the same final freshness boundary as
    > document revisions. Painted SVG hit targets and settled transitions are
    > necessary for meaningful browser evidence; the reusable trap is in TRAPS.

  <a id="assistant-citation-native-presentation"></a>

  - [ ] **Citation presentation and native export — CLI/browser notes accepted; visible/printed direction needed.**
    Accepted J6-1/J6-2 below provide owner-qualified CLI/browser speaker notes with
    explicit full-title/URL consent, verified portable mappings and guarded saved
    editor/download lifecycle. Raw/file/unqualified saved GET cited exports still
    refuse. Accepted J6-3 supplies saved-reference inspection. The parent remains
    open: agree on-slide attribution and printable pagination before their
    implementation. No excerpts, provider context or verified claim support
    are authorized. Reuse the canonical scenes, qualification and native renderer;
    later surfaces must preserve exact-owner source privacy and human work.

    <a id="assistant-citation-notes-export"></a>

    - [x] **V2-8J-6-1 headless owner-qualified citation notes export — independently accepted.**
      Human approved reviewed ae96d717 on2026-10-29, pinned91e06210 before runtime.
      Corrected source `ecf82d3f` is independently
      accepted; stable decision committed unchanged
      at68f8da17. [Contract](history/V2-8J-6-1-PLAN.md) and
      [evaluation](history/V2-8J-6-1-EVAL.md) record exact-owner saved snapshot qualification,
      explicit consent for full retained title/URL speaker notes, literal control
      encoding, verified portable/native mapping and private0600 exclusive output.
      Missing/stale/foreign/hidden/ambiguous/changed or non-rendered targets refuse.
      No excerpts/appended private IDs, scene/history writes, public/UI export,
      provider context, source fetching or activation. Generic cited paths still refuse.

      Selected33/33, finaltypecheck0, independent final2/2 and305/0audit pass. All
      root39=35pass/4fixture-fail and independent6=2pass/2fixture-fail/2valid-fail
      retain every attempt. Original passing leaf bodies are tied to contemporaneous
      whole-file hashes; explicit unions are not single green whole-file processes.
      Review found empty/chrome-only slide disclosure; the corrected trace requires
      an emitted authored scope. Three cited/control rasters are pixel-identical;
      the actual short notes page was inspected. Long printed fit is not promised.
      Actual0catalog/0other clients was saved/fsynced before one owned-ID removal;
      independent service/private-file/runner absence verification is complete.

      **Look-ahead.** The next browser interaction can reuse the canonical saved
      snapshot facade and native renderer. Consent remains per export, not a saved
      preference or reusable receipt. Browser drafts/session/download lifecycle and
      visible/printed attribution keep their separate contracts below.

      > **Learned.** A slide identity and current content anchor do not guarantee
      > rendered authored content: chrome/decor cannot satisfy citation scope.
      > Byte ceilings preserve bounded complete Notes-editor text but establish no
      > printed fit. Executed-leaf unions require exact source lineage; post-run
      > reconstructions are useful only after matching contemporaneous whole-file hashes.

    <a id="assistant-citation-browser-export"></a>

    - [x] **V2-8J-6-2 browser citation-export interaction — independently accepted6068a2a7.**
      The2026-10-29 continuation starts planning from accepted J6-1 ecf82d3f.
      [Concrete contract](history/V2-8J-6-2-PLAN.md) recommends the existing Export action:
      uncited direct download, cited exact-owner revision/count preview and fresh
      source-notes confirmation. Require clean saved editor state; never auto-save
      or commit drafts. Preserve administrator uncited CRUD export while denying
      private source override; recheck session/route/revision through download and
      bound private response/Blob lifetime. Reuse the accepted headless authority.
      Revised contract063e46d2 is independently
      ready for direction; stable record
      committed unchanged at518d0060 after five bounded contract corrections.
      The human replied “ok continue” to the concrete implementation question
      on2026-10-29; direction authorizes
      only this bounded implementation and focused offline evidence. No activation
      or real provider/model call is authorized. Initial source65430f9b and corrected6068a2a7 are pushed;
      [evaluation](history/V2-8J-6-2-EVAL.md) records selected22/22, retained35attempts
      (25pass/10failed attempts), final production build and viewed desktop/narrow
      evidence. Independent short/zoom probe found clipped actions and a collapsed
      disclosure at effective200% zoom in a short viewport. Narrow dialog scroll
      correction at6068a2a7 passed its affected independent replay1/1 across
      normal320/short/emulated200%/actual unmount phases. Independent selected3/3
      is complete; separate ACCEPT names6068a2a7
      after423/0 packet audit. Stable decision committed unchanged at9a66f6fc.
      No required gate/service blocker remains. Look-ahead preserves J6-1 authority
      and leaves visible/printed citation policy and semantic proposals on their
      canonical primitives. On-slide attribution/appendix and printable pagination
      retain their separate presentation contract; the parent remains incomplete.

      > **Learned.** Private metadata and rendering need shared finite admission;
      > an aborted client is not completed native work. A saved badge alone cannot
      > authorize export through draft/save/copy/restore/AI reload. Session and route
      > epochs must survive same-value ABA, and AI approval invalidates export before
      > saved changes reload. Theme token names can collide with typography utilities;
      > inspect actual dialog text, not just DOM bounds.

    <a id="assistant-citation-source-inspector"></a>

    - [x] **V2-8J-6-3 saved Sources inspector — independently accepted.**
      Human “ok continue” after the concrete recommended surface/full-URL question
      approved reviewed contract65287b61 on2026-10-30; direction pinnedec2bb489
      before runtime. Exact implementation/tests8d34c95f from accepted J6-2
      source6068a2a7 is independently
      accepted; separate record committed unchanged
      ate96c9ba1 after pushed packet25ca0f92 and715/0 independent audit.
      Explicitly opened read-only Sources in the existing Inspector shows saved
      slide/single-object associations, full literal owner-private titles/URLs and
      independent unresolved/current statuses. Drafts remain intact; one coherent
      owner/document/catalog snapshot supports shared CLI/HTTP reads, bounded24-row
      pages and transient exact scope/session/navigation cleanup. No excerpt,
      source mutation, on-slide label, printable pagination or model authority.
      Selected36/36 (domain21, transport5, client6, Chrome4), final build, final
      viewed images/0px stage delta and new independent1/1 long-text/native selection/
      short-layout challenge pass. Both reproduced source defects—empty streamed
      chunks and source-text blur resolving drafts—are narrowly corrected. Held
      actual title-save/history-reload suppression is covered. All47root product
      attempts43pass/4fail plus1prebody harness failure and source applicability
      limits remain in [evaluation](history/V2-8J-6-3-EVAL.md). All16root+1reviewer groups
      absent; owned fixture cleanup complete; no old matrix/backend recreation.
      Look-ahead: later visible/printed presentation can reuse the saved DTO/snapshot
      seam, but needs its own disclosure/layout/claim policy; semantic creation and
      provider/research authority remain separately gated. Stop at this closeout.

      > **Learned.** Byte ceilings alone do not bound empty streamed chunks; fixed
      > storage, yielding and deadlines must work together. Reading selectable text
      > can trigger inherited blur commits even when every button preserves drafts.
      > Pointer-only focus handling preserves native selection without changing the
      > editor's general keyboard policy. Retained source identity still cannot
      > establish claim support.

    <a id="assistant-citation-editable-appendix"></a>

    - [ ] **V2-8J-6-4 editable References appendix — validated, review pending.**
      Human explicitly approved appendix-first reviewed36146428, pinned5b2c9e0b
      before runtime. [Contract](history/V2-8J-6-4-PLAN.md),
      direction,
      [evaluation](history/V2-8J-6-4-EVAL.md) and
      [manifest](v2-8j-6-4-evidence/manifest.json) resolve scope/evidence.
      Frozen031ed503 is pushed. Exact-owner metadata preview and consented CLI apply
      append deterministic full-title/URL native editable detached References pages
      in one canonical batch/durable revision, preserving originals/private bodies.
      Both entries capture before awaits; complete saved qualification and explicit
      scene/page/byte/node/fit bounds refuse partial output. Existing history pruning,
      qualified notes export and stale editor-session guards remain authoritative.
      Copied text follows ordinary project/admin/copy/export/later scoped provider
      reads and survives source/chat clear; insertion adds no model/research authority.
      Selected26/26, final typecheck and viewed final native/SVG evidence pass.
      Separate reviewer inspected source/images and passed a new actual-PG1/1
      challenge. Root attempts37=33pass/4fail plus1pre-body import failure retain
      fixture corrections and the reproduced/corrected wide-grapheme flush defect.
      Original mid-word title splitting was also corrected.0px canvas shift;
      original native pixels unchanged. Source-capture/selection limits explicit.
      Actual0userDB/0clients saved before exact owned-container cleanup; all22
      recorded process groups absent. Separate packet/cleanup decision pending;
      keep J6-3 accepted. No dependent browser control, provider/model/search/GPU
      run, activation or other feature authorized. Stop at this scoped closeout.

    - [ ] **Browser appendix interaction — after accepted headless contract.**
      Reuse the canonical materialization facade in the existing Sources section
      only after agreeing its preview/consent and draft/save/adoption behavior.
      Preserve pending work and future human-edited references; no new source
      retention authority is implied by the button. This is a dependency entry,
      not a parallel UI implementation or reason to bypass the headless gate.

  Dependency sequence after accepted J6-1/J6-2 notes export:
  J6-3 saved inspection is accepted; agree visible attribution and verified locator/claim-support
  boundaries before research-backed semantic creation. Semantic tools retain deterministic compile/preservation/approval
  authority. Qualification/spend/surface entries below still own their gates;
  parent source integrity and V2-8 remain incomplete. Acceptance authorizes planning
  only, with no dependent implementation implied.

<a id="assistant-semantic-creation"></a>

- [ ] **Canonical semantic creation and regeneration tools.**
  Existing tools change text runs/chart values/table wording in existing scenes;
  compiler and preserving recompile primitives already exist. Define bounded
  semantic intent proposals for creation, slide operations and regeneration, with
  deterministic compilation, fit/refusal, canonical revision/history application
  and human ownership/tombstone/detached preservation. Reuse V2-8H's existing stored
  proposal/decision and atomic queue seam for durable approval. Do not expose raw scene or
  layout patch tools, or persist a second authoritative document. Use existing
  accepted quality/native primitives; prove content and citation preservation.
  This is a dependency of full parent V2-8, not permission to broaden an editing-only
  Assistant slice or adopt a new composition family without its own contract.

<a id="assistant-surface-integration"></a>

- [ ] **Assistant interaction and authenticated turn orchestration — existing-deck sequence approved; later contracts gated.**
  On2026-10-24 explicit continuation delegates dependency ordering. Following the
  recorded postH sequence, start with **V2-8I-1 authenticated conversation/approval
  transport** in [the bounded contract](history/V2-8I-1-EVAL.md), then prepare worker/provider
  orchestration before the existing-deck Assistant panel. This first step reuses
  accepted owner-only policy and H storage; it adds no UI or provider execution.
  I1 source `5170adc` implements the five lifecycle routes and strict private JSON
  boundaries, with shared SQLite/PostgreSQL contracts. All231primary files passed
  2933/2933 plus4distinct persisted/native cases; build/typecheck/50cells and119-image
  inspection passed. Focused34cases overlap primary execution, and locale remains
  9pass/1standing failure separately.15original archives were preserved;6102prior
  evidence files and5canonical originals are restored/hash-verified. Independent
  execution passed231/231primary repeats plus typecheck; the exact source is
  accepted. The owned backend was removed only after
  saved/fsynced actual0catalog and independent exact-ID absence/5544refusal checks.
  Earlier resource holds are historical. Fresh admission/owned
  preparation succeeded without relaxing thresholds; the initial setup race and
  guarded same-ID recovery remain documented. No source change was needed by the
  complete final run. See [the exact evaluation](history/V2-8I-1-EVAL.md) and current handoff.

  - [x] **V2-8I-1 authenticated lifecycle transport** — complete and independently
    accepted at5170adc. Scope is read/export/decide/cancel/clear only; no public
    submission/preparation/execution, worker loop or Assistant UI. Reviewer's
    6444-file/194-PPTX preservation checkpoint passed;2freshHTTP originals are kept.
    Final cleanup and linked-state governance closeout complete the slice.

    > **Learned.** Private parser errors need a raw-path late boundary because
    > parameter decoding can fail first, with the same case policy as the router.
    > PostgreSQL initialization readiness must wait for the final authenticated TCP
    > listener. Cleanup evidence must distinguish the first observation from its
    > bounded final result; a separate known-failure probe is not a required-gate
    > waiver. Preserve failed attempts and exact original bytes throughout.

  <a id="assistant-turn-worker"></a>

  - [x] **V2-8I-2 bounded turn-worker orchestration — independently accepted.**
    The2026-10-24 human continuation authorized
    [the bounded worker contract](history/V2-8I-2-EVAL.md): exact-turn H lookup,
    stateless preparation/approved-run orchestration and operator CLI parity.
    Preserve all existing leases/approvals/accounting, copy authority before awaits,
    return private metadata only and validate both stores/process recovery with
    offline fixtures. Plan review preceded
    implementation. Source58662ec completes all234primary files3015/3015 plus
    4distinct persisted/native cases, focused79/development120overlapping repeats,
    build/type/50cells and119-image inspection. Initial106passes/2invalid-H-fixture
    failures, the CLI status correction and reviewed helper guards remain retained.
    All prior6488files/5canonical originals are restored and15new originals pass
    native identity audit. Separate ACCEPT records
    313primary+4native overlapping successful repeats, typecheck and119-image
    inspection. The25packet/fresh original PPTXs pass177part/595property native
    identity checks. All6847files/211PPTXs in the independent snapshot still match.
    Cleanup saved/fsynced actual0projectDBs before one exact-ID stop and verified
    bounded absence/5544refusal, with independent hash/probe confirmation. The
    separate locale probe remains9pass/1standing failure; no required case remains
    failed/skipped/cancelled/unexecuted. Stop after I2; no dependent implementation
    is authorized by this acceptance.
    There is no public
    submission endpoint, provider registry/default, daemon, deployment or UI in
    this slice. AcceptedI3 now supplies authenticated submission and acceptedI4
    supplies bounded durable discovery over these same rows. Later hosted scheduling
    supplies its trusted owner/provider policy and must not add another queue or
    tie workers to a browser connection. This look-ahead is satisfied by
    the stateless backend-injected worker, stored turn/run identities and metadata
    result; no future host needs a second document or queue. Scope/non-goals/common
    gates and stop point are frozen in the linked contract. I1's accepted source
    and originals remain intact.

    > **Learned.** A B-valid multistep plan can still violate H's one-batch
    > proposal contract. Preserve H's rejection and exercise defensive loop bounds
    > through actual standalone B transactions. CLI status must distinguish
    > unfinished work from waiting for a human decision, while an entered commit
    > can truthfully finish after shutdown. Evidence assembly must distinguish a
    > designated gate from a larger overlapping process report; correcting that
    > metadata must not discard cases, weaken the validator or rerun generators
    > over restored originals. Reusable contract lessons are in TRAPS.md.

  <a id="assistant-turn-submission"></a>

  - [x] **V2-8I-3 authenticated durable turn submission — independently accepted.**
    The 2026-10-25 continuation starts the next dependency after accepted I2.
    [The concrete contract](history/V2-8I-3-EVAL.md) adds only owner-authenticated POST
    `/conversation/turns` over H submit, with matching-key replay, private bounded
    parsing and honest stale/busy/storage refusals. No provider dispatch, queue,
    scene write or automatic approval occurs on submission. The separate 256 KiB
    POST parser preserves 8 KiB lifecycle/unsupported-path admission and accepted
    retention/owner policy. Existing unsupported `/submit` assertions stay intact.
    Plan review is ready; its required UTF-8/
    identity-only parser clarification was committed before implementation.
    Source/tests/governance `2ba82cb` are independently
    accepted, against I2baseline58662ec and packet8666ab0.
    All234primary files pass3048/3048 (bulk2545,serial208,PG295), plus4distinct
    authenticated/native flows; focused66 and designated23/19/47subsets overlap.
    All9gates/build/typecheck/50cells and119-image inspection pass. Independent
    execution passed346primary+4native overlapping repeats/typecheck;25original
    PPTXs pass177part/595nonvisual-property identity checks. Locale9pass/1standing
    failure remains separate. No product correction was required by the final run.
    All6965prior files/221PPTXs and5canonical outputs were restored; the independent
    snapshot7306files/236PPTXs+5canonical originals remains hash-identical.
    Maximum canvas delta0.10291px;120slides opened1540ms. Exact-owned cleanup saved/
    fsynced actual0catalog before one stop; bounded/fresh independent absence and
    5544refusal pass, retaining the transient first absent=false observation.
    Initial admission-only45samples/677.38seconds admitted no tests. The disk-
    cancelled first7A retains20passes/8unfinished/unreported; full28-case retry
    passed. Native setup-failure teardown and PF_KTHREAD/unknown classification
    helpers were narrowly corrected and separately reviewed;10metadata checks,
    unchanged thresholds, raw old/new provenance and corrected180.41s requalification
    are retained. Earlier flags remain unavailable, not reconstructed. Live models,
    interactive PowerPoint and inherited responsive/SVG/I/O limits remain explicit.
    Stop after I3; no dependent planning or implementation follows automatically.

    > **Learned.** Durable authenticated ingress need not own provider execution.
    > Route-specific byte/encoding admission must preserve smaller lifecycle limits,
    > and matching replay must retain the domain service's identity/revision order.
    > Exe-link visibility cannot prove a blocked task is a kernel thread; unknown
    > metadata must block resource admission, and corrected classification cannot
    > reconstruct old flags. Cancelled files and overlapping repeats need separate
    > accounting. Reusable parser/resource/ownership lessons are in TRAPS.md.

    **Look-ahead.** This supplies durable authenticated ingress before host/provider
    scheduling. The host must resolve policy/credentials and reuse I2's stateless
    worker plus existing rows, leases and approvals; client budgets never authorize
    spending. Discovery must honor H's existing two-minute preparation deadline;
    missed pickup reports expiry rather than reviving or silently retrying a turn.
    The later Assistant must settle editor drafts before saved-revision
    capture and show truthful submission/preparation/decision/execution status.
    No additional work queue, browser-owned worker or second document is needed.

  <a id="assistant-work-discovery"></a>

  - [x] **V2-8I-4 owner-scoped durable work discovery — independently accepted.**
    The2026-10-26 continuation starts the next host/orchestration prerequisite
    after acceptedI3. [The reviewed bounded contract](history/V2-8I-4-EVAL.md) adds only
    trusted owner-scoped metadata pagination and an operator discover command.
    It scans canonical metadata with bounded keyset pages, preserves null-owner
    isolation and returns potential-work hints which I2 must recheck. No private
    body/scene reads, provider selection/spend, automatic claims/reconciliation,
    scheduler or public UI/HTTP surface is included. This is a prerequisite within
    the host entry, not a substitute lower-priority task or completion of hosted
    orchestration. Conditional plan readiness
    was followed by the pinned byte/Unicode/response/query-cost clarifications at7215b97
    and separate exact-delta readiness. The service/adapters/operator command and
    four test entries now exist. Development unit/SQLite/CLI probes pass; source-only
    review caught malformed UTF-8 replacement, reproduced and corrected narrowly.
    A later actual SQLite malformed-byte oracle retired source175 partial execution;
    bounded BLOB/fatal decoding and valid BOM identity are narrowly corrected at
    source8378a20. Fresh238primary files pass3097/3097 plus4distinct native
    flows; focus48 overlaps primary. All9gates/build/type/50cells/119images and
    15native archives are complete. Failed source175 and criticalCPU-cancelled5K
    attempts remain retained; unchanged full5Kretry passed9/9 after fresh quiet
    qualification. Historical7659files/253PPTXs+5canonical originals restored.
    Independent ACCEPT accepts exact8378a20 with
    30/30focused overlapping repeats and inspected full evidence. The ownedID is
    absent/5544refused; pre-removal count/cause remain unavailable, not inferred0.
    Review accepts this operational provenance limit for source correctness and
    does not certify the planned cleanup procedure. No service was recreated.
    The2026-10-27 focused-testing direction avoids another broad review sweep.
    Later host owner selection/provider policy and pickup remain separate contracts.

    > **Learned.** Driver text decoding can alter identity before domain validation;
    > byte caps need capped-BLOB/fatal decoding and valid U+FFFD/BOM controls.
    > Discovery advances through scanned terminal rows and grants no work authority.
    > Current absence cannot establish a past catalog count. Look-ahead: the future
    > host consumes these existing canonical hints and re-enters I2; no second queue
    > or document is needed. Owner/provider policy and bounded scheduling remain
    > distinct contracts, with focused gates under the updated validation policy.

  <a id="assistant-auto-host-pickup"></a>

  - [x] **V2-8I-5 explicit Auto host policy and bounded pickup — independently accepted.**
    The2026-10-27 approved contract is built and accepted after I4.
    [The concrete contract](history/V2-8I-5-PLAN.md) supplies an Auto-only, default-disabled,
    operator-invoked finite pickup bridge. It binds exact project owner email to the
    current account ID, requires account admission before provider network calls,
    retains conservative unknown-usage reservations and delegates every turn/run
    effect to I2. No generic key/route fallback, automatic
    approval, daemon, HTTP/UI surface, model evaluation or production activation.
    One-row discovery advances only through completed work; sequential scan/work/
    elapsed/output caps preserve bounded resume and existing two-minute expiry.
    New policy/cycle/SQLite/CLI checks and typecheck form the focused test contract;
    accepted unchanged old regressions are reused, not rerun. The existing
    single-account-database deployment is the initial operational boundary; broader
    distributed account admission remains in its named entry below.
    Human “Approve Auto-only (Recommended)” explicitly approves this contract.
    Plan review is ready with pinned canonical
    recovery, unfinished-cursor and atomic/account-estimation clarifications before
    code. Source5cf5b5c is implemented with32/32new unit/SQLite/CLI tests,
    typecheck and36/36directly affected governance checks passing.
    Independent ACCEPT names exact5cf5b5c and
    inspected packetb0fa687, adding3/3new narrow concurrency/cancellation/signal
    challenges without repeating prior suites. All final checks0fail/skip/cancelled.
    [Evaluation](history/V2-8I-5-EVAL.md) retains every failure/correction and actual result.
    No real-model use or production activation occurred or is approved.
    The Auto-only recommendation keeps hosted quality and billing ownership explicit;
    BYOK/local integration remains separately scoped, without removing legacy support.

    **Look-ahead.** Authenticated wake/scheduling and the visible Assistant can reuse
    this explicit owner/account/provider path and canonical H/I2 authority. They
    need their own bounded contracts; no second queue, scene or approval capability.

    > **Learned.** Exact owner email and current account ID need explicit binding.
    > Existing admission is atomic, but the two settlement counters require a shared
    > transaction. Unknown usage retains estimates; known over-estimate usage closes
    > further dispatch after full charging. Resume positions record completed work,
    > and canonical post-reconciliation state determines safe preparation. Three new
    > independent boundary challenges added evidence without duplicating the suite.

  <a id="assistant-authenticated-wake"></a>

  - [x] **V2-8I-6 authenticated finite wake — independently accepted.**
    The 2026-10-27 continuation prepares the immediate dependency after accepted I5
    `5cf5b5c`, from entry HEAD `be0e1af`. [The proposed contract](history/V2-8I-6-PLAN.md)
    recommends an explicit authenticated wake endpoint over finite I5 pickup,
    separately default-disabled. Existing submit/decision endpoints retain their
    current effects. Pin exact owner/account identity, coalesce bounded instance
    hints and detach lifetime from HTTP; canonical H/I2 remains the only turn/run
    authority. No new durable queue or browser-owned worker. Owner-wide wake is a
    bounded hint, not a guaranteed drain, automatic retry or approval.
    The human chose “Explicit wake endpoint (Recommended)” on 2026-10-27.
    Plan readiness review performed0tests and
    supplied private sessions.user_id snapshot and pending-admission lifecycle
    clarifications, pinned before code. This approves scoped implementation and
    offline validation, not activation, real-model spend or UI. Four focused new
    unit/SQLite/HTTP-process/typecheck gates apply; unchanged old suites remain
    accepted evidence. Source dce5628 implements the contract;26/26 new tests,
    typecheck and37/37 affected governance pass. [Evaluation](history/V2-8I-6-EVAL.md)
    retains exact working-byte/source provenance and exclusions. Separate exact-source
    independent ACCEPT names exact dce5628 and
    packet fd2eed8, with3/3 new timer/close/context challenges passing. The reviewer
    retained its own import-load failure before challenge execution; no product
    correction or broad rerun was needed. Stop after I6 handoff.

    **Look-ahead.** The future Assistant must agree draft/save/proposal/cancel UX
    and progress/targeting for long terminal histories; the concrete seam is below.
    Its Send/Approve handler can use the explicit wake API without another button.
    Existing canonical approval, scene/history and Auto authority remain reusable.

    > **Learned.** Public user DTOs lose numeric identity; an email lookup after an
    > await can silently bind a recreated account. Pin the private session/user row.
    > Account and meter contexts must both be exited before job resources exist.
    > Admission expiry must refuse a late opening while retaining its bounded slot
    > until settlement. A202 hint and an already-admitted coalesced receipt are not
    > dispatch/completion guarantees. Narrow independent timer tests established
    > these lifecycle boundaries without waiting real110seconds or retesting old work.

  <a id="assistant-targeted-wake"></a>

  - [x] **V2-8I-7 exact-turn wake — independently accepted.**
    The continuation from accepted I6 `dce5628`, entry HEAD `33e45b7`, prepares
    [the concrete contract](history/V2-8I-7-PLAN.md). Recommend exact project/generation/turn
    wake for the future Assistant's Send/Approve path, sharing I6 admission/caps and
    I5 Auto policy while going straight to H/I2 instead of scanning owner history.
    Preserve the owner-wide endpoint; refuse distinct active targets as busy rather
    than silently coalescing/dropping them. No new queue, scheduler, approval or
    renderer authority. The alternative resumable owner-wide fairness direction
    needs a revised contract if chosen. Human selected exact project and turn on
    2026-10-27. The independent plan review and first-admission/coalescing
    clarification are pinned in the contract before code. Approved
    focused target/affected-coordinator, SQLite/CLI, HTTP-process and typecheck gates
    reuse accepted unchanged evidence and avoid the historical matrix. No UI or
    activation follows automatically. Source3da0801 implements the contract;
    [evaluation](history/V2-8I-7-EVAL.md) retains33/33 selected product leaves, typecheck0
    and4/4 affected governance cases. Earlier watchdog/harness attempts and the
    initial SQLite7/1 timing uncertainty remain explicit. Source hashes bind
    working execution to frozen bytes. Separate ACCEPT
    reviews exact3da0801 and packeta1beb50, adding2/2 new independent deadline/
    account-recreation challenges without repeating the primary suites. It accepts
    the original SQLite timing uncertainty explicitly. No product correction,
    waiver or activation. Stop after I7 handoff.

    **Look-ahead.** The existing-deck Assistant can issue exact target wake during
    Send/Approve using saved generation/turn identity. Its draft/save/navigation,
    status and bounded retry interaction still needs its own concrete contract;
    no owner-history scheduler or extra wake button is needed for this primitive.

    > **Learned.** Coalescing must compare the complete target before setting dirty;
    > otherwise a truthful-looking receipt can silently lose a different turn.
    > First admission and an already-admitted receipt have different validity
    > claims. Rechecking canonical state and numeric account on actual work avoids
    > using an old inspection as authority. Synthetic index prefixes test metadata
    > pressure, while forbidden discovery and real canonical edits establish the
    > direct path. A later pass does not explain an uncaptured earlier timeout.

  <a id="assistant-visible-editor"></a>

  - [x] **V2-8I-8 existing-deck browser Assistant — independently accepted.**
    Human approved the existing right-rail tab on2026-10-27; the concrete
    [surface contract](history/V2-8I-8-PLAN.md) and separate plan review preceded code.
    Exact source b9c2d2075da21608a92a458c1395ede0bbe67297 is
    independently accepted from I7 baseline3da0801.
    Freeform current-slide/selection chat, saved visible turns and labeled semantic
    proposals reuse H approval/history and I7 exact wake. Mounted grid drafts,
    title/inline/save/session barriers and guarded authoritative attachment preserve
    human work. Loading AI changes resets session undo, with History restoration
    disclosed. Owner-bound advisory availability has headless CLI parity and no
    provider lookup. Execution remains default-off; no creation/research or activation.
    [Evaluation](history/V2-8I-8-EVAL.md) records selected product26/26, governance4/4,
    typecheck0, four serial builds0 and independent final3/3. Chrome7/7 is explicitly
    selected-case coverage, with all failures and reviewed source deltas retained.
    Narrow corrections address doc:null ownership refusal, blocked saved-load
    recovery/error clearing and owned UI-read aborts. No canonical engine, persistence
    query/schema, compiler or renderer change. Old/PG/native/benchmark/live checks
    are unexecuted this slice; known failures and provenance limits remain explicit.
    Independent audit found no remaining blocker and no waiver. Stop after this
    review/documentation/push closeout; acceptance does not authorize another feature.

    > **Learned.** A completed durable edit and safely attached editor revision
    > are separate states: retain explicit loading recovery when drafts block it.
    > A client capturing fetch at mount requires canonical persistence assertions
    > when a late test interceptor would otherwise observe nothing. Look-ahead:
    > saved turn identity, scoped semantic commands and exact wake remain reusable
    > for later capability/context contracts without replacing the panel.

  Subsequent slices still need
  concrete contracts and independent gates. The full creation/research promise
  remains dependent on the canonical semantic/search entries above.
  Existing-deck editing is the approved first capability. I7 exact targeting is
  independently accepted; the human-approved I8 contract above is independently accepted. Its existing tab reuses I7 and preserves
  editor draft/save/proposal/cancel boundaries; acceptance is recorded separately. Existing read/decide/
  cancel/clear routes and the headless worker reuse accepted H/B authority; the accepted
  submit route also delegates to H. AcceptedI4 supplies owner-scoped potential-work
  pages; acceptedI5 adds default-disabled Auto/account policy and finite explicit
  pickup, rechecking each hint through I2 before preparation/execution. AcceptedI6
  adds a separate default-off Bearer/account-pinned finite wake, with coalescing
  detached from HTTP and no automatic submit/approval trigger.
  `agent-chat` supplies headless work parity. Derive authority from the session
  and retain explicit generation, revision and decision bindings. Saved chat is not automatically provider context;
  agree that context policy separately if the surface promises continuity. Settle or explicitly
  handle pending editor drafts/saves before capturing a saved revision; preserve
  conflict/navigation/project-switch/focus guards and never overwrite an unsaved
  draft with a background result. Present proposal, expiry, refusal, rejected/stale
  recovery, truthful queued/running/completed status and cancellation. Do not let
  browser/SSE lifetime own workers. Recovery, owner revocation and multiple tabs/
  hosts must reuse canonical revisions, existing history and explicit turn policy.
  Use accepted I7 exact project/generation/turn wake for known Send/Approve
  targets. General owner-wide fairness remains a separate future contract before
  any surface promises progress across all projects. I6 restarts from null and
  spends at most two cycles; accepted I4 returns approved terminal hints, so a
  long prefix can consume those cycles. I7 bypasses that scan for known targets.
  A202 remains a hint; the interface must show canonical saved status.

<a id="assistant-trace-budget"></a>

- [ ] **Versioned trace provenance and durable spend admission.**
  Reuse existing metadata traces, nullable usage, run receipts and V2-8H turn/run/
  attempt identities and conservative counters. Extend provenance with instruction/
  skill/catalog/schema/configuration identifiers,
  normalized error classes, context diagnostics and revision transitions without
  logging private bodies. A plan hash is consistency evidence, not signed tamper
  protection; define audit access and redaction. P0 requires bounded useful error/
  progress diagnostics. P1 requires per-account concurrency/admission over existing
  per-project reservation/settlement, unknown post-dispatch billing and price-version provenance;
  per-invocation output limits do not bound concurrent total spend. Audit legacy
  public-user/email→later-numeric-ID handoffs when extending account admission:
  I6's private bearer session/user-row snapshot is the reusable primitive, while
  existing public DTO and legacy routing semantics remain unchanged in I6.
  Do not introduce
  payload capture, raw-content hashes as public telemetry, an exporter, external
  service or dependency without a separate policy/need. Exact live replay is not
  promised by metadata; preserve only policy-approved fixture/redacted captures.

  V2-8H preserves the inherited whole-exchange receipt boundary: structurally invalid
  wire/tool calls can leave usage unknown even when token fields were present.
  Evaluate a separate bounded receipt-validation seam here before claiming complete
  billing observability; preserve existing refusal/privacy contracts and never infer
  zero usage or automatically rebill an ambiguous exchange.

<a id="assistant-visual-feedback"></a>

- [ ] **Read-only visual feedback and bounded quality repair.**
  Reuse deterministic geometry/fit/native checks and renderer adapters. P0 must
  truthfully refuse or report unresolved fit defects without silent content loss or
  redesign; geometry validity alone does not prove overlap/text fit. A later P2
  vision contract may inspect authorized changed slides and necessary neighbors
  through revision/hash-bound opaque artifacts with slide/pixel/byte/time/token
  limits, expiry and ownership checks. Vision is currently unsupported explicitly;
  qualify capability and data egress before enabling it. Suggestions remain semantic
  proposals; no model coordinates/styles, automatic unlock/reattach, human-format
  destruction or duplicate document. Bound repair rounds and preserve native
  editability. Existing SVG/fit limitations and native consumer qualification retain separate
  entries; the canonical native-ID correction is independently accepted above.

<a id="assistant-live-qualification"></a>

- [ ] **Assistant offline correctness and real-model qualification — design only.**
  Use the [audit's scenario/oracle/resource design](history/V2-8-ARCHITECTURE-GAP-AUDIT.md#future-evaluation-design).
  P0: deterministic privacy, stale/replay/approval, preservation, source integrity,
  cancellation/recovery and malformed-tool coverage plus an explicitly budgeted
  real-model pilot before usefulness claims. P1: actual advertised-provider flows,
  common-search research/creation, authenticated browser-to-data behavior, native
  consumer/quality checks, account spend/admission and operational reliability.
  Keep Auto as the hosted content-quality reference and local inference as plumbing.
  Preserve exact pass/refusal/fail/skip/cancel/unexecuted counts and independent review.
  No APIs, benchmarks, services, schedules or capacity reservations are authorized
  by this planning entry. Execution requires a future approved quiet window/budget.

<a id="assistant-retrieval-scale"></a>

- [ ] **Measured retrieval, caching and orchestration improvements — conditional.**
  Start V2 project retrieval with approved parsing, immutable source/version/locator,
  deterministic chunks and bounded lexical candidates. Only a measured recall or
  maintenance problem can justify hybrid/vector indexing, reranking or LlamaIndex.
  Derived indexes/caches must enforce access before retrieval and propagate source
  deletion/retention changes. Define scoped cache keys, size/TTL/freshness and query
  privacy before caching; source IDs alone do not establish full-page integrity.
  Keep one agent and sequential writes; parallel independent reads share snapshot,
  authority and aggregate budgets only after measurement. LangGraph/LangChain or
  other frameworks may be reconsidered against a concrete gap and current official
  docs, not popularity; no second scene/workflow authority or migration is selected.

> **Learned.** Accepted edit-run durability does not make provider preparation or
> human approval durable. A provider-neutral search result is neither a canonical
> model tool nor a persisted, claim-verified citation. Data minimization must still
> acknowledge that queued semantic edits contain private content. Framework adoption
> cannot resolve these authority, lifecycle and product-policy decisions by itself.

<a id="v2-8-remaining"></a>

The accepted foundation supplies real scoped content tools, schemas, instruction
sections and bounded context. The durable core is independently accepted in V2-8B.
V2-8C independently accepts bounded Chat Completions/Anthropic Messages exchanges,
explicit capability profiles and canonical proposal validation. Local HTTP fixtures
prove both protocols and persisted edits, not live model quality. V2-8D independently
accepts scoped single-turn preparation, atomic preflight and explicit opaque-proposal
queueing through the existing durable core. V2-8E independently accepts bounded
host-instance tool conversations with correlated semantic read rounds and explicit
proposal enqueue. These low-level provider histories remain ephemeral; V2-8H now
independently accepts durable visible turns/proposals and atomic cross-host approval
over the same run queue. Visible chat is not automatic provider context. V2-8F
independently accepts the provider-neutral web-search boundary and SearXNG transport/
normalization. I1/I2/I3/I4 independently accept authenticated lifecycle/submission,
explicit-turn work and owner-scoped metadata discovery. These primitives provide
no scheduling or execution from submission/discovery. AcceptedI5 adds explicit
Auto-only/account-bound operator pickup, disabled by default. I6 independently
accepts separately disabled explicit Bearer/account-pinned finite wake, not an
always-on scheduler or guaranteed owner-wide drain. I7 exact-turn wake and I8
existing-deck browser Assistant are independently accepted. The remaining parent
milestone covers broader progress/scheduling, canonical search/source and semantic
creation tools, richer context and live-provider qualification. Its full done-when gate is still pending. Any later
scene inspection must retain the scoped semantic projection rather than exposing
resolved layout as model input.

The accepted `ModelProvider` supports bounded text/client tools and context limits;
structured output, vision, reasoning, files and streaming currently refuse explicitly.
Expand those capabilities only in later approved contracts. A separate
`SearchProvider` with SearXNG as the default implementation is accepted in V2-8F;
J1 separately accepts bounded headless canonical `web_search`; durable/public
research integration remains gated. `web_search` is a Forge tool, never a vendor
feature. Academic
(`paper_search`: arXiv/Crossref) and project (`project_search`) tools
stay separate; all produce normalized sources that blocks cite by stable
ID. The agent is one capable runtime with strong tools, not a giant
monolithic prompt: compact core instructions, typed tool schemas backed
by real Forge code, a modular Forge Skill (`packages/skill/`) loaded per
need, compact project context from durable state, and on-demand
inspection (`get_slide`, `get_scene`, `get_selected_elements`) so a
targeted edit never ships the whole deck as context. An explicit
`InstructionComposer` builds the model input and is tested (blocking
policy present, irrelevant skill refs absent, credentials never in
context, size bounded). Tools are exposed contextually, return concise
structured results (`ok`/`revision`/`changed`/`preserved`/`warnings`, or
actionable error codes), and human and agent mutations execute the same
V2-0/V2-5 command path — undoable, revisioned, preservation-honouring.
Deterministic work (validation, compilation, fit, commands, rendering,
cleanup, auth) stays deterministic code. Runs are observable (run ID,
provider/model, tool trace, steps, duration, token estimates, budgets)
and bounded (steps, failures, fan-out, wall-clock); delegation stays
disabled until a measured workload justifies bounded read-mostly
workers. The agent infers what it can and asks only blocking questions;
selection-aware edits; source-aware generation; manual-edit preservation
through V2-5 commands; durable jobs reuse the accepted SQLite/PostgreSQL run
core, never browser-SSE-owned. Provider/network work stays outside edit
transactions; external-effect idempotency needs its own bounded contract. Prove two materially different provider
adapters (e.g. Anthropic-style + OpenAI-compatible, or Gemini-style +
local) researching through the same Forge search.

Done when: a user creates and revises a deck conversationally with no
briefing wizard, on two different providers sharing one search backend;
targeted edits do not send the whole scene; agent runs are bounded and
traceable.

### [ ] V2-9 file intelligence and PPTX import

*Depends on: V2-8 (agent file roles), V2-3 (scene import targets).*

Ingestion interface (PDF, DOCX, PPTX, Markdown/text, CSV, images; XLSX
only if justified) with file roles (source, source-of-truth,
visual-reference, template, brand, dataset, asset, unknown) the agent
sets from natural language. PPTX progressively: source extraction, then
design-system extraction, then supported OOXML to scene with explicit
fallbacks/warnings, then true master/template support last — never
blocking V2 on PowerPoint parity.

Done when: "use this report as truth and this PPTX as visual reference,
make a 12-slide technical deck" works.

### [ ] V2-10 artifact unification

*Depends on: V2-8, V2-9.*

One project holds conversation, files/sources, presentation and report
artifacts, script, notes, exports. The DOCX donor/template engine
becomes an artifact tool (`create_report`, deck-from-report and
report-from-deck share sources). No separate presentation/report modes.

Done when: report, deck, and speaker notes coexist and cross-derive in
one project.

### [ ] V2-11 ChatGPT plugin (thin adapter)

*Depends on: V2-7 (MCP endpoint), V2-10 (artifacts). Re-check
OpenAI/MCP/OAuth/file-input requirements at phase start.*

Focused MCP surface (`create_project`, `import_files`,
`create_presentation`, `get_presentation`, `update_presentation`,
`render_presentation`, `create_report`, `get_export`) over the same
tool/core packages — an adapter, never a fork; ChatGPT is the agent, so
no second Forge agent inside the plugin. Forge Skill teaching narrative,
density, citations, source-of-truth behaviour, visual use, question
policy, and edit preservation. OAuth for private/write actions. No
duplicate Forge research when ChatGPT already researched; no second
OpenAI BYOK key required inside ChatGPT.

Done when: ChatGPT creates, updates, and exports a Forge deck through
the plugin, evaluated against the plugin eval set.

### [ ] V2-12 provider UX + Sign in with ChatGPT

*Depends on: V2-8, V2-11. Hosted ChatGPT-plan usage only if approved;
never a launch dependency.*

Ordinary UX is one AI connection (provider-agnostic BYOK: OpenAI,
Anthropic, Gemini, OpenRouter, OpenAI-compatible — each advertised only
with a tested adapter) plus "Research: Forge Search" that nobody
configures. Local keeps Ollama and local/configured SearXNG. The
operator-funded Auto tier leaves the hosted target. Advanced settings
expose provider/model/reasoning/context/search-backend diagnostics.

Done when: a non-technical user connects once and never sees model
plumbing again.

### [ ] V2-13 remove legacy surfaces

*Depends on: parity from V2-2..V2-12. Last, never first.*

Only after migration: briefing wizard, old form editor, redundant
Express paths, hosted filesystem/SQLite assumptions, duplicate
pipeline/provider code. Compatibility readers stay until old projects
migrate safely. No test is deleted to make migration pass; every phase
keeps behavioural tests before old code is removed.

Done when: the legacy paths are gone and old projects still open.

<a id="model-provider-stream-resource-bounds"></a>

### [x] Model-provider stream lifetime and buffering audit and correction

V2-8F source review reproduced timer starvation and reader-cleanup/resource defects
in the new search adapter and corrected that bounded slice. At architecture-audit entry, the accepted
src/agent/model-provider.js transport had the similar timer-only read loop,
accumulated chunk array and release-before-outer-cancel pattern. The subsequent
separately authorized V2-8G correction reproduced12failures/14injected cases and
corrected the transport at `ec67315`; unchanged assertions then passed14/14.
No live-model failure is claimed. Full regression and independent acceptance are
complete in [the correction evaluation](history/V2-8G-EVAL.md) and
exact-source decision.
Preserve both real HTTP protocols, normalized usage, canonical result/privacy gates
and existing assertions. Any correction needs its own bounded contract, unchanged
regression coverage and exact-source independent review. Do not absorb provider
changes into the shared-search slice or infer a live-provider failure from a fixture.

**Accepted implementation:** frozen `f3e784a` retains adapter bytes from
`ec67315` and four later coverage cases. Complete 224-file validation passed
2,801/2,801 (190 bulk / 26 serial / 8 PostgreSQL), plus four distinct persisted
native cases, build/typecheck/50 cells and current visual/resource observations.
All 115 current images were inspected. The four injected memory observations
retained exactly the accepted 256 KiB response buffer at both 5,000 and 200,000
empty reads; this is sampled retained memory, not process peak RSS. The separate
locale run remains 9 pass / 1 standing failure. A measurement configuration and
state/evidence grouping errors were corrected without product/assertion changes;
failed attempts remain retained. No real model API or local inference occurred.
A separate high-effort reviewer accepted exact source f3e784a after 668 successful
executions and inspecting all 115 packet / 71 fresh images. Its 32 repeated primary
files cover 653 leaves; four native cases and 11 additional PostgreSQL handoff
backend executions complete the 668. Remaining primary coverage was inspected,
not independently rerun. The usage interruption preserved 17 acknowledged jobs;
only missing supplements/restoration resumed. All 5,422 review snapshot files and
five canonical originals were restored/hash-verified. The exact owned PostgreSQL
service was removed after a fresh saved/fsynced zero-project-database observation;
5544 is closed. Accepted baseline is now f3e784a. Parent V2-8 and the remaining
audit proposals retain their own direction/authorization gates.

**V2-8G model-transport resource bounds — separately authorized, 2026-10-22.**
The follow-up permits writing code and deterministic fixtures, with no API-backed
model or local inference. Audit execution remains zero; this separate correction
uses the contract below. Accepted baseline
`0cab854bce04b862060829812a9ab6ff0b765fd9`, planning checkout `ee52b50`, branch `v2`,
scoped push `origin/v2`. Keep existing ModelProvider and both real HTTP protocols.

- **Scope:** reproduce the immediate-empty-read/timer-starvation, retained-chunk
  storage and reader-release/cancellation concerns in isolated injected-transport
  fixtures, then narrowly correct `src/agent/model-provider.js` if established.
  Use one response-byte-bounded buffer, monotonic whole-attempt checks and periodic
  yielding; fence late fetch/body work and request cancellation before releasing
  the reader on self-detected timeout. Preserve valid fragmented UTF-8, many empty
  chunks preceding a valid bounded result, and every accepted wire/error/usage rule.
- **Invariants/non-goals:** unchanged endpoint/auth/config validation, semantic tool
  schemas, scope, redirects, no automatic retries, sanitized diagnostics, response
  allowance and timeout settings. No provider defaults, SDK/framework, UI/routes,
  credentials, storage/data policy, search rewiring, visual changes or new feature.
- **Required evidence (completed):** retain fail-first isolated child/watchdog results
  and affected two-protocol HTTP tests; cover late/non-cooperating header/body work,
  deadline and caller cancellation, exact byte/UTF-8 boundaries and reader cleanup.
  Run provider/preparation/conversation/preservation/runtime and unchanged package
  boundary tests. Complete the then-current full regression inventory (currently
  224 files, including the new stream regression file), bounded serial browser/build
  owners, owned PostgreSQL contracts/
  process/fault checks, build/typecheck/50 cells and native/visual regression evidence
  behind quiet-window guards. Preserve all-current evidence and original archives
  before generators. Missing PostgreSQL is unexecuted; keep BYOK locale separate.
- **Acceptance/stop:** exact frozen source, commands, actual backend, honest test
  totals, bounded-memory/time observations, failed attempts and performance go in
  its correction evaluation. One separate high-effort reviewer or human supplies ACCEPT/
  HOLD; never self-accept. Stop at review/cleanup/handoff, without dependent features.
  No test, service, live provider call or implementation starts during the audit.
  Subsequent correction tests use deterministic fake/injected transports only; no
  live API-backed model, local inference or automatic provider qualification.

> **Learned.** A response-byte ceiling alone does not bound empty-read count,
> timer starvation or retained chunk objects. A fixed buffer, monotonic checks,
> periodic yielding and cancellation while the reader is still locked address
> distinct lifetimes. Full-GC samples demonstrate retained storage, not process
> peak memory. Exact gate file sets and per-job exit/hash acknowledgments prevent
> broad passing logs or interrupted orchestration from overstating coverage.
> Look-ahead preserved the accepted provider/conversation/queue boundary; durable
> turn/approval, source integration and Assistant work can reuse it without a
> protocol, authority or document migration. All other audit proposals remain gated.

<a id="postgres-availability-diagnostics"></a>

### [ ] PostgreSQL availability diagnostics

The V2-8D final-source runtime probe skipped after an unsuccessful SELECT1 but
its catch discarded the original error. The owned service was healthy on later
probes, leaving precise cause unknown. Preserve a bounded sanitized error code
and stage when a PostgreSQL test cannot start, without credentials, URLs or raw
driver bodies; keep unavailable actual cases unexecuted rather than green. This
is validation observability, separate from product behavior or relaxed readiness.
The new V2-8E helper retains a bounded SELECT1 stage/code; earlier helpers still
need this diagnostic treatment. [The V2-8D evaluation](history/V2-8D-EVAL.md) retains the original attempt and rerun status.

<a id="byok-locale-standing-failure"></a>

### [ ] Standing BYOK locale assertion

`test/byok-budget.test.js` expects `5,000,000` while the response uses Indian
number grouping (`50,00,000`). Recorded before V2-7A in `docs/history/V2-6C-EVAL.md`
§14. Preserve it as a separate known failure during this validation; changing
locale behaviour or weakening its assertion is outside this task.
