// Puts a text on the clipboard and says whether it worked, to the eye and to
// a screen reader in one place.
import { useEffect, useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "./icons.jsx";

const SHOWN_MS = 2000;
// The same message twice in a row is not read aloud twice, unless it differs.
let last = "";
const fresh = (message) => { const said = message === last ? `${message}\u00a0` : message; last = said; return said; };

// A copy of Forge opened by its address on a home network has no clipboard
// of the newer kind: browsers give that to https and localhost only.
function olderCopy(text) {
  const before = document.activeElement, field = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  // Beside the button: a dialog keeps the focus from everything outside it.
  (before?.closest("dialog") ?? document.body).append(field);
  field.select();
  try { return document.execCommand("copy"); } finally { field.remove(); before?.focus({ preventScroll: true }); }
}

/** `what` names the text for somebody who cannot see what stands beside the button. */
export default function CopyButton({ text, what, className = "" }) {
  const [state, setState] = useState(null), timer = useRef(0); // { good, message }
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    let good = true;
    try { await navigator.clipboard.writeText(text); } catch { good = olderCopy(text); }
    clearTimeout(timer.current);
    setState({ good, message: fresh(good ? "Copied" : "Copy failed") });
    timer.current = setTimeout(() => setState(null), SHOWN_MS);
  }
  const Icon = state?.good ? CheckIcon : CopyIcon;
  return (
    <span className={`relative inline-flex flex-none ${className}`}>
      <button type="button" data-copy aria-label={`Copy ${what}`} title={`Copy ${what}`} onClick={copy} className="press grid h-9 w-9 place-items-center rounded-md text-fg-muted transition-colors hover:bg-hover hover:text-fg"><Icon className="h-[18px] w-[18px]" /></button>
      <span role="status" className={`pointer-events-none absolute right-0 top-full z-10 mt-1 whitespace-nowrap rounded-md px-2 py-1 text-ui font-medium transition-opacity ${state ? "bg-fg text-panel opacity-100" : "opacity-0"}`}>{state?.message ?? ""}</span>
    </span>
  );
}
