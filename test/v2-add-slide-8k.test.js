// F3: the Assistant proposes a slide as content; the trusted host lays it out
// in the project's theme; nothing changes until the person approves; then
// one approval inserts it where it was asked for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostScenario, pickupInput } from './v2-host-pickup-fixture.js';
import { decision } from './v2-turns-contract.js';
import { wire } from './v2-provider-fixture.js';
import { createAccountHostPolicy } from '../src/agent/account-host-policy.js';
import { createAutoHostPickup } from '../src/agent/host-pickup.js';
import { validateScene } from '../packages/model/scene.ts';
import { semanticToolCatalog, CONTENT_TOOLS } from '../packages/tools/session.ts';

const check = (name, body) => test('Add slide: ' + name, { timeout: 30000 }, body);
const respond = (requests) => (_req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(wire('openai-compatible', requests)));
};
async function scenario(t, slideArgs) {
  let e;
  e = await hostScenario(t, { handler: (req, res) => respond([{ tool: 'add_slide', args: slideArgs(e) }])(req, res) });
  await e.submit();
  const policy = () => createAccountHostPolicy({ resolve: async () => ({ backend: { type: 'openai-compatible', baseURL: e.baseURL, apiKey: 'k', providerId: 'openai', billingOwner: 'user' }, model: 'm' }) });
  e.run = () => createAutoHostPickup(e.store, policy()).pickup({ owner: e.owner }, pickupInput());
  return e;
}
const next = (e) => ({ baseRevision: 0, afterSlideId: e.doc.scenes[0].id,
  slides: [{ title: 'Next steps', blocks: [{ kind: 'list', items: ['Measure the baseline', 'Run the pilot', 'Report back'] }] }] });

check('a proposed slide is compiled by the host, shown, and inserted only on approval', async t => {
  const e = await scenario(t, next);
  const prepared = await e.run();
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  assert.equal(prepared.results[0].turnState, 'awaiting-decision');
  assert.deepEqual((await e.store.getProject(e.binding)).doc.scenes, e.doc.scenes, 'nothing changes before approval');
  const state = await e.service.read(e.binding);
  assert.deepEqual(state.turns[0].proposal.slides, [{ position: 2, title: 'Next steps', text: ['Measure the baseline', 'Run the pilot', 'Report back'], replaces: false }],
    'the person sees all it says, not only its title');
  assert.equal((await e.service.decide(e.binding, decision(state, state.turns[0]))).ok, true);
  const executed = await e.run();
  assert.equal(executed.results[0].runStatus, 'succeeded', JSON.stringify(executed));
  const after = (await e.store.getProject(e.binding)).doc;
  assert.equal(after.scenes.length, e.doc.scenes.length + 1);
  const added = after.scenes[1];
  assert.ok((await validateScene(added)).ok);
  const text = JSON.stringify(added.elements);
  for (const item of next(e).slides[0].blocks[0].items) assert.ok(text.includes(item), `${item} is on the slide`);
  assert.ok(text.includes('Next steps'));
  assert.equal(added.layoutState, 'managed', 'laid out by the compiler');
});

check('a slide after an unreadable or unknown slide is refused, nothing proposed', async t => {
  const e = await scenario(t, () => ({ ...next({ doc: { scenes: [{ id: 'x' }] } }), afterSlideId: 'no-such-slide' }));
  const prepared = await e.run();
  const state = await e.service.read(e.binding);
  assert.notEqual(state.turns[0].state, 'awaiting-decision', JSON.stringify(prepared));
  assert.deepEqual((await e.store.getProject(e.binding)).doc.scenes, e.doc.scenes);
});

check('the model is offered add_slide but never insert_slide', async t => {
  assert.ok(CONTENT_TOOLS.includes('add_slide'));
  assert.equal(CONTENT_TOOLS.includes('insert_slide'), false);
  assert.ok(semanticToolCatalog().some(tool => tool.name === 'insert_slide'), 'insert_slide exists for plans');
});

