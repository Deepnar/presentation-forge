// A written report as it reads on screen: its title, whose it is, and its
// numbered sections. The Word file is made from the same saved text.
import { Button } from "./ui.jsx";

const words = (section) => [...(section?.paragraphs ?? []), ...(section?.entries ?? [])].filter((s) => String(s).trim());
const tableOf = (section) => (Array.isArray(section?.table?.header) && section.table.header.length ? section.table : null);

/** The sections that say something, in the order they were written. */
export const sectionsOf = (report, order = report?.order ?? Object.keys(report?.content ?? {})) =>
  order.filter((name) => words(report?.content?.[name]).length || tableOf(report?.content?.[name]));

export default function ReportDocument({ report, order, facts = [], onAdd = null, busy = false, anchor = null }) {
  return (
    <article className="document">
      <header>
        <h2>{report.title}</h2>
        {report.subtitle && <p>{report.subtitle}</p>}
        {facts.filter(Boolean).map((line) => <p key={line} className="document-facts">{line}</p>)}
      </header>
      {sectionsOf(report, order).map((name, i) => {
        const section = report.content[name], table = tableOf(section);
        return (
          <section key={name} id={anchor ? `${anchor}-${i}` : undefined} data-report-section={name}>
            <div className="flex items-center justify-between gap-3">
              <h3><span>{i + 1}</span>{name}</h3>
              {onAdd && <Button size="sm" className="document-add" onClick={() => onAdd(name)} disabled={busy}>Add as a slide</Button>}
            </div>
            {words(section).map((p, j) => <p key={j}>{p}</p>)}
            {table && <SectionTable table={table} />}
          </section>
        );
      })}
    </article>
  );
}

function SectionTable({ table }) {
  return (
    <div className="overflow-x-auto">
      <table>
        {table.caption && <caption>{table.caption}</caption>}
        <thead><tr>{(table.header ?? []).map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{(table.rows ?? []).map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
