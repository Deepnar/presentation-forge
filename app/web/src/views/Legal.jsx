import { useEffect, useState } from "react";
import { api } from "../api.js";
import RetentionNotice from "../components/RetentionNotice.jsx";
import Footer from "../components/Footer.jsx";
import { CTA } from "../components/landing/parts.jsx";

export const REPO = "https://github.com/Deepnar/presentation-forge";

const PAGES = [
  ["Guide", "#/docs"],
  ["Install Forge", "#/install"],
  ["Questions", "#/faq"],
  ["Usage and limits", "#/usage"],
  ["Contact", "#/contact"],
  ["Privacy", "#/privacy"],
  ["Terms", "#/terms"],
  ["Accessibility", "#/accessibility"],
  ["What's new", "#/news"],
  ["Themes", "#/tour-themes"],
];

// The frame every help and legal page shares: an Anton title sized to fit a
// phone, a short list of the other pages, then the page itself.
export function FullShell({ eyebrow, title, here, subtitle, children }) {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] w-full flex-col bg-base">
      <div className="mx-auto w-full max-w-7xl flex-1 px-5 pb-24 pt-12 sm:px-8 sm:pt-16">
        <div className="max-w-4xl">
          <div className="font-mono text-[12px] uppercase tracking-[0.14em] text-ember-ink">{eyebrow}</div>
          <h1 className="mt-4 break-words font-display uppercase leading-[0.92] text-fg" style={{ fontSize: "clamp(2.4rem, 8vw, 5.5rem)" }}>{title}</h1>
          {subtitle && <p className="mt-5 max-w-2xl text-[18px] leading-relaxed text-fg-muted">{subtitle}</p>}
        </div>
        <div className="mt-14 grid gap-12 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-16">
          <aside className="hidden lg:block">
            <nav className="sticky top-24" aria-label="Help and legal pages">
              <ul className="space-y-1 border-l border-line">
                {PAGES.map(([label, href]) => {
                  const on = href === here;
                  return (
                    <li key={href}>
                      <a
                        href={href}
                        aria-current={on ? "page" : undefined}
                        className={`-ml-px block border-l-2 py-1.5 pl-4 text-[15px] transition-colors ${on ? "border-ember font-medium text-fg" : "border-transparent text-fg-muted hover:text-fg"}`}
                      >
                        {label}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </aside>
          <article className="min-w-0 max-w-3xl text-[16px] leading-relaxed text-fg">{children}</article>
        </div>
      </div>
      <Footer />
    </div>
  );
}

// One part of a page: a numbered label, a heading, then its text.
export function Part({ n, id, title, children }) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line pt-8 first:border-t-0 first:pt-0">
      {n && <div className="font-mono text-[12px] uppercase tracking-[0.14em] text-fg-faint">{String(n).padStart(2, "0")}</div>}
      <h2 className="mt-2 text-[22px] font-medium tracking-tight text-fg sm:text-[24px]">{title}</h2>
      <div className="mt-3 space-y-3 text-fg-muted [&_strong]:font-medium [&_strong]:text-fg">{children}</div>
    </section>
  );
}

function Cards({ items, cols = "sm:grid-cols-2" }) {
  return (
    <div className={`mt-4 grid gap-3 ${cols}`}>
      {items.map(([head, body]) => (
        <div key={head} className="rounded-2xl border border-line bg-panel p-5">
          <div className="text-[16px] font-medium text-fg">{head}</div>
          <div className="mt-1.5 text-[15px] leading-relaxed text-fg-muted">{body}</div>
        </div>
      ))}
    </div>
  );
}

export const link = "text-ember-ink underline decoration-1 underline-offset-2 hover:decoration-2";