check('a rewrite replaces a slide in place, keeping what the person added, on approval', async t => {
  let e;
  e = await hostScenario(t, { handler: (req, res) => respond([{ tool: 'rewrite_slide', args: { baseRevision: 0, slideId: e.doc.scenes[0].id,
    slide: { title: 'A sharper title', blocks: [{ kind: 'text', text: 'One clear point.' }] } } }])(req, res) });
  // The person added a note of their own to that slide first.
  const { createDocument } = await import('../packages/model/engine.ts');
  const doc = await createDocument(structuredClone(e.doc.scenes));
  const target = { id: 'h-0000000000aa', kind: 'text', x: 9, y: 6, w: 3, h: 0.5, z: 0, provenance: 'human', paragraphs: [{ runs: [{ text: 'My own note', size: 14, color: '111111' }] }] };
  await doc.apply({ id: 'add-1', slideId: e.doc.scenes[0].id, op: { type: 'element.add', element: target }, baseRevision: 0, actor: 'human' });
  const moved = await e.store.saveProject({ owner: e.owner, id: e.doc.id, baseRevision: 0, title: e.doc.title, scenes: doc.snapshot().scenes });
  assert.equal(moved.status, 'saved');
  e.doc = moved.doc;
  await e.submit();
  const policy = createAccountHostPolicy({ resolve: async () => ({ backend: { type: 'openai-compatible', baseURL: e.baseURL, apiKey: 'k', providerId: 'openai', billingOwner: 'user' }, model: 'm' }) });
  const run = () => createAutoHostPickup(e.store, policy).pickup({ owner: e.owner }, pickupInput());
  const prepared = await run();
  assert.equal(prepared.results[0].turnState, 'awaiting-decision', JSON.stringify(prepared));
  const state = await e.service.read(e.binding);
  assert.deepEqual(state.turns[0].proposal.slides.map(s => s.replaces), [true]);
  assert.equal((await e.service.decide(e.binding, decision(state, state.turns[0]))).ok, true);
  assert.equal((await run()).results[0].runStatus, 'succeeded');
  const after = (await e.store.getProject(e.binding)).doc;
  assert.equal(after.scenes.length, e.doc.scenes.length, 'replaced, not added');
  assert.equal(after.scenes[0].id, e.doc.scenes[0].id, 'same slide, same place');
  assert.ok(JSON.stringify(after.scenes[0].elements).includes('One clear point.'));
  assert.ok((await validateScene(after.scenes[0])).ok);
  const kept = after.scenes[0].elements.find(el => el.id === target.id);
  assert.ok(kept, 'their note is still on the slide');
  assert.deepEqual([kept.x, kept.y], [9, 6], 'where they put it');
});

test('Project files: the Assistant can list and read them, a page at a time, only when the host grants it', async () => {
  const { createToolSession } = await import('../packages/tools/session.ts');
  const { createDocument } = await import('../packages/model/engine.ts');
  const { blankSlide } = await import('../packages/editor/scene-text.js');
  const scene = blankSlide();
  const base = { document: await createDocument([scene]), projectId: 'p1', ownerId: 'o', actorId: 'o', agentId: 'a', mode: 'inspect', readableSlides: [scene.id], editableTargets: [], selection: [] };
  const text = 'x'.repeat(30000);
  const files = {
    list: async () => [{ id: 'file_1', name: 'Report.docx', kind: 'docx', role: 'source-of-truth', chars: text.length }],
    read: async (fileId, offset, limit) => fileId === 'file_1' ? { id: 'file_1', name: 'Report.docx', role: 'source-of-truth', text: text.slice(offset, offset + limit), offset, nextOffset: offset + limit < text.length ? offset + limit : null } : null,
  };
  const without = createToolSession(base);
  assert.equal(without.catalog().some(t => t.name === 'list_files'), false, 'not offered without a grant');
  assert.equal((await without.execute({ tool: 'list_files', args: {} })).code, 'forbidden');
  const withFiles = createToolSession({ ...base, files });
  assert.ok(withFiles.catalog().some(t => t.name === 'read_file'));
  const listed = await withFiles.execute({ tool: 'list_files', args: {} });
  assert.deepEqual(listed.data.files, [{ fileId: 'file_1', name: 'Report.docx', kind: 'docx', role: 'source-of-truth', chars: 30000 }]);
  const page = await withFiles.execute({ tool: 'read_file', args: { fileId: 'file_1' } });
  assert.equal(page.ok, true);
  assert.ok(page.data.text.length <= 16000 && page.data.nextOffset === page.data.text.length, 'a page that fits the result budget, and where to go next');
  assert.equal((await withFiles.execute({ tool: 'read_file', args: { fileId: 'nope' } })).ok, false);
});

