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
  const kind = project.deck ? project.report ? 'Generated deck and report' : 'Generated deck' : 'Report';
  const cover = <div ref={node}>
    <button type="button" aria-label={`Open ${project.title}`} onClick={() => onOpen(project)} disabled={disabled}
      className="slide-frame relative flex aspect-video w-full items-center justify-center overflow-hidden text-fg-faint focus-visible:outline-2">
      {project.deck && near ? <DeckThumb slug={project.slug} title={project.title} theme={project.theme} alt="" className="h-full w-full" /> : <span aria-hidden="true"><DocIcon className="h-8 w-8" /></span>}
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