export function Privacy() {
  return (
    <FullShell
      eyebrow="Legal"
      title="Privacy"
      here="#/privacy"
      subtitle="What Forge keeps, what it sends to an AI model, who can see what, and how to remove it."
    >
      <div className="space-y-10">
        <Cards
          cols="sm:grid-cols-3"
          items={[
            ["Your work is yours", "Your presentations, files and sources belong to your account. Nothing is copied into anyone else's."],
            ["Not sold, not trained on", "Forge does not sell your content or use it to train a model."],
            ["Sent only when needed", "An AI model sees only what a request you made needs, and nothing else."],
          ]}
        />
        <Part n={1} title="What Forge keeps">
          <Cards
            items={[
              ["Your account", "Your email and name, and a password hash or your Google sign-in. Session tokens keep you signed in."],
              ["Your work", "Presentations and their history, files you add, the sources gathered for them, reports, speaker scripts and Assistant conversations."],
              ["Your API key", "If you connect an AI provider, its key is stored encrypted, sent to that provider and nobody else, and used only for your own requests. If you name a service by its address, the address is kept too."],
              ["Names you type in a briefing", "The team, guide and course of your last deck, so you need not type them again. They go with your account."],
              ["Usage counts", "How many requests, slides and tokens you used, for the limits. Counts only, not content."],
            ]}
          />
        </Part>
        <Part n={2} title="What goes to an AI model">
          <p>
            <strong>When you create a deck</strong>, the model receives your topic, your answers to the
            briefing questions, the research notes gathered for it and the outline you approved.
            Research searches the web for your topic through this install's search service.
            It passes the words searched for, and not who you are, to search companies such as Google, Bing, Brave or Tavily.
          </p>
          <p>
            <strong>When you use the Assistant</strong>, it receives your request, the slides it is
            working on, and any project file it opens to answer you.
          </p>
          <p>
            <strong>With your own key</strong> these go to your AI provider, under its privacy policy
            and terms; read them before you connect it. The person running this install does not
            control what a provider keeps or trains on. <strong>Without one</strong>, they go to the
            model this install runs itself, if it has one.
          </p>
        </Part>
        <Part n={3} title="Who can see what">
          <p>
            The person who runs this install can see, in its admin pages, the email of each account,
            usage counts, and the title and owner of each presentation. Other people using the same
            install cannot see your work.
          </p>
        </Part>
        <Part n={4} title="Removing your data">
          <p>
            <strong>A presentation</strong>: open your workspace and choose Delete… on it.
          </p>
          <p>
            <strong>Your API key</strong>: open your profile (your name at the foot of the sidebar)
            and choose Disconnect under Your AI connection.
          </p>
          <p>
            <strong>Your account</strong>: ask the person who runs this install to delete it.
            That removes the account and everything in it: presentations, files, sources,
            conversations, your key and your usage counts.
          </p>
          <RetentionNotice />
        </Part>
        <Part n={5} title="Questions">
          <p>
            See <a href="#/contact" className={link}>Contact</a>.
          </p>
        </Part>
      </div>
    </FullShell>
  );
}

