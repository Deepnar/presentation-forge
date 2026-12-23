import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { createEditorHandoff } from "./editorHandoff.js";

function sessionMarker() {
  try { return `${location.hash}\n${localStorage.getItem("forge.token")}`; }
  catch { return location.hash; }
}

/** Opens a deck's project for as long as this view and this sign-in last. */
export function useEditorHandoff({ slug, mode, accountKey, onOpenProject }) {
  const [state, setState] = useState({ status: "idle" });
  const action = useRef(null), navigate = useRef(onOpenProject);
  navigate.current = onOpenProject;
  useEffect(() => {
    const marker = sessionMarker();
    const expired = () => setState({ status: "expired", message: "Your sign-in changed. Reload this page before opening the editor." });
    const handoff = createEditorHandoff({ slug, mode, request: api.importProject,
      navigate: (id) => navigate.current(id), current: () => marker === sessionMarker(), update: setState, invalidated: expired });
    const onStorage = (event) => {
      if ((event.key === "forge.token" || event.key === null) && marker !== sessionMarker()) { handoff.dispose(); expired(); }
    };
    window.addEventListener("storage", onStorage);
    action.current = handoff;
    setState({ status: "idle" });
    return () => { window.removeEventListener("storage", onStorage); handoff.dispose(); action.current = null; };
  }, [slug, mode, accountKey]);
  return { state, open: (options) => action.current?.open(options) };
}
