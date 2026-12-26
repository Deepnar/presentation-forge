import { useEffect, useRef, useId, useState, useLayoutEffect } from "react";
import { CheckIcon, CloseIcon, SearchIcon } from "./icons.jsx";

// Every part a screen is built from. The rules behind them are in
// docs/history/workspace-redesign.md.

const SIZES = {
  sm: "h-8 px-3 text-ui",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-body",
};
const VARIANTS = {
  // The screen's one main action, in the brand's colour.
  // Disabled, it turns flat grey: ember faded to 40% reads as a muddy
  // brown that still looks pressable.
  primary: "bg-ember text-on-ember hover:bg-ember-hi active:bg-ember disabled:bg-sunken disabled:text-fg-faint",
  // A strong action that repeats, or sits beside the ember one.
  ink: "bg-accent text-on-accent hover:bg-accent-hi disabled:bg-sunken disabled:text-fg-faint",
  outline: "border border-line-strong bg-panel text-fg hover:bg-hover disabled:opacity-45",
  ghost: "text-fg-muted hover:bg-hover hover:text-fg disabled:opacity-45",
  danger: "bg-danger text-on-danger hover:opacity-90 disabled:opacity-45",
};

export function Button({ variant = "ghost", size = "md", type = "button", loading = false, disabled = false, className = "", children, ...props }) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={`press tap inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none ${SIZES[size]} ${VARIANTS[variant]} ${className}`} {...props}>
      {loading && <Spinner />}
      {children}
    </button>
  );
}

// A button that is only a picture: its name is its tooltip and what a screen
// reader says. `on` marks one that stays pressed.
export function IconButton({ label, icon: Icon, size = "md", on, className = "", children, ...props }) {
  const box = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={on === undefined ? undefined : on}
      className={`press tap grid shrink-0 place-items-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-40 ${box} ${on ? "bg-hover text-fg" : "text-fg-muted hover:bg-hover hover:text-fg"} ${className}`} {...props}>
      {Icon ? <Icon className={size === "sm" ? "h-4 w-4" : "h-[18px] w-[18px]"} aria-hidden="true" /> : children}
    </button>
  );
}

// One of a few, all in view. Radios to a keyboard: one stop, arrows choose.
export function Segmented({ label, value, options, onChange, size = "md", className = "", disabled = false }) {
  const root = useRef(null);
  function onKey(event) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const at = options.findIndex((o) => o.value === value), to = (at + step + options.length) % options.length;
    onChange(options[to].value);
    root.current.querySelectorAll('[role="radio"]')[to]?.focus();
  }
  return (
    <div ref={root} role="radiogroup" aria-label={label} onKeyDown={onKey} className={`inline-flex max-w-full gap-1 overflow-x-auto rounded-md bg-sunken p-1 ${className}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} disabled={disabled || o.disabled} title={o.hint} onClick={() => onChange(o.value)}
            className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[7px] font-medium transition-colors disabled:opacity-45 ${size === "sm" ? "h-7 px-2.5 text-ui" : "h-8 px-3.5 text-sm"} ${on ? "bg-panel text-fg shadow-[var(--shadow-card)]" : "text-fg-muted hover:text-fg"}`}>
            {o.icon}{o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled = false }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={`tap relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-45 ${checked ? "bg-ember" : "bg-line-strong"}`}>
      <span aria-hidden="true" className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-[var(--dur-fast)] ${checked ? "translate-x-4" : ""}`} />
    </button>
  );
}

export function Panel({ className = "", ...props }) {
  return <div className={`rounded-card border border-line bg-panel ${className}`} {...props} />;
}

// A part of a side panel: its name, and what can be done with it.
export function PanelSection({ title, action = null, children, className = "", ...props }) {
  return (
    <section className={`space-y-3 ${className}`} {...props}>
      <div className="flex min-h-8 items-center justify-between gap-2"><h3 className="text-sm font-semibold text-fg">{title}</h3>{action}</div>
      {children}
    </section>
  );
}

/** Seconds since this first showed, in words, once there is something to say. */
export function Elapsed({ after = 3 }) {
  const [s, setS] = useState(0);
  useEffect(() => { const from = Date.now(), t = setInterval(() => setS(Math.round((Date.now() - from) / 1000)), 1000); return () => clearInterval(t); }, []);
  if (s < after) return null;
  return <span data-elapsed aria-hidden="true" className="flex-none text-ui tabular-nums text-fg-faint">{s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`}</span>;
}

