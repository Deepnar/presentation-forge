import { useEffect, useRef } from "react";
import { useEditorHandoff } from "../lib/useEditorHandoff.js";
import { Button, Spinner } from "./ui.jsx";

export function HandoffError({ state, children = null }) {
  const node = useRef(null);
  useEffect(() => { node.current?.focus(); }, [state]);
  return (
    <div ref={node} role="alert" tabIndex={-1} className="rounded-lg border border-line bg-panel p-3 text-sm text-fg outline-offset-2">
      <p>{state.message}</p>
      {state.details?.length > 0 && <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto break-words pl-5 text-xs">{state.details.map((detail, i) => <li key={i}>{detail}</li>)}</ul>}
      {state.status === "expired" ? <Button variant="outline" className="mt-2" onClick={() => location.reload()}>Reload page</Button> : children}
    </div>
  );
}

export default function OpenInEditor({ slug, mode, accountKey, onOpenProject, disabled = false, disabledReason = "" }) {
  const { state, open } = useEditorHandoff({ slug, mode, accountKey, onOpenProject });
  const opening = state.status === "opening", failed = state.status === "error" || state.status === "expired";
  return (
    <div data-editor-handoff className="min-w-0 space-y-2">
      <Button variant="primary" disabled={disabled || opening || state.status === "expired"} aria-busy={opening} onClick={() => open()}>
        {opening && <Spinner />}{opening ? "Opening editor…" : "Open in editor"}
      </Button>
      <p role="status" className="text-xs text-fg-muted">{opening ? "Opening your presentation…" : failed ? "" : state.message || (disabled ? disabledReason : "")}</p>
      {failed && <HandoffError state={state}><a href={`#/deck/${encodeURIComponent(slug)}`} className="mt-2 inline-block underline underline-offset-4">See what else you can do with it</a></HandoffError>}
    </div>
  );
}
