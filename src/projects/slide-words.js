// What the slides say, as text: for the report and the script that are written
// from them, and for a file of nothing but their words. No files and no model
// here, so the pages that run without a server (app/web/site) use it as it is.
const runsText = (paragraphs) => (paragraphs ?? []).map((p) => (p.runs ?? []).map((r) => r.text).join("")).filter((t) => t.trim()).join("\n");

// A slide's words as a reader would take them in: the heading, then the
// rest top to bottom, tables and charts as plain rows. The theme's marks
// (slide number, presenter line) say nothing about the subject.
export function slideText(scene) {
  const els = (scene.elements ?? []).filter((e) => !e.hidden && !String(e.id).includes(":chrome:"));
  const heading = els.find((e) => e.kind === "text" && String(e.id).endsWith(":title:heading"));
  const rest = els.filter((e) => e !== heading).sort((a, b) => (a.y - b.y) || (a.x - b.x));
  const lines = [];
  for (const e of rest) {
    if (e.kind === "text") lines.push(runsText(e.paragraphs));
    else if (e.kind === "table") lines.push(...(e.table?.rows ?? []).map((r) => r.map((c) => (typeof c === "string" ? c : runsText(c?.paragraphs) || c?.text || "")).join(" | ")));
    else if (e.kind === "chart" && e.chart) {
      lines.push(`Chart: ${(e.chart.series ?? []).map((s) => `${s.name}: ${(e.chart.categories ?? []).map((c, i) => `${c} ${s.values[i]}`).join(", ")}`).join("; ")}`);
    }
  }
  return { title: heading ? runsText(heading.paragraphs).replace(/\n/g, " ") : "", body: lines.filter((l) => l.trim()).join("\n") };
}

export function scenesToMarkdown(title, scenes, presenters = []) {
  const names = new Map(presenters.map((p) => [p.id, p.name]));
  const parts = scenes.map((scene, i) => {
    const { title: heading, body } = slideText(scene);
    return [
      `## ${i + 1}. ${heading || "Untitled"}`,
      names.get(scene.id) ? `*${names.get(scene.id)}*` : "",
      body.split("\n").filter((l) => l.trim()).map((l) => `- ${l.trim()}`).join("\n"),
      scene.notes?.trim() ? scene.notes.trim().split("\n").map((l) => `> ${l}`.trimEnd()).join("\n") : "",
    ].filter(Boolean).join("\n\n");
  });
  return `# ${title}\n\n${parts.join("\n\n")}\n`;
}