// Work under way in a panel: what it is on, moving, and a way to stop it.
export function Working({ children, onStop = null }) {
  return (
    <div role="status" className="working arrive">
      <span key={String(children)} className="arrive min-w-0 flex-1 text-sm text-fg">{children}</span>
      <Elapsed />
      {onStop && <Button size="sm" onClick={onStop}>Stop</Button>}
    </div>
  );
}

// A short fact about the thing beside it.
export function Badge({ tone = "plain", className = "", ...props }) {
  const tones = { plain: "bg-sunken text-fg-muted", good: "bg-success/10 text-success", warn: "bg-amber/10 text-amber", bad: "bg-danger/10 text-danger" };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-caption font-medium ${tones[tone]} ${className}`} {...props} />;
}

export const inputCls =
  "h-10 w-full rounded-md border border-line-strong bg-field px-3 text-sm text-fg outline-none transition-colors placeholder:text-fg-faint hover:border-fg-faint disabled:opacity-60";

export function Field({ label, hint, value, onChange, placeholder, className = "", ...props }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-ui font-medium text-fg-muted">{label}</span>
      <input value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls} {...props} />
      {hint && <span className="mt-1 block text-ui text-fg-faint">{hint}</span>}
    </label>
  );
}

// The browser's own list, in the shape of every other field.
export function Select({ label, value, onChange, options = null, children, className = "", selectClassName = "", ...props }) {
  const field = (
    <span className="relative block">
      <select aria-label={typeof label === "string" ? label : undefined} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className={`${inputCls} appearance-none truncate pr-9 ${selectClassName}`} {...props}>
        {options ? options.map((o) => <option key={String(o.value)} value={o.value ?? ""}>{o.label}</option>) : children}
      </select>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </span>
  );
  return <span className={`block ${className}`}>{field}</span>;
}

export function SearchField({ value, onChange, label, placeholder = "Search", className = "", inputRef = null, ...props }) {
  return (
    <span className={`relative block ${className}`}>
      <SearchIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-faint" />
      <input ref={inputRef} type="search" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder} className={`${inputCls} pl-9`} {...props} />
    </span>
  );
}

// Every page: one width, one left edge, its name on the left and what can be
// done on the right. Nothing under the name.
export function Page({ title, actions = null, back = null, children, className = "", titleHidden = false }) {
  return (
    <div className={`mx-auto w-full max-w-[76rem] px-4 pb-16 pt-6 sm:px-8 sm:pt-10 ${className}`}>
      {(title || actions) && (
        <header className={titleHidden ? "sr-only" : "mb-6 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-3 sm:mb-8"}>
          {back}
          <h1 className="min-w-0 flex-1 text-heading font-semibold leading-tight tracking-[-0.02em] text-fg">{title}</h1>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}

// A place where something is on its way, in the shape it will have.
export function Skeleton({ className = "" }) {
  return <span aria-hidden="true" className={`skeleton block rounded-md ${className}`} />;
}
export function Loading({ label = "Loading", children }) {
  return <div role="status" aria-label={label} className="fade-late">{children}</div>;
}
export function PageSkeleton() {
  return (
    <Loading>
      <div className="mx-auto w-full max-w-[76rem] px-4 pt-6 sm:px-8 sm:pt-10">
        <Skeleton className="mb-8 h-9 w-52" />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-7">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="aspect-video w-full" />)}
        </div>
      </div>
    </Loading>
  );
}

export function Empty({ title, hint, action }) {
  return (
    <div className="empty-state">
      <p className="text-title font-medium text-fg">{title}</p>
      {hint && <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-fg-muted">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Spinner({ className = "" }) {
  return (
    <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 animate-spin ${className}`} aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M8 1.5A6.5 6.5 0 0 1 14.5 8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

// Something short that a control did, said once and gone.
export function Toast({ children, onClose, action = null }) {
  return (
    <div className="toast-in fixed inset-x-4 bottom-20 z-50 mx-auto flex w-fit max-w-full items-center gap-2 rounded-card border border-line-strong bg-panel py-2 pl-4 pr-2 shadow-[var(--shadow-float)] md:bottom-6">
      <span role="status" className="min-w-0 text-sm text-fg">{children}</span>
      {action}
      <IconButton size="sm" label="Dismiss" icon={CloseIcon} onClick={onClose} />
    </div>
  );
}

