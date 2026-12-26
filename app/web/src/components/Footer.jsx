import { BrandLockup, FORGE_PATH } from "./Brand.jsx";

const REPO = "https://github.com/Deepnar/presentation-forge";
const COLUMNS = [
  { title: "Product", links: [["How it works", "#/home"], ["Themes", "#/tour-themes"], ["Your workspace", "#/projects"]] },
  { title: "Help", links: [["Guide", "#/docs"], ["Questions", "#/faq"], ["Usage and limits", "#/usage"], ["Contact", "#/contact"]] },
  { title: "Legal", links: [["Privacy", "#/privacy"], ["Terms", "#/terms"], ["Accessibility", "#/accessibility"]] },
  { title: "Open source", links: [["Install Forge", "#/install"], ["What's new", "#/news"], ["Source on GitHub", REPO], ["Report a problem", `${REPO}/issues/new`]] },
];

// The forge floor: charcoal in both modes, the brand at the top and a
// FORGE as wide as the page at the bottom, glowing where it meets the floor.
export default function Footer() {
  return (
    <footer data-theme="dark" className="relative w-full overflow-hidden border-t border-line bg-base text-fg">
      <div className="mx-auto max-w-7xl px-5 pt-16 sm:px-8 sm:pt-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]">
          <div>
            <a href="#/home" className="inline-flex" aria-label="Presentation Forge home">
              <BrandLockup markClass="h-10 w-10" wordClass="h-[21px]" />
            </a>
            <p className="mt-5 max-w-xs text-[15px] leading-relaxed text-fg-muted">
              Bring a topic; leave with a deck, its report and a speaker script, every slide yours
              to edit.
            </p>
          </div>
          <nav className="grid grid-cols-2 gap-8 sm:grid-cols-4" aria-label="Footer">
            {COLUMNS.map((c) => (
              <div key={c.title}>
                <div className="font-mono text-[12px] uppercase tracking-[0.14em] text-fg-faint">{c.title}</div>
                <ul className="mt-4 space-y-2.5">
                  {c.links.map(([label, href]) => (
                    <li key={label}>
                      <a
                        href={href}
                        {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                        className="text-[15px] text-fg-muted transition-colors hover:text-ember-ink"
                      >
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-16 flex flex-col gap-2 border-t border-line pt-6 text-[13px] text-fg-faint sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} Presentation Forge</span>
          <span>Code under the MIT licence</span>
        </div>
      </div>

      <svg aria-hidden="true" viewBox="0 0 238 86" className="mt-10 block w-full translate-y-[14%] px-3 sm:px-6" preserveAspectRatio="xMidYMax meet">
        <defs>
          <linearGradient id="footer-heat" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--color-raised)" }} />
            <stop offset="0.55" style={{ stopColor: "var(--color-raised)" }} />
            <stop offset="0.82" style={{ stopColor: "#7A2D16" }} />
            <stop offset="1" style={{ stopColor: "var(--color-ember)" }} />
          </linearGradient>
        </defs>
        <path d={FORGE_PATH} fill="url(#footer-heat)" />
      </svg>
    </footer>
  );
}
