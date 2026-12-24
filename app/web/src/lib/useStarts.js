// The ways a presentation starts without a word being written: a PowerPoint
// that is opened, a layout, a blank slide. Each ends in the editor.
import { useRef, useState } from "react";
import { apiCreate, apiImportPptx, apiStartFromType, projectSessionKey } from "./v2project.js";
import { buildBlankScenes, UNTITLED } from "./v2create.js";

export function useStarts({ onOpen, onSaved = null }) {
  const [busy, setBusy] = useState(null), [error, setError] = useState(null);
  // A PowerPoint that came in with differences to read before opening it.
  const [imported, setImported] = useState(null);
  const running = useRef(false);
  // Whichever way it is, a failure is said beside it, and nothing opens for somebody else.
  async function begin(kind, run, failed) {
    if (running.current) return;
    const key = projectSessionKey(), here = () => projectSessionKey() === key;
    running.current = true; setBusy(kind); setError(null); setImported(null);
    try { await run(here); }
    catch (err) { if (here()) setError(`${failed}: ${err.message}`); }
    finally { running.current = false; setBusy(null); }
  }
  const create = (kind, type = null, theme = "") => begin(kind, async (here) => {
    const created = kind === "layout" ? await apiStartFromType({ title: UNTITLED, type, theme }) : await apiCreate({ title: UNTITLED, scenes: await buildBlankScenes(), origin: { kind: "blank" } });
    if (here()) onOpen(created.id);
  }, "Could not create the presentation");
  const importPowerPoint = (file) => begin("pptx", async (here) => {
    const out = await apiImportPptx(file);
    if (!here()) return;
    if (out.warnings.length) { setImported(out); onSaved?.(); } else onOpen(out.project.id);
  }, "Could not open that PowerPoint");
  return { busy, error, imported, dismiss: () => setImported(null), create, importPowerPoint };
}
