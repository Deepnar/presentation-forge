// What the editor files share: rounding, and finding an element inside groups.

export const r3 = (n) => Math.round(Number(n) * 1000) / 1000;

export function findIn(docScenes, slideId, id) {
  const slide = docScenes.find((s) => s.id === slideId);
  if (!slide) return null;
  const walk = (els) => {
    for (const el of els ?? []) {
      if (el.id === id) return el;
      const found = walk(el.group?.children);
      if (found) return found;
    }
    return null;
  };
  return walk(slide.elements);
}
