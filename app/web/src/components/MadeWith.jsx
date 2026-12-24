// A way from the editor to the research or script written along with the
// slides, there only when it is.
import { useEffect, useState } from "react";
import { api } from "../api.js";
import { ChevronIcon } from "./icons.jsx";

export default function MadeWith({ slug, page, children }) {
  const [there, setThere] = useState(false);
  useEffect(() => { let live = true; setThere(false); if (slug) api.project(slug).then((r) => { if (live) setThere(Boolean(r.project?.[page])); }).catch(() => {}); return () => { live = false; }; }, [slug, page]);
  if (!there) return null;
  return <a href={`#/${page}/${encodeURIComponent(slug)}`} data-made-with={page} className="arrive group flex min-h-11 items-center justify-between rounded-md bg-sunken px-3 text-sm font-medium text-fg transition-colors hover:bg-hover">{children}<ChevronIcon className="h-4 w-4 text-fg-faint transition-transform group-hover:translate-x-0.5" /></a>;
}
