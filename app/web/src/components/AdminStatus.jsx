import { useRef, useState } from "react";
import { api } from "../api.js";
import { Button, Panel } from "./ui.jsx";
import { CheckIcon } from "./icons.jsx";

const nearlyFull = (df) => { const used = Number(/(\d+)%/.exec(df ?? "")?.[1]); return used >= 90 ? used : null; };

// What is wrong and what to do about it. `stops` is for things that make
// somebody's work fail; the rest is worth knowing.
export function attentionOf({ stats, autoKey, people }) {
  const { hosted, system: s } = stats, others = hosted || people.length > 1, full = nearlyFull(s.diskFree);
  return [
    !s.donor?.ok && { id: "donor", stops: true, title: s.donor?.reason === "ambiguous" ? "There are several report templates" : "Reports cannot be made", body: s.donor?.reason === "ambiguous" ? "Upload the one to use. It replaces the others." : "There is no Word template for them yet.", action: "template" },
    full && { id: "disk", stops: true, title: `The disk is ${full}% full`, body: "Delete old work sooner, or add space.", action: "settings" },
    hosted && !s.vault?.pepperSet && { id: "pepper", stops: true, title: "People cannot save their API keys", body: "Set FORGE_KEY_PEPPER on the server and restart it." },
    autoKey?.serves && s.auto?.ok === false && { id: "auto", stops: true, title: "The shared model does not answer", body: s.auto.detail },
    others && !s.mailOk && { id: "mail", stops: true, title: "Forgotten passwords cannot be reset", body: "The server has no email set up. Set FORGE_SMTP_HOST and the lines beside it, then restart." },
    !s.searxngOk && !s.searchKeys?.length && { id: "search", stops: true, title: "Web research is off", body: "The search service does not answer. Start it with: npm run searxng" },
    !hosted && !s.ollamaOk && { id: "ollama", title: "No model runs on this computer", body: "Fine with an API key. Without one, start Ollama." },
    s.roles?.reachable && !s.roles.ok && { id: "roles", title: "A chosen model is not installed", body: "Another one is used in its place. See Technical details." , action: "settings" },
    s.identity && !s.identity.ok && { id: "identity", title: "Some slides would show a made-up institution", body: "People who have not set their own get the example's name." },
  ].filter(Boolean);
}

export function Attention({ items, onChanged, onSettings }) {
  if (!items.length) {
    return <p role="status" className="flex items-center gap-3 rounded-card bg-success/10 px-5 py-4 text-body font-medium text-success"><CheckIcon className="h-5 w-5" />Everything is working</p>;
  }
  return (
    <Panel className="rows overflow-hidden" data-admin-attention>
      {items.map((item) => (
        <div key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
          <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${item.stops ? "bg-danger" : "bg-amber"}`} />
          <div className="min-w-0 flex-[1_1_16rem]">
            <p className="text-body font-medium text-fg">{item.title}</p>
            <p className="text-sm text-fg-muted">{item.body}</p>
          </div>
          {item.action === "template" && <TemplateButton onChanged={onChanged} variant="ink">Upload a template</TemplateButton>}
          {item.action === "settings" && <Button variant="outline" onClick={onSettings}>Show</Button>}
        </div>
      ))}
    </Panel>
  );
}

export function TemplateButton({ onChanged, children, ...props }) {
  const file = useRef(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(null);
  async function upload(event) {
    const chosen = event.target.files?.[0]; event.target.value = "";
    if (!chosen) return;
    setBusy(true); setFailed(null);
    try { await api.adminDonorUpload(chosen); await onChanged(); } catch (e) { setFailed(e.message); } finally { setBusy(false); }
  }
  return (
    <>
      <input ref={file} type="file" accept=".docx" hidden onChange={upload} />
      {failed && <span role="alert" className="text-sm text-danger">{failed}</span>}
      <Button loading={busy} onClick={() => file.current.click()} {...props}>{children}</Button>
    </>
  );
}
