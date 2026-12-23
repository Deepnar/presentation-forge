import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { LIMIT_STEPS, onLimitReached } from "../lib/budget.js";
import { TokenLimit } from "./TokenLimit.jsx";
import { ConfirmModal } from "./ui.jsx";

/** Asks what to do when the daily limit refuses a piece of work. */
export default function LimitDialog() {
  const [asked, setAsked] = useState(null);
  const [choice, setChoice] = useState("once");
  const [perDeck, setPerDeck] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const answer = useRef(null);

  useEffect(() => onLimitReached((budget) => new Promise((resolve) => {
    answer.current?.(null);
    answer.current = resolve;
    const needed = (budget.used ?? 0) + (budget.requested ?? 0);
    setChoice(LIMIT_STEPS.find((n) => n >= needed && n > (budget.limit ?? 0)) ?? "once");
    setError(""); setAsked(budget);
    api.cloud().then((r) => setPerDeck(r.budget?.typicalDeckEstimate ?? 0)).catch(() => {});
  })), []);

  const close = (value) => { setAsked(null); answer.current?.(value); answer.current = null; };
  async function go() {
    if (choice === "once") return close("once");
    setBusy(true); setError("");
    try { await api.cloudBudget(choice); close("raised"); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  if (!asked) return null;
  const n = (v) => Number(v ?? 0).toLocaleString();
  return (
    <ConfirmModal title="This goes past your daily limit" confirmLabel="Continue" busy={busy} error={error} onCancel={() => close(null)} onConfirm={go}
      body={`${n(asked.used)} of ${n(asked.limit)} tokens were used in the last 24 hours, and this may need ${n(asked.requested)} more. Nothing is lost: carry on now, or later.`}>
      <div className="mt-3" data-limit-dialog>
        <TokenLimit name="limit-dialog" value={choice} onChange={setChoice} perDeck={perDeck} disabled={busy}
          steps={LIMIT_STEPS.filter((step) => step > (asked.limit ?? 0))} once="Just this once, keep my limit" />
      </div>
    </ConfirmModal>
  );
}
