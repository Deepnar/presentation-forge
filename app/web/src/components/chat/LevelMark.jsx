// How deep a level goes, at a glance: bars that rise, one lit for each step.
// Deciding is no deeper than knowing it well, so it has a mark of its own: one
// road that becomes two. The words beside it say the same, so it is not read out.
import { LEVEL_KEYS } from "../../../../../packages/brief/levels.js";

const STEPS = LEVEL_KEYS.filter((k) => k !== "decide");

export default function LevelMark({ level, className = "" }) {
  const lit = STEPS.indexOf(level) + 1;
  if (!lit && level !== "decide") return null;
  return (
    <svg data-level-mark={level} viewBox="0 0 20 16" aria-hidden="true" className={`level-mark ${className}`}>
      {lit ? STEPS.map((k, i) => <rect key={k} x={1 + i * 5} y={11 - i * 3.33} width="3" height={4 + i * 3.33} rx="1.2" opacity={i < lit ? 1 : 0.25} />)
        : <path d="M10 15V9.500L4 4M10 9.500 16 4M4 8.500V3.500H9M11 3.500h5v5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
