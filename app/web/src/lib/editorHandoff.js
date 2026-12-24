import { EDITOR_IMPORT_REQUEST_ID } from "../../../../packages/projects/editor-import.js";

export { EDITOR_IMPORT_REQUEST_ID };

export function handoffError(error) {
  let message;
  switch (error.code) {
    case "import-source-changed": message = "These slides were rewritten while you were editing. Open the presentation from Projects; your edits have been kept."; break;
    case "import-target-deleted": message = "You deleted this presentation. The slides it was made from are still kept, so it can be made again, without the edits you had made."; break;
    case "source-incomplete":
    case "source-changed": message = "The deck is still being finalized or changed. Wait for it to finish, then try again."; break;
    case "import-busy": message = "This presentation is being changed somewhere else. Try again in a moment."; break;
    default:
      if (error.status === 401) message = "Sign in again to open this deck in the editor.";
      else if (error.status === 403) message = error.message || "This account cannot open this deck in the editor.";
      else if (error.status === 404) message = "This deck belongs to another account.";
      else if (error.status === 422) message = "This deck has something the editor cannot open yet. The deck is unchanged.";
      else if (error.status === 503) message = "Project storage is unavailable. Try again later; the deck is unchanged.";
      else message = "The presentation could not be opened. It is safe to try again.";
  }
  const details = Array.isArray(error.errors) ? error.errors.flatMap(item => {
    if (typeof item === "string") return [item.slice(0, 1000)];
    if (typeof item?.reason !== "string") return [];
    const slide = /(?:^|\.)legacy-s(\d+)/.exec(item.path ?? "")?.[1], where = slide ? `Slide ${slide}` : item.path;
    return [`${where ? `${where}: ` : ""}${item.reason}`.slice(0, 1000)];
  }).filter((line, i, all) => all.indexOf(line) === i) : [];
  return { message, details, code: error.code ?? null };
}

// The receipt is durable on the server; local state only owns this view's work.
export function createEditorHandoff({ slug, mode, request, navigate, current = () => true, update = () => {}, invalidated = () => {} }) {
  let live = true, flight = null;
  const active = () => {
    if (!live) return false;
    if (current()) return true;
    live = false; invalidated(); return false;
  };
  return {
    open({ again = false, partial = false } = {}) {
      if (!active()) return Promise.resolve(false);
      if (flight) return flight;
      update({ status: "opening" });
      flight = Promise.resolve().then(async () => {
        if (!active()) return false;
        try {
          const result = await request(slug, { requestId: EDITOR_IMPORT_REQUEST_ID, mode: mode === true || mode === "dark" ? "dark" : "light", ...(again ? { again: true } : {}), ...(partial ? { partial: true } : {}) });
          if (!active()) return false;
          if (typeof result?.project?.id !== "string" || !result.project.id) throw new Error("missing project identity");
          const opened = await navigate(result.project.id);
          if (active()) update({ status: "idle", message: opened ? "" : "Your presentation is available from Projects. Navigation was cancelled." });
          return !!opened;
        } catch (error) {
          if (active()) update({ status: "error", ...handoffError(error) });
          return false;
        } finally { flight = null; }
      });
      return flight;
    },
    dispose() { live = false; },
  };
}
