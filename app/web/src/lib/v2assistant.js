import { projectSessionKey } from './v2project.js';

export const assistantFailure = (code, status = 0, retryAfter = null) =>
  Object.assign(new Error(code), { code, status, retryAfter });
const TARGETS = 256, READ_WHOLE = 4, PAGE = 20, SLIDE = 50;
const NAMED = /\bslides?\s*#?\s*(\d+(?:\s*(?:,|&|and|to|through|-|–)\s*(?:and\s+)?(?:slides?\s*)?\d+)*)/gi;
const EVERYWHERE = /\b(?:all|every|each)\s+(?:(?:of\s+)?(?:the|my|these)\s+)?slides?\b|\b(?:whole|entire|full)\s+(?:deck|presentation|ppt|slideshow)\b|\b(?:across|throughout)\s+the\s+(?:deck|presentation|slides)\b/i;
/** The slides a message names by number, as positions from 0; none when it names none. */
export function slidesNamed(text, count) {
  const found = new Set();
  for (const [, list] of String(text).matchAll(NAMED)) {
    let last = null;
    for (const [, joined, digits] of list.matchAll(/(to|through|-|–)?\s*(?:slides?\s*)?(\d+)/gi)) {
      const n = Number(digits);
      // A range can be typed longer than the deck; only its slides count.
      if (joined && last !== null && n > last) for (let i = last + 1; i < Math.min(n, count + 1); i++) found.add(i);
      found.add(n); last = n;
    }
  }
  return [...found].filter(n => n >= 1 && n <= count).sort((a, b) => a - b).map(n => n - 1);
}
/** What a message is about: the chosen scope, unless its own words say more. */
export function messageScope(text, mode, slideId, order) {
  if (mode !== 'slide') return { scopeMode: mode, slideIds: [] };
  if (EVERYWHERE.test(text)) return { scopeMode: 'deck', slideIds: [] };
  const named = slidesNamed(text, order.length).map(i => order[i]);
  if (!named.length) return { scopeMode: 'slide', slideIds: [] };
  // "Make this one like slide 4" is about the open slide as well.
  if (/\b(?:this|here|current)\b/i.test(text) && !named.includes(slideId)) named.push(slideId);
  return named.length === 1 && named[0] === slideId ? { scopeMode: 'slide', slideIds: [] } : { scopeMode: 'slides', slideIds: named };
}
function severalSlides(scenes, wanted) {
  const slides = scenes.filter(s => wanted === null || wanted.includes(s.id));
  if (slides.length > READ_WHOLE * PAGE) throw assistantFailure('scope-limit');
  if (!slides.length || wanted && slides.length !== new Set(wanted).size) throw assistantFailure('invalid-scope');
  const editableTargets = slides.flatMap(slide => assistantScope(scenes, slide.id, [], 'slide').editableTargets);
  // Past the limit a slide can still be read and rewritten, only not edited in place.
  return { mode: editableTargets.length ? 'edit' : 'inspect', readableSlides: slides.map(s => s.id), editableTargets: editableTargets.slice(0, TARGETS), selection: [] };
}
// The small line that says which section a slide is in. Every slide of the
// section carries it, so it is only reworded by somebody who chose it.
const sectionLabel = (el) => el.id.endsWith(':context') && /^Section \d+\b/.test(el.paragraphs?.[0]?.runs?.[0]?.text ?? '');
export function assistantScope(scenes, slideId, selectedIds, mode = 'slide', slideIds = []) {
  if (mode === 'deck') return severalSlides(scenes, null);
  if (mode === 'slides') return severalSlides(scenes, slideIds);
  const slide = scenes.find(s => s.id === slideId);
  if (!slide || !['slide', 'selection'].includes(mode)) throw assistantFailure('invalid-scope');
  const selected = [...new Set(selectedIds)];
  if (selected.length > 32 || mode === 'selection' && !selected.length) throw assistantFailure('scope-limit');
  const flat = [];
  function visit(elements, protectedParent = false) {
    for (const element of elements) {
      const protectedHere = protectedParent || element.locked === true || element.hidden === true;
      flat.push({ element, protectedHere }); visit(element.group?.children ?? [], protectedHere);
    }
  }
  visit(slide.elements);
  if (selected.some(id => !flat.some(r => r.element.id === id))) throw assistantFailure('invalid-scope');
  const editableTargets = flat.filter(({ element, protectedHere }) => !protectedHere &&
    ['text', 'chart', 'table'].includes(element.kind) && (selected.includes(element.id) || mode === 'slide' && !sectionLabel(element)))
    .map(({ element }) => ({ slideId, elementId: element.id }));
  if (editableTargets.length > TARGETS) throw assistantFailure('scope-limit');
  return { mode: editableTargets.length ? 'edit' : 'inspect', readableSlides: [slideId], editableTargets,
    selection: selected.map(elementId => ({ slideId, elementId })) };
}
export function assistantSubmission(snapshot, conversation, request, requestKey) {
  if (!request.trim() || [...request].length > 16000) throw assistantFailure('invalid-message');
  const slides = snapshot.scope.readableSlides, several = slides.length > 1;
  return { generation: conversation.generation, revision: conversation.revision, requestKey,
    projectRevision: snapshot.revision, scope: snapshot.scope, request,
    // The slides go with the message, so that nothing is spent on asking for
    // them. For many, the list of titles comes first and the rest as they fit.
    reads: snapshot.scopeMode === 'selection' ? [{ tool: 'get_selected_elements', args: {} }] :
      slides.length <= READ_WHOLE ? slides.map(slideId => ({ tool: 'get_slide', args: { slideId, offset: 0, limit: SLIDE } })) :
        [...Array.from({ length: Math.ceil(slides.length / PAGE) }, (_, i) => ({ tool: 'get_project', args: { offset: i * PAGE, limit: PAGE } })),
          ...slides.map(slideId => ({ tool: 'get_slide', args: { slideId, offset: 0, limit: SLIDE } }))],
    contextChars: several ? 100000 : 48000, maxOutputTokens: several ? 8192 : 2048,
    limits: several ? { maxExchanges: 8, maxToolCalls: 32, maxOutputTokensTotal: 65536 } : { maxExchanges: 6, maxToolCalls: 16, maxOutputTokensTotal: 12288 } };
}
export function createAssistantApi({ projectId, token, current = projectSessionKey, fetchFn = fetch }) {
  const check = () => { if (!token || current() !== token) throw assistantFailure('session-changed'); };
  async function call(suffix = '', body, signal) {
    check();
    const response = await fetchFn(`/api/v2/projects/${encodeURIComponent(projectId)}/conversation${suffix}`, {
      method: body === undefined ? 'GET' : 'POST', signal, cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    check();
    let text = '', bytes = 0;
    if (response.body?.getReader) {
      const reader = response.body.getReader(), decoder = new TextDecoder('utf-8', { fatal: true });
      try {
        while (true) {
          const item = await reader.read(); if (item.done) break;
          bytes += item.value.byteLength;
          if (bytes > 16 * 1024 * 1024) { await reader.cancel(); throw assistantFailure('response-too-large'); }
          text += decoder.decode(item.value, { stream: true });
        }
        text += decoder.decode();
      } finally { reader.releaseLock(); }
    } else text = await response.text();
    check();
    if (new TextEncoder().encode(text).length > 16 * 1024 * 1024) throw assistantFailure("response-too-large");
    let value; try { value = JSON.parse(text); } catch { throw assistantFailure('invalid-response'); }
    if (!response.ok || value?.ok !== true) {
      const raw = response.headers.get('Retry-After');
      throw assistantFailure(typeof value?.code === 'string' ? value.code : 'request-failed', response.status,
        /^[1-5]$/.test(raw ?? '') ? Number(raw) : null);
    }
    return value;
  }
  return Object.freeze({ check, token, projectId,
    availability: signal => call('/availability', undefined, signal),
    read: (offset = 0, signal) => call(`?offset=${offset}&limit=20`, undefined, signal),
    submit: (body, signal) => call('/turns', body, signal),
    decide: (body, signal) => call('/decisions', body, signal),
    cancel: (body, signal) => call('/cancel', body, signal),
    clear: (body, signal) => call('/clear', body, signal),
    wake: (body, signal) => call('/wake', body, signal),
    export: signal => call('/export', undefined, signal),
  });
}