check('a turn offers the project\'s file tools to the model', async t => {
  const e = await scenario(t, next);
  await e.run();
  const names = e.seen[0].body.tools.map(x => x.function.name);
  assert.ok(names.includes('list_files') && names.includes('read_file'), names.join(','));
});

check('a layout change the project cannot lay out is refused, nothing proposed', async t => {
  let e;
  // These slides were not compiled from a stored intent, so no layout applies.
  e = await hostScenario(t, { handler: (req, res) => respond([{ tool: 'change_layout', args: { baseRevision: 0, slideId: e.doc.scenes[0].id, layout: 'hub' } }])(req, res) });
  await e.submit();
  const policy = createAccountHostPolicy({ resolve: async () => ({ backend: { type: 'openai-compatible', baseURL: e.baseURL, apiKey: 'k', providerId: 'openai', billingOwner: 'user' }, model: 'm' }) });
  await createAutoHostPickup(e.store, policy).pickup({ owner: e.owner }, pickupInput());
  const state = await e.service.read(e.binding);
  assert.notEqual(state.turns[0].state, 'awaiting-decision');
  assert.deepEqual((await e.store.getProject(e.binding)).doc.scenes, e.doc.scenes);
  assert.ok(e.seen[0].body.tools.some(x => x.function.name === 'change_layout'), 'offered to the model');
});

check('a run of slides in one proposal lands in order on one approval', async t => {
  const e = await scenario(t, (env) => ({ ...next(env), slides: [...next(env).slides,
    { title: 'Measure the baseline', blocks: [{ kind: 'text', text: 'Record today\'s numbers first.' }] },
    { title: 'Report back', blocks: [{ kind: 'list', items: ['What changed', 'What it cost', 'What next'] }] },
  ] }));
  const prepared = await e.run();
  assert.equal(prepared.results[0].turnState, 'awaiting-decision', JSON.stringify(prepared));
  const state = await e.service.read(e.binding);
  assert.deepEqual(state.turns[0].proposal.slides.map(s => [s.position, s.title]), [[2, 'Next steps'], [3, 'Measure the baseline'], [4, 'Report back']]);
  assert.deepEqual((await e.store.getProject(e.binding)).doc.scenes, e.doc.scenes, 'nothing changes before approval');
  assert.equal((await e.service.decide(e.binding, decision(state, state.turns[0]))).ok, true);
  assert.equal((await e.run()).results[0].runStatus, 'succeeded');
  const after = (await e.store.getProject(e.binding)).doc;
  assert.equal(after.scenes.length, e.doc.scenes.length + 3);
  const titles = after.scenes.slice(1, 4).map(sc => JSON.stringify(sc.elements));
  assert.ok(titles[0].includes('Next steps') && titles[1].includes('Measure the baseline') && titles[2].includes('Report back'), 'in the order proposed');
  for (const sc of after.scenes.slice(1, 4)) assert.ok((await validateScene(sc)).ok);
});

// What a real model sent (Nemotron 3.5, 2026-12-22): the nested argument as
// JSON text, usually with a stray closing mark after it.
const rawCall = (args, id = 'call-1') => { const body = wire('openai-compatible', [{ tool: 'get_project', args: {} }]);
  body.choices[0].message.tool_calls[0] = { id, type: 'function', function: { name: 'add_slide', arguments: JSON.stringify(args) } }; return body; };