export function Terms() {
  return (
    <FullShell
      eyebrow="Legal"
      title="Terms"
      here="#/terms"
      subtitle="Short and plain: what you can expect from Forge, and what Forge expects from you."
    >
      <div className="space-y-10">
        <Part n={1} title="Your work, your responsibility">
          <p>
            You own what you make here and you are responsible for how you use it. AI writing can be
            wrong: check facts and figures against their sources before you present or submit.
          </p>
        </Part>
        <Part n={2} title="Fair use">
          <Cards
            items={[
              ["Lawful content", "No illegal, infringing or non-consensual material, in topics or in files you add."],
              ["Share what is shared", "No scripted or bulk generation that slows this install down for everybody else."],
              ["Your institution's rules", "Follow them on templates, branding and the use of AI in submitted work."],
              ["No scraping", "Use research for making decks, not for harvesting the search service."],
            ]}
          />
        </Part>
        <Part n={3} title="Your own key">
          <p>
            Forge sells no AI model. You connect a provider with your own API key, and that provider
            bills you directly, at their prices. Forge's token counts and its daily limit are estimates to protect you, not an
            invoice; the provider's records decide what you owe. Set a spending cap with your
            provider as the final backstop, and disconnect the key to stop all requests on it. An install
            that offers a model of its own sets its own limits; see{" "}
            <a href="#/usage" className={link}>Usage and limits</a>.
          </p>
          <p>
            <strong>How many tokens a deck uses cannot be known in advance.</strong> Research,
            retries, longer decks and the provider's own counting all change it, and a deck can
            use more than Forge estimated. Forge is not responsible for what a provider charges.
          </p>
        </Part>
        <Part n={4} title="Running Forge yourself">
          <p>
            You can download Forge and run it on your own computer or server, with a local AI
            model or your own API key. On your own install, everything it uses is yours to
            manage: model usage and its cost, your hardware, your data, your backups, and who
            you let sign in.
          </p>
          <p>
            Forge has no view of or control over a self-hosted install, and takes no
            responsibility for its token use, its bills or its running costs. The same applies
            when Forge is used as a plugin inside another assistant: that assistant's model, and
            its terms, do the writing.
          </p>
        </Part>
        <Part n={5} title="No warranty">
          <p>
            Forge is provided as it is, without warranty. Slides can contain mistakes; the final
            check is yours.
          </p>
        </Part>
        <Part n={6} title="The code">
          <p>
            Forge's code is open source under the MIT licence, on{" "}
            <a href={REPO} target="_blank" rel="noreferrer" className={link}>GitHub</a>.
          </p>
        </Part>
      </div>
    </FullShell>
  );
}

