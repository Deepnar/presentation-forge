import { FullShell, Part, REPO, link } from "./Legal.jsx";

const QUESTIONS = [
  ["Is it free?", <p>Forge itself is. It sells no AI model: you connect one with your own key, or run one on your own computer, and pay only what its provider asks. <a href="#/terms" className={link}>More on costs</a>.</p>],
  ["Which model writes my deck?", <p>The one you choose under the chat box. Forge works with the common providers, and with a local model through Ollama when you run it yourself.</p>],
  ["How good does the model have to be?", <p>Forge is built and tested on Nemotron 3.5 Lightning, a 30-billion-parameter open model that is free to use. Anything as strong or stronger should do as well or better, above all on facts and wording. Much smaller models may write thinner slides, miss parts of what you asked for or need more tries. The layout never suffers: Forge draws the slides, the model only writes them.</p>],
  ["What does the free daily limit count?", <p>What the model read and wrote, in the last 24 hours. <a href="#/usage" className={link}>Usage and limits</a> shows yours. When a deck runs into it, the slides already written are kept and you carry on later.</p>],
  ["Why not just ask a chat app for slides?", <p>For three quick slides, do. A chat app hands you a file and its work ends there. Here the research, the plan, the slides, the speaker notes and the report are one piece of work: each slide keeps its sources, you change anything on it by hand or by asking, and another theme lays it all out again without breaking it.</p>],
  ["Can I use Forge from another AI app?", <p>Yes, from Claude Code, Claude Desktop, Cursor, VS Code and Gemini. Make a key under Settings, Connected apps, and paste the lines it shows. That app writes, Forge lays out and keeps the slides, and you finish them here. Apps in a browser, such as ChatGPT, cannot connect yet.</p>],
  ["Can I hand the result in?", <p>The slides are yours. Whether AI may help with submitted work is your institution's rule, so ask. Check every figure against the source named on its slide: a model can be wrong and sound sure.</p>],
  ["Will it open in PowerPoint?", <p>Yes. The download is a real .pptx: text, tables and charts can be changed there, and speaker notes come along.</p>],
  ["Can I bring my own slides or document?", <p>Yes. A .pptx opens in the editor as it is. A report or paper can be what a deck is written from, with its own figures.</p>],
  ["Where is my work kept?", <p>In your account on this install, and nowhere else. <a href="#/privacy" className={link}>Privacy</a> says what is kept and who can see it.</p>],
  ["Some words are missing from my slide.", <p>They did not fit and were kept. An amber mark on the slide shows them and offers to put them back or on a slide of their own.</p>],
];

export function Faq() {
  return (
    <FullShell eyebrow="Help" title="Questions" here="#/faq" subtitle="What people ask before their first deck, and after it.">
      <div className="space-y-10">{QUESTIONS.map(([q, a]) => <Part key={q} title={q}>{a}</Part>)}</div>
    </FullShell>
  );
}

export function Accessibility() {
  return (
    <FullShell eyebrow="Help" title="Accessibility" here="#/accessibility" subtitle="Forge should be usable by everybody who has to give a talk. Here is where it stands.">
      <div className="space-y-10">
        <Part title="What works">
          <ul className="list-disc space-y-2 pl-5">
            <li>Every page can be used <strong>with the keyboard</strong>, and what has the focus is outlined. In the editor, Tab goes from one thing on the slide to the next and the arrow keys move it. The keys are listed under File, Keyboard shortcuts.</li>
            <li>Buttons, fields and menus have <strong>names a screen reader says</strong>, and messages are announced.</li>
            <li>With <strong>reduced motion</strong> set on your device, nothing slides or fades.</li>
            <li>Text can be enlarged in the browser, and there is a light and a dark look under Settings.</li>
          </ul>
        </Part>
        <Part title="What does not yet">
          <ul className="list-disc space-y-2 pl-5">
            <li>Drawing a selection round several things needs a mouse or a finger. Shift and click, or Select all, does the same.</li>
            <li>A theme's colours are its designer's. Most text passes the usual contrast; small labels in a few themes are faint.</li>
            <li>No outside audit has been made. The aim is WCAG 2.2, level AA.</li>
          </ul>
        </Part>
        <Part title="Something in your way?">
          <p><a href={`${REPO}/issues/new`} target="_blank" rel="noreferrer" className={link}>Tell us on GitHub</a>: what you were doing, and what you use to do it. A barrier is treated as a fault, not as a wish.</p>
        </Part>
      </div>
    </FullShell>
  );
}

const NEWS = [
  ["26 December 2026", "Version 1.0", [
    "Forge can be tried in the browser, with nothing to install: the real editor, themes and downloads, with the AI's part played back from a real run.",
    "The steps to run it on Windows, Mac and Linux are on a page of their own.",
    "The install is tried on clean Windows, Mac and Linux computers after every change.",
    "PowerPoint files are up to three times smaller: a background many slides share is saved once.",
  ]],
  ["26 December 2026", "Work from other AI apps", [
    "Claude Code, Claude Desktop, Cursor, VS Code and Gemini can make and change your presentations here. Settings, Connected apps shows how.",
    "You make a key for each app and take it back whenever you like. No app can delete a presentation.",
    "An app that runs in a browser asks you to sign in here and say yes, with no key to copy.",
  ]],
  ["26 December 2026", "Pitched at the people in the room", [
    "Pick a level: young and curious, new to it, knows the basics, knows it well, or here to decide. The facts, the sources, the words and the order all follow it; the slides stay just as full.",
    "Name what should be read: links, DOIs or the titles of papers. They are read first, and you are told about any that could not be.",
    "Write one line or a page. The chat asks only what is missing, never more than three things.",
    "Slides that say little are set larger and fill their page, and filler lines are gone.",
    "The web search always runs in its strict safe mode.",
    "Choose how many pictures a deck gets. They stand beside, above, below or between the words, whatever the slide needs.",
    "Where no free picture fits, the slide keeps a space for one, with a link to a page that has it.",
    "Layout puts a picture on a slide or takes it off, and the words rearrange themselves.",
    "One tick says that everyone on the team speaks.",
    "Covers and part slides are set large, and never say their heading twice.",
    "A picture site that does not answer no longer holds up a deck.",
    "The points of a bulleted slide can be laid out as cards, steps, columns and more.",
    "Words you changed take the colours and typeface of a new theme with the rest of the slide.",
    "The Assistant keeps the source numbers when it rewords a line.",
    "A report goes back to a section the AI did not answer for.",
  ]],
  ["24 December 2026", "A new look, and faster", [
    "The whole workspace, the chat and the editor were redesigned. Dark is the first look; light is in Settings.",
    "Every theme comes in light and in dark, and a deck moves between the two with one click.",
    "Covers and section slides stand on their theme's own colour.",
    "Another theme or layout no longer changes your speaker notes.",
    "Slides hold more facts from the research, and are no longer padded where there is only one.",
    "Pages open with a third of the download.",
    "Words that do not fit on a slide are kept and can be put back.",
    "The editor draws, crops, groups, finds and replaces, and has rulers and guides.",
  ]],
  ["23 December 2026", "One talk, not a pile of slides", [
    "A deck is planned as a talk first, so each slide follows from the one before, with its sources.",
    "Pictures in your own document are used on its slides.",
    "Any provider's key works, with all of its models to choose from.",
    "Save your own themes and layouts.",
    "A deck that stops halfway carries on where it was.",
  ]],
  ["22 December 2026", "Slides you can change", [
    "Slides are changed in the browser: text, shapes, charts, tables, layouts and themes.",
    "The Assistant proposes changes and you approve them.",
    "PowerPoint files can be brought in and go out fully editable.",
  ]],
];

export function News() {
  return (
    <FullShell eyebrow="Help" title="What's new" here="#/news" subtitle="The changes you would notice, newest first.">
      <div className="space-y-10">
        {NEWS.map(([day, title, items]) => (
          <Part key={title} title={title}>
            <p className="text-sm text-fg-faint">{day}</p>
            <ul className="list-disc space-y-2 pl-5">{items.map((t) => <li key={t}>{t}</li>)}</ul>
          </Part>
        ))}
      </div>
    </FullShell>
  );
}