const sending = (t, bodies) => hostScenario(t, { handler: (_req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(bodies.length > 1 ? bodies.shift() : bodies[0])); } });
const work = e => createAutoHostPickup(e.store, createAccountHostPolicy({ resolve: async () => ({ backend: { type: 'openai-compatible', baseURL: e.baseURL, apiKey: 'k', providerId: 'openai', billingOwner: 'user' }, model: 'm' }) })).pickup({ owner: e.owner }, pickupInput());

check('slides sent as JSON text are read as the slides they are', async t => {
  const bodies = []; const e = await sending(t, bodies); const args = next(e);
  const [slide] = args.slides; slide.blocks[0].label = '';
  bodies.push(rawCall({ ...args, slides: JSON.stringify(args.slides) + '}]' }));
  await e.submit();
  assert.equal((await work(e)).results[0].turnState, 'awaiting-decision'); assert.equal(e.seen.length, 1);
});
check('one garbled answer is asked for again; a second ends the turn with the reason', async t => {
  const bodies = []; const e = await sending(t, bodies); const args = next(e);
  const garbled = rawCall({ ...args, slides: JSON.stringify(args.slides).slice(0, -4) });
  bodies.push(garbled, rawCall(args, 'call-2'));
  await e.submit();
  assert.equal((await work(e)).results[0].turnState, 'awaiting-decision'); assert.equal(e.seen.length, 2);

  const twice = await sending(t, [garbled]); await twice.submit(); await work(twice);
  assert.equal(twice.seen.length, 2, 'asked again once, never more');
  const { state, code } = (await twice.service.read(twice.binding)).turns[0];
  assert.deepEqual([state, code], ['refused', 'invalid-response']);
});
check('a slide wholly in the message leaves the model no reason to read it again', async t => {
  const e = await scenario(t, next); await e.run();
  const names = e.seen[0].body.tools.map(x => x.function.name), sent = JSON.parse(e.seen[0].body.messages[1].content);
  const whole = sent.context.some(c => c.query.tool === 'get_slide' && c.data.nextOffset === null);
  assert.equal(names.includes('get_slide'), !whole); assert.equal(sent.revision, 0);
  assert.ok(names.includes('add_slide') && names.includes('edit_content'));
});
check('stray closing marks are passed over; anything that would change the content is not guessed at', async t => {
  const { prepareExchange, parseProviderExchange } = await import('../packages/agent/provider.ts');
  const { endpoint, context } = await import('./v2-provider-fixture.js');
  const { provider } = await endpoint(t, 'openai-compatible'), { context: ctx } = await context();
  const read = slides => { const r = parseProviderExchange(provider.profile, prepareExchange(provider.profile, ctx),
    rawCall({ baseRevision: 0, afterSlideId: null, slides })); return r.ok ? JSON.parse(JSON.stringify(r.calls[0].request.args.slides)) : r.code; };
  const good = [{ title: 'Say "no" to }] here', blocks: [{ kind: 'text', text: 'One \\ two' }] }], text = JSON.stringify(good);
  for (const sent of [text, text + ']', text + '}>', text.replace('"}]}]', '"}]]}]')]) assert.deepEqual(read(sent), good, sent);
  for (const sent of [text.slice(0, -1), text + ' and more', '[' + text, text.replace('"kind":"text"', '"kind":"context"')]) assert.equal(read(sent), 'invalid-response', sent);
});
check('a figure the deck and the request never mention is pointed out before the decision', async t => {
  const e = await scenario(t, env => ({ ...next(env), slides: [{ title: 'Downtime', blocks: [{ kind: 'text', text: 'Shorter by 3.5 months, over 12,000 trips and 2 lanes.' }] }] }));
  await e.run();
  assert.deepEqual((await e.service.read(e.binding)).turns[0].proposal.unsourced, ['3.5', '12000']);
  const { unsourcedFigures } = await import('../packages/agent/turn-store.ts');
  const plan = { steps: [{ tool: 'edit_content', args: { edits: [{ kind: 'text', text: 'Down 40.3% in 1994' }, { kind: 'table', rows: [['Cost', '77']] }, { kind: 'chart', categories: ['A'], series: [{ name: 'S', values: [55] }] }] } }] };
  const deck = [{ elements: [{ paragraphs: [{ runs: [{ text: 'cuts downtime by 40.3%' }] }], x: 1994 }] }];
  assert.deepEqual(unsourcedFigures(plan, deck, 'Use 77'), ['1994', '55'], 'geometry is not a source');
});