// A window over the page. The browser keeps focus inside, closes it on Escape
// and gives focus back.
export function Dialog({ title, onClose, children, footer = null, width = "34rem", tall = false, bare = false, ...props }) {
  const node = useRef(null), id = useId(), pressed = useRef(false);
  // Closed before it leaves the page, or focus is lost instead of given back.
  useLayoutEffect(() => { const d = node.current; d.showModal(); return () => { if (d.open) d.close(); }; }, []);
  // The browser may close it without asking first (Escape, when nothing was
  // pressed since it opened). The page has to hear of that, or it holds on to
  // a window nobody can see.
  const shut = (event) => { if (event.target === node.current && !node.current.open) onClose(); };
  const outside = (event) => {
    const r = node.current.getBoundingClientRect();
    return event.target === node.current && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom);
  };
  return (
    <dialog ref={node} aria-labelledby={id} className={`dialog ${tall ? "dialog-tall" : ""}`} style={{ "--dialog-width": width }}
      onCancel={(event) => { if (event.target === node.current) { event.preventDefault(); onClose(); } }} onClose={shut}
      onPointerDown={(event) => { pressed.current = outside(event); }} onPointerUp={(event) => { if (pressed.current && outside(event)) onClose(); }} {...props}>
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-line py-3 pl-6 pr-3">
          <h2 id={id} className="min-w-0 flex-1 truncate text-title font-semibold text-fg">{title}</h2>
          <IconButton label={`Close ${String(title).toLowerCase()}`} icon={CloseIcon} onClick={onClose} />
        </header>
        <div className={`min-h-0 flex-1 ${bare ? "flex" : "overflow-y-auto overscroll-contain p-6"}`}>{children}</div>
        {footer && <footer className="dialog-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

export function useCopied(delay = 1600) {
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), delay); return () => clearTimeout(t); }, [copied, delay]);
  return [copied, () => setCopied(true)];
}
export { CheckIcon };

export function ConfirmModal({ title, body, children = null, confirmLabel = "Confirm", danger, onCancel, onConfirm, busy = false, error }) {
  const dialog = useRef(null), failure = useRef(null), titleId = useId(), bodyId = useId();
  const latest = useRef({ busy, onCancel }); latest.current = { busy, onCancel };
  useEffect(() => {
    const root = dialog.current, previous = document.activeElement;
    const focus = () => (root.querySelector('button:not(:disabled)') ?? root).focus();
    const contain = event => { if (root.isConnected && !root.contains(event.target)) focus(); };
    const onKey = event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!latest.current.busy) latest.current.onCancel(); return; }
      if (event.key !== 'Tab') return;
      const buttons = [...root.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href]')], first = buttons[0], last = buttons.at(-1);
      if (!first) { event.preventDefault(); root.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === root)) { event.preventDefault(); first.focus(); }
    };
    if (!root.contains(document.activeElement) || document.activeElement.disabled) focus();
    document.addEventListener('focusin', contain); document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('focusin', contain); document.removeEventListener('keydown', onKey, true);
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    const root = dialog.current;
    if (!root.contains(document.activeElement) || document.activeElement.disabled) (root.querySelector('button:not(:disabled)') ?? root).focus();
  }, [busy]);
  useEffect(() => { if (error) failure.current?.focus(); }, [error]);
  return (
    <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay)] p-4" onClick={() => { if (!busy) onCancel(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={body ? bodyId : undefined} aria-busy={busy} tabIndex={-1}
        className="max-h-full w-full max-w-sm overflow-y-auto rounded-card border border-line bg-panel p-6 shadow-[var(--shadow-float)]" onClick={event => event.stopPropagation()}>
        <h2 id={titleId} className="text-title font-semibold text-fg">{title}</h2>
        {body && <p id={bodyId} className="mt-2 text-sm leading-relaxed text-fg-muted">{body}</p>}
        {children}
        {error && <p ref={failure} role="alert" tabIndex={-1} className="mt-3 rounded-md bg-danger/10 p-3 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant={danger ? "danger" : "ink"} onClick={onConfirm} disabled={busy}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}
