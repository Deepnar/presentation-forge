# Traps

Mistakes that were made once and are easy to make again.

## Drawing slides

- **PowerPoint shrinks text only when a person opens the file.** The size has to
  be right when the file is written.
- **Measure at the size you draw.** The fit budget and the box the text goes into
  must be the same numbers, with insets, letter spacing and capitals counted.
- **A box that fits can still cover another box that fits.** Nothing but looking
  finds that.
- **A minimum size stops shrinking; it does not make text larger.**
- **A word wider than its column breaks in the middle, and nothing says so.**
- **A layout that drops content to make the rest fit is not fixed.**
- **A shape is not its bounding box.** The usable rectangle in a rhombus is half
  of it, and a rotated box is as tall as it was wide.
- **Take the colour of a mark from what is painted under it**, not from the
  palette.
- **Contrast ratio does not tell categories apart.** Two colours can both be
  readable and look the same in a pie.
- **Shadows separate things in a light theme and vanish in a dark one.**
- **Check the fonts first.** Without `npm run fonts` every measurement is of
  another font. The number of fonts installed says nothing.
- **Look at one slide at a time.** A sheet of small pictures shows structure, not
  whether the text can be read.

## PptxGenJS and LibreOffice

- Colours are bare hex: `C05D4E`, never `#C05D4E`.
- The key is `rotate`, not `rotation`.
- A background set after `addChart` is dropped. So are chart options it does not
  know. There are no gradient fills.
- A negative width or height is written without a word.
- Text boxes keep a 0.1 inch inset on every side.
- Its shape ids can repeat; `packages/renderer-pptx/shape-ids.ts` corrects them.
- A chart whose series and categories differ in length makes the whole file
  unreadable.
- LibreOffice without a window can do nothing and report success. Check that the
  file is there and new.

## Models

- **A grammar fixes the shape, never the sense.** A model fills every field it is
  offered, and copies the example in the prompt.
- **Give every text and list a limit, and every object its properties.** Without
  them the answer may never end. Very long limits make Ollama's grammar fail.
- **A large grammar gives worse answers.** Make the schema smaller before touching
  the settings.
- **A minimum is an order to invent.** Ask for as many as there are.
- **A model does not count.** Give it the number.
- **Over a service, limits are only wishes.** Check the answer again here.
- **Always read why it stopped.** `length` means the answer was cut.
- **Leaving out `think` means the model's default, not off.**
- **Text as long as its limit was probably cut there.**
- **A placeholder that passes validation will be published.** Mark it, and look
  for the mark.
- **Asked to correct a repetition, a model repeats.** Say what to write instead.
- **Test on several subjects and at both ends of the levels.** Easy subjects hide
  faults.

## Research

- Search engines answer with junk before they answer with nothing, and one that
  takes you for a robot does not say so.
- A search joins its words with "and", so a descriptive sentence finds nothing.
- Name a file after its bytes, not its address or its declared type.
- A server may ask you to wait for a day. Put a limit on it.
- A number without its unit passes every check. The same number is not the same
  fact.
- A page that sells something writes a deck about its seller.
- A web address checked once is not checked: look it up again when connecting, and
  do not follow redirects.

## The server

- Express does not reload. Restart it after a change.
- `app.use("/api/x/:id")` hides every fixed route under `/api/x/`.
- An address nobody can guess is not access control. Neither is an email address
  nobody confirmed.
- A fault between accounts cannot be seen from one account. Test with two.
- A check made only in the interface is not made.
- One SQLite connection has one transaction. Do not wait for something else inside
  it.
- Assigning `obj["__proto__"]` sets the prototype; it does not add a key.
- Do not read `process.env.PORT`. The API uses `FORGE_API_PORT`.
- A container's settings folder is empty on its first start.

## The interface

- A grid or flex item does not shrink below its content without `min-width: 0`.
- A `transform` left on a scrolling parent breaks everything `position: fixed`
  inside it.
- `loading="lazy"` makes a check for broken pictures lie: scroll first.
- An effect may run twice. A link that works once must survive that.
- Asking with plain `fetch` forgets the sign-in; use `api.js`.
- Browser tests run one at a time and never beside a build: they share it.
- A test of the browser needs a time limit on every wait, or it hangs the file.
