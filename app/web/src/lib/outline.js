// An outline as it is changed before anything is written from it.
/** What an outline may be written from: slides with a purpose, in parts that exist. */
export function cleanPlan(plan) {
  const last = Math.max(0, (plan.sections?.length ?? 1) - 1);
  const slides = (plan.slides ?? []).map((s) => ({
    type: s.type ?? "bullets", section: Number.isInteger(s.section) ? Math.min(Math.max(0, s.section), last) : null,
    purpose: (s.purpose ?? "").trim(), ...(s.point ? { point: s.point } : {}),
  })).filter((s) => s.purpose);
  return { title: plan.title, subtitle: plan.subtitle, sections: plan.sections, slides, owners: plan.owners ?? [], ...(plan.argument ? { argument: plan.argument } : {}) };
}

export function removePart(plan, si) {
  const without = (list) => (list ?? []).filter((_, j) => j !== si);
  if ((plan.sections ?? []).length < 2) return plan;
  return {
    ...plan, sections: without(plan.sections), owners: without(plan.owners),
    slides: (plan.slides ?? []).map((s) => (!Number.isInteger(s.section) || s.section < si ? s : { ...s, section: Math.max(0, s.section - 1) })),
    ...(plan.argument ? { argument: { ...plan.argument, answers: without(plan.argument.answers) } } : {}),
  };
}
