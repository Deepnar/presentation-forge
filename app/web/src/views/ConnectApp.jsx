// Another app wants to work on this person's presentations: who it says it is,
// where the answer goes, and yes or no.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Button, Skeleton } from "../components/ui.jsx";
import { LOGO } from "../lib/logo.js";

export default function ConnectApp({ id }) {
  const [request, setRequest] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState("");
  useEffect(() => { api.appRequest(id).then((r) => setRequest(r.request), (e) => setError(e.message)); }, [id]);

  async function answer(allow) {
    setBusy(allow ? "yes" : "no"); setError("");
    try { window.location.assign((await api.answerApp(id, allow)).to); } catch (e) { setError(e.message); setBusy(""); }
  }

  return (
    <div data-connect-app className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-5 py-10">
      <img src={LOGO} alt="Presentation Forge" className="mb-6 h-10 w-10" />
      {!request && !error && <Skeleton className="h-64" />}
      {!request && error && <><h1 className="text-xl font-semibold text-fg">This app cannot be connected</h1><p role="alert" className="mt-2 text-body text-fg-muted">{error}</p><p className="mt-5"><a href="#/chat" className="link-quiet text-fg underline">Go to Presentation Forge</a></p></>}
      {request && (
        <>
          <h1 className="text-xl font-semibold leading-snug text-fg [overflow-wrap:anywhere]">Let {request.name} work on your presentations?</h1>
          <p className="mt-2 text-body leading-relaxed text-fg-muted [overflow-wrap:anywhere]">
            {request.local ? <>Your answer goes to a program on <strong className="text-fg">this computer</strong>. Say yes only if you have just connected one yourself.</>
              : <>Your answer goes to <strong className="text-fg">{request.host}</strong>. Say yes only if that is the app you came from.</>}
          </p>
          <ul className="mt-6 space-y-2 rounded-card bg-panel p-4 text-body leading-relaxed text-fg">
            <li>It can list, read, make and change your presentations, and hand you the file.</li>
            <li>It cannot delete a presentation, use your AI key or change your account.</li>
            <li>You can take this back at any time in Settings, Connected apps.</li>
          </ul>
          {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button size="lg" loading={busy === "no"} disabled={Boolean(busy)} onClick={() => answer(false)}>No</Button>
            <Button size="lg" variant="primary" loading={busy === "yes"} disabled={Boolean(busy)} onClick={() => answer(true)}>Yes, connect it</Button>
          </div>
        </>
      )}
    </div>
  );
}
