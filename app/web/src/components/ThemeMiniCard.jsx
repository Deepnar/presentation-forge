import { useState } from "react";
import { CheckIcon, Spinner } from "./ui.jsx";

// A theme as it will look: its cover and an ordinary slide, and its name. The
// one way a theme is shown, wherever one is chosen.
export default function ThemeMiniCard({ theme, selected = false, busy = false, note = null, onClick, disabled = false, className = "" }) {
  const p = theme.palette ?? {}, title = theme.surfaces?.title ?? {};
  const [failed, setFailed] = useState(false);
  return (
    <button type="button" role="radio" aria-checked={selected} data-theme-option={theme.name} disabled={disabled} onClick={() => onClick?.(theme.name)} title={theme.summary ?? theme.label}
      className={`theme-card lift group ${className}`}>
      <span className="thumb theme-thumb" style={{ background: title.bg ?? p.ink }}>
        {theme.thumb && !failed ? <img src={theme.thumb} alt="" loading="lazy" onError={() => setFailed(true)} /> : (
          <span aria-hidden="true" className="grid h-full grid-cols-2">
            <span className="flex flex-col justify-center gap-1.5 px-[8%]">
              <span className="truncate text-sm font-semibold leading-tight" style={{ color: title.ink ?? p.surface, fontFamily: `"${theme.fonts?.heading}", serif` }}>{theme.label}</span>
              <span className="h-0.5 w-8 rounded-full" style={{ background: title.accent ?? p.accent }} />
            </span>
            <span className="flex flex-col justify-center gap-1.5 px-[8%]" style={{ background: p.bg }}>
              <span className="h-1 w-3/5 rounded-full" style={{ background: p.ink }} />
              {[90, 75, 60].map((w) => <span key={w} className="h-[3px] rounded-full opacity-50" style={{ width: `${w}%`, background: p.ink_muted ?? p.ink }} />)}
            </span>
          </span>
        )}
      </span>
      <span className="mt-2 flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-left text-sm font-medium text-fg">{theme.label}</span>
        {note && <span className="shrink-0 text-ui text-fg-muted">{note}</span>}
        {busy ? <Spinner className="text-fg-muted" /> : selected && <span className="theme-check"><CheckIcon className="h-3 w-3" /></span>}
      </span>
    </button>
  );
}

// Arrows move between the cards of a group, as in any set of radios.
export function moveBetweenRadios(event) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!step || event.target.getAttribute("role") !== "radio") return;
  event.preventDefault();
  const all = [...event.currentTarget.querySelectorAll('[role="radio"]:not(:disabled)')];
  all[(all.indexOf(event.target) + step + all.length) % all.length]?.focus();
}
