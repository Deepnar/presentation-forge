import { useEffect, useRef } from "react";
import { Button } from "./ui.jsx";

export function HandoffError({ state, children = null }) {
  const node = useRef(null);
  useEffect(() => { node.current?.focus(); }, [state]);
  return (
    <div ref={node} role="alert" tabIndex={-1} className="rounded-card bg-sunken p-5 text-sm leading-relaxed text-fg outline-none">
      <p>{state.message}</p>
      {state.details?.length > 0 && <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto break-words pl-5 text-ui">{state.details.map((detail, i) => <li key={i}>{detail}</li>)}</ul>}
      {state.status === "expired" ? <Button variant="outline" className="mt-2" onClick={() => location.reload()}>Reload page</Button> : children}
    </div>
  );
}
