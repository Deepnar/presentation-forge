import { ConfirmModal } from "./ui.jsx";
import { OpenOutIcon } from "./icons.jsx";
import { pictureSearch, seenAt } from "../../../../packages/model/picture.ts";

/** What an empty frame asks for, where a picture of it can be seen, and the way to put one in. */
export default function FrameOffer({ label, find, about = "", onChoose, onClose }) {
  const subject = String(label ?? "").replace(/^put\b.*?\bhere:?\s*/i, "").trim();
  // A space nobody described is searched for by what its slide is about.
  const look = subject || about, web = pictureSearch(look).url, free = `https://openverse.org/search/image?q=${encodeURIComponent(look)}`;
  const seen = find && !seenAt(find).startsWith("Look") ? find : null;
  const link = "inline-flex items-center gap-1 font-medium text-ember underline-offset-2 hover:underline";
  return (
    <ConfirmModal title="A picture for this space" body={subject || "Any picture you like."} confirmLabel="Choose a file" onCancel={onClose} onConfirm={onChoose}>
      <div data-frame-offer className="mt-3 grid gap-3 text-ui">
        {seen && (
          <div className="rounded-md border border-line p-3">
            <a href={seen.url} target="_blank" rel="noopener noreferrer" className={link}>See one at {seen.site ?? "its page"}<OpenOutIcon className="h-3.5 w-3.5" aria-hidden="true" /></a>
            <p className="mt-1 text-fg-muted">{[seen.title, seen.by && `by ${seen.by}`, seen.licence].filter(Boolean).join(" · ")}</p>
            <p className="mt-1 text-fg-muted">{seen.licence ? "Read what its licence allows before you use it." : "Its owner has not said it may be used, so ask first or use your own."}</p>
          </div>
        )}
        {look && <p className="flex flex-wrap gap-x-5 gap-y-2">
          <a href={web} target="_blank" rel="noopener noreferrer" className={link}>Search the whole web<OpenOutIcon className="h-3.5 w-3.5" aria-hidden="true" /></a>
          <a href={free} target="_blank" rel="noopener noreferrer" className={link}>Only free pictures<OpenOutIcon className="h-3.5 w-3.5" aria-hidden="true" /></a>
        </p>}
        <p className="text-fg-muted">You can also copy a picture and paste it while the space is selected.</p>
      </div>
    </ConfirmModal>
  );
}
