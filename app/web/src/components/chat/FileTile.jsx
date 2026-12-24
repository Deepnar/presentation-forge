// An attached file as it looks: the picture itself, the first page of a PDF,
// or a sheet with how the text begins, and under it what the file is for.
import ActionMenu from "../ActionMenu.jsx";
import { USES, extOf } from "../../lib/chatFiles.js";
import { ChevronDown, CloseIcon } from "../icons.jsx";
import { Spinner } from "../ui.jsx";

const KIND = { ".pdf": "PDF", ".docx": "Word", ".md": "Text", ".markdown": "Text", ".txt": "Text" };

export function useItems(is, set, onUse) {
  return [
    { key: "auto", label: "Work it out from the file", checked: !set, radio: true, onSelect: () => onUse(null) },
    { key: "rule", rule: true },
    ...["material", "instructions", "format"].map((k) => ({ key: k, label: USES[k], checked: Boolean(set) && is === k, radio: true, onSelect: () => onUse(k) })),
  ];
}

export default function FileTile({ file, onUse = null, onShows = null, onRemove = null, disabled = false }) {
  const picture = file.is === "picture", kind = KIND[extOf(file.name)];
  return (
    <li data-chat-file={file.is ?? "auto"} className="file-tile arrive" title={file.error ?? file.name}>
      <div className={`file-face ${file.error ? "file-face-bad" : ""}`}>
        {file.thumb ? <img src={file.thumb} alt="" /> : !file.error && <p aria-hidden="true">{file.preview}</p>}
        {file.reading && <span className="file-wait"><Spinner /></span>}
        {file.error && <span role="alert">{file.error}</span>}
        {kind && !file.error && <b>{kind}</b>}
        {onRemove && <button type="button" aria-label={`Remove ${file.name}`} onClick={onRemove} className="press"><CloseIcon className="h-3 w-3" /></button>}
      </div>
      {!picture && <span className="file-name">{file.name}</span>}
      {picture && (onShows
        ? <input aria-label={`What ${file.name} shows`} placeholder="What does it show?" maxLength={120} value={file.shows ?? ""} disabled={disabled} onChange={(e) => onShows(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
        : file.shows && <span className="file-name">{file.shows}</span>)}
      {!picture && !file.error && (onUse
        ? <ActionMenu label={`What ${file.name} is for`} items={useItems(file.is, file.set, onUse)} disabled={disabled} className="file-use"><span className="truncate">{file.is ? USES[file.is] : "What is it for?"}</span><ChevronDown className="h-3 w-3 flex-none" /></ActionMenu>
        : file.set && <span className="file-use">{USES[file.is]}</span>)}
    </li>
  );
}
