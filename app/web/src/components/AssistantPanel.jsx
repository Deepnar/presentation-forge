import { useEffect, useRef, useState } from 'react';
import { createAssistantApi } from '../lib/v2assistant.js';
import { createAssistantController } from '../lib/assistantController.js';
import { projectSessionKey } from '../lib/v2project.js';
import ActionMenu from './ActionMenu.jsx';
import { Button, ConfirmModal, Working } from './ui.jsx';
import { MoreIcon, SendIcon } from './icons.jsx';
const active = turn => ['submitted', 'preparing'].includes(turn.state) || turn.state === 'approved' && ['queued', 'running'].includes(turn.run?.status);
const messages = {
  'session-changed': 'Your session changed. Reopen this project after signing in.',
  'pending-data': 'Apply or cancel the chart or table you are changing first.',
  'pending-title': 'Finish or cancel the project title edit first.',
  'save-blocked': 'The presentation could not be saved. Your message and edits are kept.',
  'stale-project': 'The presentation has changed since. Reject this one and ask again.',
  'stale-conversation': 'The conversation changed. Look again before you retry.',
  'stale-generation': 'The chat was cleared somewhere else. Refresh to see it.',
  'read-only': 'Open the presentation in edit mode to send or approve changes.',
  'scope-limit': 'That is too much at once. Name the slides you mean, or select fewer objects.',
  'invalid-scope': 'What you had selected has changed. Select it again.',
  'invalid-message': 'Enter a message of at most 16,000 characters.',
  'host-disabled': 'The Assistant is turned off on this server. Your message is saved.',
  'host-busy': 'The server is busy. Your message is kept; try again shortly.',
  'wake-cooldown': 'A little too quick. Your message is kept; try again in a moment.',
  'wake-capacity': 'The server is full. Your message is kept; try again later.',
};
// What a turn is doing, and why one stopped, in words a person can act on —
// never the internal code alone.
const STATES = {
  submitted: 'Sent', preparing: 'Working on it…', 'awaiting-decision': 'Proposal ready', complete: 'Done',
  refused: "Couldn't do this", 'needs-user-action': 'Needs you', cancelled: 'Cancelled', expired: 'Expired',
  rejected: 'Rejected',
};
const RUNS = { pending: 'Applying…', queued: 'Applying…', running: 'Applying…', succeeded: 'Applied', failed: "Couldn't apply" };
const REASONS = {
  'host-misconfigured': 'No AI connection is set up for this account. Add one in Settings, or install a local model.',
  'host-disabled': 'The Assistant is turned off on this server.',
  'provider-unavailable': "The AI service didn't answer. Try again in a moment.",
  timeout: 'The AI took too long. Try again, or ask about less at once.',
  'rate-limited': 'You have reached your AI limit for today. Raise the daily limit in your account, or try again later.',
  unauthorized: 'The AI key was refused. Check it in Settings.',
  'context-too-large': 'That is too much to send at once. Select fewer slides or objects.',
  'invalid-response': "The AI's answer couldn't be used. Try asking another way.",
  truncated: "The AI's answer was cut off. Try asking for less at once.",
  'response-too-large': "The AI's answer was too long to use. Try asking for less at once.",
  'owner-ineligible': 'Confirm your email address to use the Assistant.',
  'stale-project': 'The presentation changed since this was proposed. Send the request again.',
};
export function turnStatus(turn) {
  const state = turn.state === 'approved' ? (RUNS[turn.run?.status ?? 'pending'] ?? 'Applying…') : STATES[turn.state] ?? turn.state.replaceAll('-', ' ');
  const code = turn.state === 'approved' ? turn.run?.code : turn.code;
  return { state, reason: code ? REASONS[code] ?? `Stopped (${code}).` : null };
}
function ProposedContent({ edit }) {
  if (edit.kind === 'text') return <p className="whitespace-pre-wrap">{edit.text}</p>;
  const rows = edit.kind === 'chart' ? (edit.categories ?? []).map((category, index) =>
    [category, ...(edit.series ?? []).map(series => series.values[index])]) : edit.rows ?? [];
  return <div className="max-h-44 max-w-full overflow-auto"><table className="border-collapse text-left text-caption">
    {edit.kind === 'chart' && <thead><tr>{['Category', ...(edit.series ?? []).map(series => series.name)].map((label, i) => <th key={i} className="border border-line px-1.5 py-1">{label}</th>)}</tr></thead>}
    <tbody>{rows.map((row, i) => <tr key={i}>{row.map((value, j) => <td key={j} className="border border-line px-1.5 py-1">{String(value)}</td>)}</tr>)}</tbody>
  </table></div>;
}
// What can be asked, for a conversation that has not begun.
const IDEAS = ['Make this slide shorter', 'Add an example after this slide', 'Say this in simpler words'];
export default function AssistantPanel({ projectId, active: shown, writable, blockReason, handover = null, askAbout = null, onRefused = () => {}, intent, preview, bridge, register, onInspector, onHistory }) {
  const [state, setState] = useState(null), [scope, setScope] = useState('slide'), [confirmClear, setConfirmClear] = useState(false);
  const [newMessages, setNewMessages] = useState(false);
  const controller = useRef(null), timeline = useRef(null), nearBottom = useRef(true), composer = useRef(null);
  const latest = useRef({ bridge, intent, scope, writable }); latest.current = { bridge, intent, scope, writable, shown };
  useEffect(() => {
    const token = projectSessionKey();
    const api = createAssistantApi({ projectId, token });
    const c = createAssistantController({ api,
      bridge: { settle: options => latest.current.bridge.settle(options), syncSaved: options => latest.current.bridge.syncSaved(options) },
      onChange: setState });
    controller.current = c;
    const unregister = register(c);
    void c.start();
    const session = () => { c.checkSession(); };
    const visibility = () => c.setVisible(!document.hidden && latest.current.shown);
    const interval = setInterval(session, 1000);
    window.addEventListener('storage', session); window.addEventListener('focus', session);
    document.addEventListener('visibilitychange', visibility);
    return () => { unregister(); c.dispose(); controller.current = null; clearInterval(interval);
      window.removeEventListener('storage', session); window.removeEventListener('focus', session); document.removeEventListener('visibilitychange', visibility); };
  }, [projectId, register]);
  useEffect(() => { controller.current?.setVisible(shown && !document.hidden); }, [shown]);
  const turns = [...(state?.older ?? []), ...(state?.page?.turns ?? [])];
  const last = turns.at(-1), signature = `${last?.id ?? ''}:${last?.state ?? ''}:${last?.reply ?? ''}:${last?.run?.status ?? ''}`;
  useEffect(() => {
    const node = timeline.current;
    if (node && nearBottom.current) { node.scrollTop = node.scrollHeight; setNewMessages(false); }
    else if (node) setNewMessages(true);
  }, [signature]);
  // Asked from the bar beside a selection: it is about that.
  // A ready-made request goes at once, and what was being written comes back.
  const asked = useRef(null);
  useEffect(() => {
    if (!askAbout) return;
    if (state?.busy) { onRefused(); return; }
    setScope('selection');
    if (askAbout.send) { asked.current = { text: askAbout.send, before: state?.draft ?? '' }; return; }
    if (askAbout.write && !state?.draft) controller.current?.setDraft(askAbout.write);
    requestAnimationFrame(() => { const n = composer.current; n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); });
  }, [askAbout]);
  useEffect(() => {
    const ask = asked.current;
    if (!ask || !state || state.status !== 'ready' || state.busy || scope !== 'selection') return;
    if (state.draft !== ask.text) { controller.current?.setDraft(ask.text); return; }
    asked.current = null;
    if (writable && state.available && !blockReason && !preview('selection', ask.text).error) void send().then(() => { if (ask.before && !controller.current?.hasDraft()) controller.current?.setDraft(ask.before); });
  });
  // Opened, it stands at the newest message.
  useEffect(() => { if (shown && timeline.current) { nearBottom.current = true; timeline.current.scrollTop = timeline.current.scrollHeight; } }, [shown, state === null]);
  // A message sent from the chat is sent on here as soon as it can be. If it
  // cannot, it stays in the box, where the panel says why.
  const given = useRef(null), filled = useRef(null);
  useEffect(() => {
    if (!handover || given.current === handover || !state || state.status !== 'ready' || state.busy) return;
    if (state.draft !== handover) {
      // Changed since it was filled in: the person has taken over.
      if (filled.current === handover) { given.current = handover; return; }
      filled.current = handover;
      // The chat has no current slide: without a number it means the deck.
      if (preview('slide', handover).scopeMode === 'slide') setScope('deck');
      controller.current?.setDraft(handover); return;
    }
    if (!state.available || !writable || blockReason) { if (!state.available) given.current = handover; return; }
    given.current = handover;
    void send();
  });
  if (!state) return null;
  const sessionMissing = !projectSessionKey();
  const scopeInfo = preview(scope, state.draft);
  const blocked = !writable || !state.available || state.status !== 'ready' || Boolean(state.busy) || Boolean(blockReason) || Boolean(scopeInfo.error);
  async function send(event) {
    event?.preventDefault(); if (blocked) return;
    const about = preview(scope, state.draft);
    await controller.current?.send({ ...intent(), scopeMode: about.scopeMode, slideIds: about.slideIds });
  }
  async function download() {
    const value = await controller.current?.export(); if (!value) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `${projectId}.conversation.json`; a.click(); URL.revokeObjectURL(url);
  }
  const said = sessionMissing ? 'Sign in to use the Assistant.' : state.status === 'expired' ? messages['session-changed'] : state.status === 'loading' ? 'Loading saved conversation…' : !state.available ? 'The Assistant is disabled on this host. The conversation is kept.' : state.busy === 'wake' ? 'Sent' : state.busy ? 'Sending…' : state.notice ?? 'Nothing changes until you approve it.';
  const quiet = !sessionMissing && state.available && state.status === 'ready';
  return (
    <div data-assistant-panel className="flex h-full min-h-0 flex-col gap-3" onKeyDown={event => {
      if (event.key !== 'Escape') event.stopPropagation();
    }}>
      <p role="status" aria-live="polite" data-assistant-status className={quiet ? 'sr-only' : 'flex-none text-ui text-fg-muted'}>{said}</p>
      {state.error && <div role="alert" data-assistant-error className="arrive flex-none rounded-md bg-danger/10 p-3 text-sm text-danger">
        {messages[state.error] ?? REASONS[state.error] ?? `That did not go through (${state.error}).`}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" onClick={() => controller.current?.refresh()}>Refresh</Button>
          {state.error === 'pending-data' && <Button size="sm" variant="outline" onClick={onInspector}>Open Format</Button>}
        </div>
      </div>}
      {state.pendingSaved && <div role="status" className="arrive flex-none rounded-md bg-sunken p-3 text-sm">
        The Assistant's changes are saved. Yours are kept.
        <Button size="sm" variant="outline" className="mt-2" onClick={() => controller.current?.reloadSaved()}>Show them</Button>
      </div>}
      <div ref={timeline} data-assistant-timeline aria-label="Conversation" tabIndex={0} className="-mx-1 min-h-0 flex-1 overflow-y-auto break-words px-1 text-sm" onScroll={event => {
        const n = event.currentTarget; nearBottom.current = n.scrollHeight - n.scrollTop - n.clientHeight < 48;
        if (nearBottom.current) setNewMessages(false);
      }}>
        {state.offset > 0 && <Button size="sm" className="mx-auto flex" onClick={() => controller.current?.older()}>Earlier messages</Button>}
        {!turns.length && <div className="settle flex h-full flex-col justify-end gap-2 pb-1">
          {IDEAS.map(idea => <button key={idea} type="button" className="idea" onClick={() => { controller.current?.setDraft(idea); composer.current?.focus(); }}>{idea}</button>)}
        </div>}
        {turns.map(turn => { const { state: now, reason } = turnStatus(turn); return <article key={turn.id} data-assistant-turn={turn.id} className="arrive mb-6 last:mb-1">
          <p className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap rounded-card rounded-br-sm bg-sunken px-3.5 py-2.5 text-fg">{turn.request}</p>
          {turn.reply && <p className="mt-3 whitespace-pre-wrap leading-relaxed text-fg">{turn.reply}</p>}
          <div data-turn-status={turn.state} data-turn-code={turn.code ?? turn.run?.code ?? undefined} className="mt-2">
            {active(turn) ? <Working onStop={state.busy && state.busy !== 'wake' ? null : () => controller.current?.cancel(turn)}>{now}</Working>
              : <span className={turn.state === 'complete' ? 'sr-only' : 'text-ui text-fg-muted'}>{now}</span>}
          </div>
          {reason && <p className="mt-0.5 text-ui text-amber" data-turn-reason>{reason}</p>}
          {turn.proposal && <details open={turn.state === 'awaiting-decision'} className="mt-2 rounded-card border border-line bg-panel">
            <summary className="cursor-pointer px-3.5 py-2.5 text-ui font-semibold">What changes</summary>
            <ul className="space-y-3 px-3.5 pb-3">{(turn.proposal.edits ?? []).map((edit, index) => <li key={index}>
              <span className="text-ui font-medium text-fg-muted">{bridge.describe(edit)}</span>
              <ProposedContent edit={edit} />
            </li>)}
            {(turn.proposal.slides ?? []).map((added, index) => <li key={`slide-${index}`} data-proposed-slide={added.position}>
              <span className="text-ui font-medium text-fg-muted">{added.replaces ? `Rewritten slide ${added.position}` : `New slide ${added.position}`}</span>
              <p className="font-medium">{added.title}</p>
              {(added.text ?? []).map((line, at) => <p key={at} className="mt-0.5 whitespace-pre-wrap text-fg-muted">{line}</p>)}
            </li>)}</ul>
            {turn.state === 'awaiting-decision' && <div className="border-t border-line p-3">
              {turn.proposal.unsourced?.length > 0 && <p className="mb-2 text-ui text-amber" data-unsourced>Check first: {turn.proposal.unsourced.join(', ')} {turn.proposal.unsourced.length === 1 ? 'is' : 'are'} not in this deck or your message.</p>}
              <div className="flex gap-2">
                <Button size="sm" variant="primary" className="flex-1" disabled={blocked} onClick={() => controller.current?.decide(turn, 'approve', { generation: state.page.generation, revision: state.page.revision })}>Approve</Button>
                <Button size="sm" variant="outline" className="flex-1" disabled={Boolean(state.busy)} onClick={() => controller.current?.decide(turn, 'reject', { generation: state.page.generation, revision: state.page.revision })}>Reject</Button>
              </div>
            </div>}
          </details>}
          {active(turn) && !state.busy && (state.error || state.notice?.startsWith('Observation paused')) && <Button size="sm" variant="outline" className="mt-2" disabled={!state.available || !writable} onClick={() => controller.current?.retry(turn)}>Try again</Button>}
          {turn.run?.status === 'succeeded' && <Button size="sm" className="-ml-3 mt-1" onClick={onHistory}>Go back to before this</Button>}
        </article>; })}
      </div>
      {newMessages && <Button size="sm" variant="outline" className="arrive mx-auto flex-none rounded-full!" onClick={() => { nearBottom.current = true; timeline.current.scrollTo({ top: timeline.current.scrollHeight, behavior: 'smooth' }); setNewMessages(false); }}>New messages ↓</Button>}
      <form className="flex-none" onSubmit={send}>
        {(blockReason || scopeInfo.error) && <p role="status" className="mb-2 text-ui text-amber">{messages[blockReason ?? scopeInfo.error] ?? 'Look at what is selected before sending.'}</p>}
        <div className="chat-box">
          <label htmlFor={`assistant-message-${projectId}`} className="sr-only">Message</label>
          <textarea id={`assistant-message-${projectId}`} ref={composer} value={state.draft} disabled={Boolean(state.busy) || state.status === 'expired' || !writable} rows={2} placeholder={writable ? 'Ask for a change' : 'Choose Edit to ask for a change'}
            onChange={event => controller.current?.setDraft(event.target.value)} onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !event.isComposing) { event.preventDefault(); void send(); }
            }} />
          <div className="flex items-center gap-1">
            <select aria-label="Assistant scope" value={scope} disabled={Boolean(state.busy)} onChange={event => setScope(event.target.value)} className="pill-select">
              <option value="slide">This slide</option><option value="selection">What I selected</option><option value="deck">Every slide</option>
            </select>
            {scopeInfo.scopeMode === 'slides' && <span className="arrive truncate text-ui text-fg-muted">Slide{scopeInfo.positions.length > 1 ? 's' : ''} {scopeInfo.positions.join(', ')}</span>}
            <span className="flex-1" />
            <ActionMenu label="Conversation" disabled={!state.page || Boolean(state.busy)} data-assistant-menu className="press grid h-8 w-8 place-items-center rounded-full text-fg-muted transition-colors hover:bg-hover hover:text-fg" items={[
              { key: 'export', label: 'Export chat', onSelect: download },
              { key: 'clear', label: 'Clear chat', danger: true, onSelect: () => setConfirmClear({ generation: state.page.generation, revision: state.page.revision }) },
            ]}><MoreIcon className="h-4 w-4" /></ActionMenu>
            <button type="submit" aria-label="Send" title="Send" className="send-button press" disabled={blocked || !state.draft.trim()}><SendIcon className="h-4 w-4" /></button>
          </div>
        </div>
      </form>
      {confirmClear && <ConfirmModal title="Clear the chat?" body="The messages are removed. Your slides stay as they are." confirmLabel="Clear chat" danger
        onCancel={() => setConfirmClear(false)} onConfirm={async () => { setConfirmClear(false); await controller.current?.clear(confirmClear); }} />}
    </div>
  );
}