export function Contact() {
  const ways = [
    ["Report a problem or an idea", "Open an issue on GitHub. It is tracked and searchable, and the quickest way to get something fixed.", `${REPO}/issues/new`, "Open an issue"],
    ["Access, limits or your account", "Ask the person who runs your Forge install. They can delete an account and set the limits of a shared model, if there is one.", null, null],
    ["How to do something", "The guide covers making a deck, editing it, the Assistant and exporting.", "#/docs", "Read the guide"],
  ];
  return (
    <FullShell eyebrow="Help" title="Contact" here="#/contact" subtitle="Who to ask, depending on what you need.">
      <div className="grid gap-4">
        {ways.map(([head, body, href, action]) => (
          <div key={head} className="flex flex-col gap-4 rounded-2xl border border-line bg-panel p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-md">
              <div className="text-[18px] font-medium text-fg">{head}</div>
              <p className="mt-1.5 text-[15px] leading-relaxed text-fg-muted">{body}</p>
            </div>
            {href && (
              <a
                href={href}
                {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                className="press inline-flex shrink-0 items-center justify-center rounded-pill border border-line-strong bg-panel px-5 py-2.5 text-[14px] font-medium text-fg transition-colors hover:bg-hover"
              >
                {action}
              </a>
            )}
          </div>
        ))}
      </div>
    </FullShell>
  );
}

const GUIDE = [
  ["start", "Start a deck", <>
    <p>Open a <strong>new chat</strong>. There are three ways in:</p>
    <Cards items={[
      ["With AI", "Say what it is about in your own words and add any files you have. Forge asks only for what is missing."],
      ["From a layout or blank", "Choose a layout by its picture, or take an empty slide, and build it yourself."],
      ["From a PowerPoint", "Bring in a .pptx; its slides open in the editor, ready to change."],
    ]} cols="sm:grid-cols-3" />
    <p>
      To change slides you already have, choose them under <strong>Project</strong> below the box. A{" "}
      <strong>chat</strong> is where you talk it over; a <strong>project</strong> is the presentation itself.
    </p>
  </>],
  ["plan", "Approve the plan", <>
    <p>
      An AI-made deck starts as an outline. Reorder it, retitle slides, or change what kind of slide
      a point should be. <strong>Nothing is written until you approve it</strong>, so changing your
      mind here costs nothing.
    </p>
  </>],
  ["edit", "Edit it like any slide", <>
    <p>
      Double-click any text to change it. Add shapes, charts, tables, icons and pictures from{" "}
      <strong>Elements</strong>. <strong>Layout</strong> offers other arrangements of the same slide.
    </p>
    <p>
      Pick a <strong>theme</strong> and the whole deck is laid out again around what you wrote.
      Your own edits are kept through every change of theme. To match a house style, use a
      PowerPoint's colours and fonts through <strong>Design → Use a PowerPoint's look</strong>.
    </p>
  </>],
  ["assistant", "Ask the Assistant", <>
    <p>
      The Assistant can rewrite a slide, add slides, or change a layout. Select some text and{" "}
      <strong>Rewrite</strong> makes it shorter, simpler or another language. It <strong>proposes</strong>;
      you see the change and approve it before anything moves. Add files to the project and it can
      read them while it works.
    </p>
  </>],
  ["documents", "The report and the speaker script", <>
    <p>
      Under <strong>Report</strong> and <strong>Speakers</strong> in the editor, write a <strong>report</strong> that matches the deck section by section,
      and a <strong>speaker script</strong> with what to say on each slide. Both download as .docx.
    </p>
  </>],
  ["export", "Export and history", <>
    <p>
      <strong>Export</strong> gives a native PowerPoint: every text box, chart and table stays
      editable. Every save is kept in <strong>Version history</strong>, so you can go back to any earlier
      version.
    </p>
  </>],
];

export function Docs() {
  return (
    <FullShell
      eyebrow="Help"
      title="Guide"
      here="#/docs"
      subtitle="From a topic to a finished deck, its report and its speaker script."
    >
      <nav aria-label="On this page" className="mb-10 flex flex-wrap gap-2">
        {GUIDE.map(([id, title]) => (
          <a key={id} href={`#/docs`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
            className="rounded-pill border border-line bg-panel px-3.5 py-1.5 text-[14px] text-fg-muted transition-colors hover:border-line-strong hover:text-fg">
            {title}
          </a>
        ))}
      </nav>
      <div className="space-y-10">
        {GUIDE.map(([id, title, body], i) => <Part key={id} n={i + 1} id={id} title={title}>{body}</Part>)}
        <Part title="For developers">
          <p>
            How Forge is built, how to run it yourself and its API are in the{" "}
            <a href={REPO} target="_blank" rel="noreferrer" className={link}>README on GitHub</a>.
          </p>
        </Part>
      </div>
    </FullShell>
  );
}

// A limit as a meter: how much of it is used, in words and as a bar.
function Meter({ label, used, cap, unit }) {
  const open = cap == null || !Number.isFinite(cap);
  const pct = open ? 0 : Math.min(100, Math.round((used / Math.max(1, cap)) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] text-fg">{label}</span>
        <span className="text-[14px] tabular-nums text-fg-muted">
          {used == null ? (open ? "No limit" : `${cap.toLocaleString()} ${unit}`) : open ? `${used.toLocaleString()} ${unit}, no limit` : `${used.toLocaleString()} of ${cap.toLocaleString()} ${unit}`}
        </span>
      </div>
      {used != null && !open && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-sunken">
          <div className={`h-full rounded-full ${pct >= 90 ? "bg-danger" : "bg-ember"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

export function Usage() {
  const [mine, setMine] = useState(null);
  const [limits, setLimits] = useState(null);
  const [state, setState] = useState("loading");
  const [shared, setShared] = useState(false), [own, setOwn] = useState(null);
  useEffect(() => {
    api.autoStatus().then(({ auto }) => setShared(Boolean(auto?.configured) && auto.kind !== "local")).catch(() => {});
    api.cloud().then((r) => setOwn(r.budget ?? null)).catch(() => {});
  }, []);
  useEffect(() => {
    let live = true;
    api.autoUsage()
      .then((r) => { if (!live) return; setMine(r); setLimits(r.limits); setState("mine"); })
      .catch(() => {
        fetch("/api/auto/status").then((r) => r.json())
          .then((j) => { if (live) { setLimits(j.limits ?? null); setState(j.limits ? "public" : "failed"); } })
          .catch(() => { if (live) setState("failed"); });
      });
    return () => { live = false; };
  }, []);

  const u = mine?.usage;
  const hours = limits?.windowHours;
  const resets = (iso) => (iso ? new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }) : null);

  return (
    <FullShell
      eyebrow="Help"
      title="Usage and limits"
      here="#/usage"
      subtitle={shared ? "This install offers an AI model of its own, free within the limits below. With your own API key your provider bills you, and these limits do not apply." : "What you have used, and the limit you set for yourself."}
    >
      {state === "loading" && <div className="h-48 rounded-2xl skeleton" />}
      {state === "failed" && <p className="text-fg-muted">The limits could not be loaded. Try again in a moment.</p>}
      {!shared && state !== "loading" && (
        <div className="space-y-6">
          {own && <div className="rounded-2xl border border-line bg-panel p-6"><Meter label="Tokens on your own key, last 24 hours" used={own.tokens} cap={own.limit} unit="tokens" /></div>}
          <p className="text-[15px] text-fg-muted">
            Forge has no limits of its own here. Work on your own key counts against the daily limit you
            chose, which you can change in your account; a model on your own computer is not counted at all.
          </p>
        </div>
      )}
      {shared && (state === "mine" || state === "public") && limits && (
        <div className="space-y-6">
          {state === "public" && (
            <p className="rounded-2xl border border-line bg-panel p-5 text-[15px] text-fg-muted">
              These are the limits for each account. Sign in to see how much of yours you have used.
            </p>
          )}
          {mine?.trial && (
            <div className="rounded-2xl border border-line bg-panel p-6">
              <div className="text-[18px] font-medium text-fg">{mine.planLabel ?? "Free"} trial</div>
              <p className="mt-1 text-[14px] text-fg-muted">
                {mine.trial.remaining > 0 ? "A fixed amount that does not reset." : "Used up. Connect your own key to keep going."}
              </p>
              <div className="mt-4"><Meter label="Tokens" used={mine.trial.spent} cap={mine.trial.cap} unit="tokens" /></div>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-line bg-panel p-6">
              <div className="text-[18px] font-medium text-fg">{hours ? `Every ${hours} hour${hours === 1 ? "" : "s"}` : "Short window"}</div>
              {u?.resets?.window && <p className="mt-1 text-[14px] text-fg-muted">Oldest use drops off by {resets(u.resets.window)}.</p>}
              <div className="mt-5 space-y-4">
                <Meter label="Requests" used={u?.window.requests ?? null} cap={limits.windowRequests} unit="requests" />
                <Meter label="Slides" used={u?.window.slides ?? null} cap={limits.windowSlides} unit="slides" />
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-panel p-6">
              <div className="text-[18px] font-medium text-fg">Every 7 days</div>
              {u?.resets?.weekly && <p className="mt-1 text-[14px] text-fg-muted">Oldest use drops off by {resets(u.resets.weekly)}.</p>}
              <div className="mt-5 space-y-4">
                <Meter label="Requests" used={u?.week.requests ?? null} cap={limits.weeklyRequests} unit="requests" />
                <Meter label="Slides" used={u?.week.slides ?? null} cap={limits.weeklySlides} unit="slides" />
                <Meter label="Tokens" used={u?.week.tokens ?? null} cap={limits.weeklyTokens} unit="tokens" />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-3 rounded-2xl border border-line bg-panel p-6">
            <div className="text-[18px] font-medium text-fg">Largest deck on the shared model</div>
            <div className="font-display text-[36px] uppercase leading-none text-fg">{limits.maxSlidesPerDeck ?? "—"} slides</div>
          </div>
          <p className="text-[15px] text-fg-muted">
            The windows slide: each use counts until it is that old, then drops off on its own.
            Requests on your own key are not counted here; their daily limit is in your account.
          </p>
          {state === "public" && <CTA onClick={() => { window.location.hash = "#/projects"; }}>Sign in</CTA>}
        </div>
      )}
    </FullShell>
  );
}
