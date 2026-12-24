import { useEffect, useRef, useState } from 'react';
import { SlidesIcon } from './icons.jsx';
import { Button } from './ui.jsx';

const RETRY_AFTER_MS = 1000;
const LASTING = new Set(['cover-stale', 'cover-fonts-unsupported', 'cover-unsupported', 'cover-too-large', 'invalid-cover-revision']);

export default function ProjectCover({ project, loader, onOpen, onRefresh, disabled = false }) {
  const node = useRef(null);
  const [near, setNear] = useState(false), [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'idle' });
  useEffect(() => {
    if (!globalThis.IntersectionObserver) { setState({ status: 'error', code: 'cover-unsupported' }); return; }
    const observer = new IntersectionObserver(entries => setNear(entries.some(entry => entry.isIntersecting)), { rootMargin: '200px' });
    observer.observe(node.current); return () => observer.disconnect();
  }, []);
  // A request or a font that failed once is asked for once more before the card
  // says so: most such faults pass, and nobody should have to press a button.
  const retried = useRef(null);
  useEffect(() => {
    if (!globalThis.IntersectionObserver) { setState({ status: 'error', code: 'cover-unsupported' }); return; }
    setState({ status: 'idle' });
    if (!near) return;
    const saved = `${project.id}:${project.revision}`;
    let timer;
    const leave = loader.subscribe(project, next => {
      if (next.status !== 'error' || LASTING.has(next.code) || retried.current === saved) { setState(next); return; }
      retried.current = saved;
      timer = setTimeout(() => setAttempt(n => n + 1), RETRY_AFTER_MS);
    });
    return () => { clearTimeout(timer); leave(); };
  }, [near, loader, project.id, project.revision, attempt]);
  const loading = near && (state.status === 'loading' || state.status === 'idle');
  const unavailable = state.status === 'error' || state.status === 'expired';
  const status = state.status === 'ready' ? 'First slide preview' : unavailable ? 'Preview unavailable' : loading ? 'Loading preview' : 'First slide preview loads when visible';
  return (
    <div ref={node} className="relative" data-project-cover={project.id} data-cover-state={state.status} data-cover-code={state.code} data-cover-revision={project.revision}>
      <button type="button" disabled={disabled} aria-label={`Open ${project.title}`} aria-describedby={`cover-status-${project.id}`} aria-busy={loading}
        onClick={() => onOpen(project.id)} data-project-cover-open={project.id}
        className="lift block w-full disabled:cursor-default">
        <span className="thumb block aspect-video w-full bg-sunken">
        {state.status === 'ready' ? <div aria-hidden="true" className="pointer-events-none h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: state.svg }} /> :
          <div aria-hidden="true" className={`flex h-full items-center justify-center px-3 text-ui text-fg-faint ${loading ? 'skeleton' : ''}`}>{unavailable && <SlidesIcon className="h-8 w-8" />}</div>}
        </span>
      </button>
      <p id={`cover-status-${project.id}`} className="sr-only">{status}</p>
      {state.status === 'error' && state.code !== 'cover-fonts-unsupported' && state.code !== 'cover-unsupported' && (
        <div className="absolute bottom-2 right-2"><Button size="sm" onClick={() => { if (state.code === 'cover-stale') onRefresh(); else setAttempt(n => n + 1); }}>Try again</Button></div>
      )}
    </div>
  );
}
