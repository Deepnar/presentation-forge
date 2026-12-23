import { useState } from "react";
import { LIMIT_STEPS, decksIn } from "../lib/budget.js";
import { inputCls } from "./ui.jsx";

const MIN = 10_000, MAX = 5_000_000;

/** A daily limit picked, not typed; any other amount is still possible. */
export function TokenLimit({ value, onChange, perDeck, steps = LIMIT_STEPS, disabled = false, once = null, name = "token-limit" }) {
  const [own, setOwn] = useState(value !== "once" && !steps.includes(value));
  const [typed, setTyped] = useState(value === "once" ? "" : String(value));
  const ownAmount = Number(typed), fits = ownAmount >= MIN && ownAmount <= MAX;
  // Taken once it is finished: half a number is a different limit.
  const take = () => { if (fits && ownAmount !== value) onChange(ownAmount); };
  const row = (key, checked, pick, title, note) => (
    <label key={key} data-limit={key} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[14px] ${checked ? "border-ember bg-panel" : "border-line hover:border-line-strong"}`}>
      <input type="radio" name={name} checked={checked} disabled={disabled} onChange={pick} className="h-4 w-4 accent-[var(--color-ember)]" />
      <span className="tabular-nums text-fg">{title}</span>
      {note && <span className="ml-auto text-right text-[13px] text-fg-muted">{note}</span>}
    </label>
  );
  return (
    <div role="radiogroup" aria-label="Daily limit" className="grid gap-2">
      {once && row("once", value === "once", () => { setOwn(false); onChange("once"); }, once)}
      {steps.map((n) => row(n, !own && value === n, () => { setOwn(false); onChange(n); }, `${n.toLocaleString()} tokens`, decksIn(n, perDeck)))}
      {row("own", own, () => { setOwn(true); if (value === "once") onChange(steps.at(-1) ?? MAX); setTyped(String(value === "once" ? steps.at(-1) ?? MAX : value)); }, "Another amount")}
      {own && (
        <div>
          <input type="number" min={MIN} max={MAX} step="10000" aria-label="Tokens a day" data-limit-own value={typed}
            onChange={(e) => setTyped(e.target.value)} onBlur={take} onKeyDown={(e) => { if (e.key === "Enter") take(); }} className={`${inputCls} tabular-nums`} />
          {!fits && <p className="mt-1 text-[13px] text-fg-muted">Between {MIN.toLocaleString()} and {MAX.toLocaleString()} tokens.</p>}
        </div>
      )}
    </div>
  );
}