// What a real model got wrong over a whole deck (Nemotron 3.5, 2026-12-23).
const toolCall = (name, args, id) => { const body = rawCall(args, id); body.choices[0].message.tool_calls[0].function = { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) }; return body; };
check('a refused edit is asked for again with the reason, then ends the turn', async t => {
  const good = { baseRevision: 0, edits: [{ kind: 'text', slideId: 's1', elementId: 'text', paragraphIndex: 0, runIndex: 0, text: 'Shorter ' }] };
  const lost = { ...good, edits: [{ ...good.edits[0], paragraphIndex: 40 }] };
  const e = await sending(t, [toolCall('edit_content', lost, 'c1'), toolCall('edit_content', good, 'c2')]); await e.submit();
  assert.equal((await work(e)).results[0].turnState, 'awaiting-decision');
  assert.equal(e.seen[0].body.messages[0].content.includes('refused'), false); assert.match(e.seen[1].body.messages[0].content, /last edits were refused/);
  const twice = await sending(t, [toolCall('edit_content', lost, 'c1'), toolCall('edit_content', lost, 'c2')]); await twice.submit(); await work(twice);
  const [turn] = (await twice.service.read(twice.binding)).turns; assert.deepEqual([turn.state, turn.code, twice.seen.length], ['refused', 'tool-refused', 2]);
  const outside = await sending(t, [toolCall('edit_content', { ...good, edits: [{ ...good.edits[0], slideId: 's2', elementId: 'other' }] }, 'c1')]); await outside.submit(); await work(outside);
  assert.equal(outside.seen.length, 1, 'an edit outside the grant is not asked for again');
});
check('edits sent as text are read whole or not at all', async t => {
  const edits = JSON.stringify([{ kind: 'text', slideId: 's1', elementId: 'text', paragraphIndex: 0, runIndex: 0, text: 'Shorter ' }]);
  const e = await sending(t, [toolCall('edit_content', { baseRevision: 0, edits }, 'c1')]); await e.submit();
  assert.equal((await work(e)).results[0].turnState, 'awaiting-decision'); assert.equal(e.seen.length, 1);
  const cut = await sending(t, [toolCall('edit_content', { baseRevision: 0, edits: edits + ', {"kind": "text"}]' }, 'c1'), toolCall('edit_content', { baseRevision: 0, edits }, 'c2')]); await cut.submit(); await work(cut);
  assert.equal(cut.seen.length, 2); assert.match(cut.seen[1].body.messages[0].content, /never quoted text/);
});
check('a slide in an answer is called by its place, not by its id', async () => {
  const { withPositions } = await import('../packages/agent/provider-run.ts');
  const scenes = [{ id: 'legacy-s12' }, { id: 'legacy-s1' }, { id: 'a-26a77fd83bf0' }, { id: 's2' }];
  assert.equal(withPositions('See **legacy-s1**, legacy-s12 and (a-26a77fd83bf0).', scenes), 'See **slide 2**, slide 1 and (slide 3).');
  assert.equal(withPositions('The s2 cell, legacy-s123 and my-legacy-s1 stay.', scenes), 'The s2 cell, legacy-s123 and my-legacy-s1 stay.');
});
