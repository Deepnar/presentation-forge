
export function presentingNames(identity) {
  // A solo talk is one person's, whoever the saved team is.
  if (identity?.mode === "solo") return [];
  const members = identity?.team?.members ?? [];
  const named = members.filter((m) => m.name?.trim());
  const presenting = named.filter((m) => m.presenting);
  const names = (presenting.length ? presenting : named).map((m) => m.name.trim());
  const size = Math.floor(Number(identity?.team?.size) || 0);
  if (size < 1 || size === names.length) return names;
  // Told how many but not who: a number is right where a guessed name is not.
  return Array.from({ length: size }, (_, i) => (names.length < size && names[i]) || `Presenter ${i + 1}`);
}

export function teamSize(identity) {
  const members = identity?.team?.members ?? [];
  return Math.floor(Number(identity?.team?.size) || 0) || members.filter((m) => m.name?.trim()).length || 1;
}

export function targetSections(identity, { min = 3 } = {}) {
  return Math.max(min, teamSize(identity));
}

export const DIVIDER_TYPES = new Set(["title", "section", "chapter", "closing", "epigraph"]);

export const REFERENCE_TYPES = new Set(["references", "bibliography", "data-source"]);

export const FRONT_MATTER_TYPES = new Set(["agenda"]);

/**
 * Who presents which slide. Whole parts go to one person where that is fair;
 * where it would leave somebody with twice another's slides, or none, the
 * slides are shared out in running order instead.
 */
export function distributePresenters(slides, members, { slidesPerMember = null, owners = null } = {}) {
  const names = (members ?? []).map(String).filter(Boolean);
  const out = new Array(slides.length).fill(null);
  if (!names.length) return out;

  const order = [];
  const bySection = new Map();
  for (let i = 0; i < slides.length; i++) {
    if (DIVIDER_TYPES.has(slides[i].type)) continue;
    if (REFERENCE_TYPES.has(slides[i].type)) continue;
    const sec = slides[i].section ?? 0;
    if (!bySection.has(sec)) { bySection.set(sec, []); order.push(sec); }
    bySection.get(sec).push(i);
  }
  if (!order.length) return out;

  if (owners?.length) {
    for (const sec of order) {
      const want = owners[sec];
      const name = names.includes(want) ? want : names[sec % names.length];
      for (const idx of bySection.get(sec)) out[idx] = name;
    }
    return out;
  }

  const n = names.length;
  const sizes = order.map((sec) => bySection.get(sec).length);
  const total = sizes.reduce((a, b) => a + b, 0);

  if (order.length > n) {
    const targets = slidesPerMember
      ? names.map(() => slidesPerMember)
      : balancedTargets(total, n);
    let m = 0;
    let run = 0;
    for (let i = 0; i < order.length; i++) {
      if (m < n - 1 && run > 0 && run + sizes[i] > targets[m]) { m++; run = 0; }
      const name = names[m];
      for (const idx of bySection.get(order[i])) out[idx] = name;
      run += sizes[i];
    }
  } else if (order.length === n && !slidesPerMember) {
    order.forEach((sec, i) => {
      for (const idx of bySection.get(sec)) out[idx] = names[i];
    });
  } else {
    shareInOrder();
  }
  const counts = names.map((name) => out.filter((x) => x === name).length);
  if (total >= n && Math.max(...counts) > Math.max(2, 2 * Math.min(...counts))) shareInOrder();
  return out;

  function shareInOrder() {
    const targets = balancedTargets(total, n);
    let m = 0;
    let run = 0;
    for (const idx of contentOrder(bySection, order)) {
      if (m < n - 1 && run > 0 && run >= targets[m]) { m++; run = 0; }
      out[idx] = names[m];
      run++;
    }
  }
}

function balancedTargets(total, n) {
  const base = Math.floor(total / n);
  const rem = total % n;
  return Array.from({ length: n }, (_, i) => (i < rem ? base + 1 : base));
}

function contentOrder(bySection, order) {
  return order.flatMap((sec) => bySection.get(sec));
}

export function assignPresenters(deck, identity, slidesPerMember = null, owners = null) {
  for (const s of deck.slides) {
    if (DIVIDER_TYPES.has(s.type)) delete s.presenter;
    if (REFERENCE_TYPES.has(s.type)) delete s.presenter;
  }
  const presenters = presentingNames(identity);
  const assignment = distributePresenters(deck.slides, presenters, { slidesPerMember, owners });
  for (let i = 0; i < deck.slides.length; i++) {
    if (assignment[i]) deck.slides[i].presenter = assignment[i];
    // With no team named, a presenter is a person the model made up.
    else delete deck.slides[i].presenter;
  }
  return deck;
}
