import { useEffect, useRef, useState } from 'react';
import DeckThumb from './DeckThumb.jsx';
import { DocIcon } from './icons.jsx';
import ProjectTile from './ProjectTile.jsx';
import { relative } from '../lib/time.js';

export default function GeneratedProjectCard({ project, onOpen, onDelete, disabled }) {
  const node = useRef(null), [near, setNear] = useState(false);
  useEffect(() => {
    if (!globalThis.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => setNear(entries.some(entry => entry.isIntersecting)), { rootMargin: '200px' });
    observer.observe(node.current); return () => observer.disconnect();
  }, []);
  const kind = project.deck ? project.report ? 'Draft with a report' : 'Draft' : 'Report';
  const cover = <div ref={node}>
    <button type="button" aria-label={`Open ${project.title}`} onClick={() => onOpen(project)} disabled={disabled}
      className="lift block w-full">
      <span className="thumb grid aspect-video w-full place-items-center bg-sunken text-fg-faint">{project.deck && near ? <DeckThumb slug={project.slug} title={project.title} theme={project.theme} alt="" className="h-full w-full" /> : <DocIcon aria-hidden="true" className="h-9 w-9" />}</span>
    </button>
  </div>;
  const meta = [kind, project.deck ? `${project.slides ?? 0} slides` : null, relative(project.updated)].filter(Boolean).join(' \u00b7 ');
  return <ProjectTile data-generated-card={project.slug} cover={cover} title={project.title} meta={meta} disabled={disabled}
    onOpen={() => onOpen(project)} openAttrs={{ 'data-generated-open': project.slug }} menuLabel={`Actions for ${project.title}`} menuDisabled={disabled}
    actions={[
      { key: 'open', label: 'Open', onSelect: () => onOpen(project) },
      { key: 'delete', label: 'Delete\u2026', danger: true, attrs: { 'data-generated-delete': project.slug }, onSelect: () => onDelete(project) },
    ]} />;
}
