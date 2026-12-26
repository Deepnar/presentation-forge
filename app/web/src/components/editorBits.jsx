// Small pieces the editor's bars and panels share.

import { Spinner } from "./ui.jsx";
import { isSystemChrome } from "../../../../packages/model/scene-constants.ts";
import { contrast } from "../../../../packages/core/chartpalette.ts";

// Whether everything a person put on a slide is held in place.
export const allHeld = (scene) => { const own = scene?.elements.filter((el) => !isSystemChrome(el)) ?? []; return own.length > 0 && own.every((el) => el.locked === true); };

export const savedAt = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); };

export const SAVE_WORDS = { saving: "Saving…", saved: "Saved", dirty: "Not saved yet", stale: "Saved somewhere else", error: "Could not save", unavailable: "Offline" };

export const menuRow = "flex w-full items-center gap-2.5 rounded-sm px-2 py-2 text-left text-sm text-fg transition-colors hover:bg-hover";

export const SHAPES = [["rect", "Rectangle"], ["roundRect", "Rounded rectangle"], ["ellipse", "Ellipse"], ["straight", "Line"], ["arrow", "Arrow"]];

// Whether words that stand on the bare slide are lost on its colour. Words
// over a shape or a picture have their own ground.
export function hardToRead(scene) {
  const ground = scene.elements.filter((el) => (el.kind === "shape" && el.shape?.fill && el.w < 13) || el.kind === "image");
  const over = (t) => ground.some((g) => g.x <= t.x + t.w / 2 && g.x + g.w >= t.x + t.w / 2 && g.y <= t.y + t.h / 2 && g.y + g.h >= t.y + t.h / 2);
  return scene.elements.some((el) => el.kind === "text" && !el.hidden && !over(el) && el.paragraphs?.some((p) => p.runs?.some((run) => run.size >= 14 && run.color && contrast(run.color, scene.background?.fill) < 3)));
}

// One thing to add. Its name folds away when the controls for what is
// selected need the room.
export function Tool({ label, icon: Icon, short, busy = false, ...props }) {
  return <button type="button" title={label} className="tool press" {...props}>{busy ? <Spinner className="h-[18px] w-[18px]" /> : <Icon className="h-[18px] w-[18px]" />}<span className={`tool-name ${short ? "tool-short" : ""}`}>{label}</span></button>;
}

export const SidePanel = ({ id, tab, children }) => <div id={`right-panel-${id}`} role="tabpanel" aria-labelledby={`right-tab-${id}`} hidden={tab !== id} className="panel-body min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pb-6">{children}</div>;
