// Attached files in one line, however many there are. The line scrolls
// sideways, so the words and the buttons under it never move.
import { Children, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronIcon } from "../icons.jsx";

export default function FileRow({ children, end = false }) {
  const row = useRef(null), had = useRef(0), count = Children.toArray(children).length;
  const [more, setMore] = useState({ back: false, on: false });
  const look = () => {
    const r = row.current;
    if (!r) return;
    const next = { back: r.scrollLeft > 4, on: r.scrollLeft + r.clientWidth < r.scrollWidth - 4 };
    setMore((now) => (now.back === next.back && now.on === next.on ? now : next));
  };
  // What was just added is what a person wants to see.
  useLayoutEffect(() => {
    if (!end && had.current && count > had.current) row.current.scrollTo({ left: row.current.scrollWidth, behavior: "smooth" });
    had.current = count;
    look();
  }, [count, end]);
  useEffect(() => {
    const watch = new ResizeObserver(look);
    watch.observe(row.current);
    // A plain mouse wheel has no sideways. React listens passively, so this
    // one is set by hand to be allowed to keep the page still.
    const node = row.current, wheel = (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || node.scrollWidth <= node.clientWidth) return;
      const to = Math.max(0, Math.min(node.scrollWidth - node.clientWidth, node.scrollLeft + e.deltaY));
      if (Math.abs(to - node.scrollLeft) < 1) return;
      e.preventDefault(); node.scrollLeft = to;
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => { watch.disconnect(); node.removeEventListener("wheel", wheel); };
  }, []);
  const go = (by) => row.current.scrollBy({ left: by * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="file-shelf" data-back={more.back || undefined} data-on={more.on || undefined}>
      <ul ref={row} onScroll={look} className={`file-row ${end ? "file-row-end" : ""}`} aria-label={count > 1 ? `Files, ${count}` : "Files"}>{children}</ul>
      {more.back && <button type="button" tabIndex={-1} aria-label="Earlier files" onClick={() => go(-1)} className="file-go press"><ChevronIcon className="h-4 w-4 rotate-180" /></button>}
      {more.on && <button type="button" tabIndex={-1} aria-label="More files" onClick={() => go(1)} className="file-go file-go-on press"><ChevronIcon className="h-4 w-4" /></button>}
    </div>
  );
}
