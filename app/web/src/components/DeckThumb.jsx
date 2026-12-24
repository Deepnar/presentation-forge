import { useState } from "react";

export default function DeckThumb({ slug, title, theme, className = "", alt }) {
  const [failed, setFailed] = useState(false), [drawn, setDrawn] = useState(false);

  if (failed) {
    return (
      <div className={`thumb-fallback ${className}`} title={title}>
        <div className="min-w-0 w-full text-center leading-none">
          <div className="truncate text-ui font-semibold uppercase tracking-wider">
            {(title?.[0] ?? "?").toUpperCase()}
          </div>
          {theme && (
            <div className="mt-1 max-w-full truncate px-1 text-caption leading-none uppercase tracking-wider opacity-70">{theme}</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <img
      src={`/api/decks/${slug}/preview/thumbs/slide-01.png`}
      alt={alt ?? title ?? slug}
      onError={() => setFailed(true)}
      onLoad={() => setDrawn(true)}
      className={`${className} object-cover ${drawn ? "" : "skeleton"}`}
    />
  );
}
