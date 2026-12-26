import { opener } from "../lib/openers.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { Button } from "../components/ui.jsx";
import { ArrowDownIcon, ChevronDown, CloseIcon, LayoutIcon, NotesIcon, SlideIcon, UploadIcon } from "../components/icons.jsx";
import DeckThumb from "../components/DeckThumb.jsx";
import { HandoffError } from "../components/OpenInEditor.jsx";
import SlideTypes, { drawnTypes } from "../components/SlideTypes.jsx";
import ChatBox from "../components/chat/ChatBox.jsx";
import ChatHead from "../components/chat/ChatHead.jsx";
import ProjectPick from "../components/chat/ProjectPick.jsx";
import ModelPicker from "../components/chat/ModelPicker.jsx";
import BriefCard, { BriefNote } from "../components/chat/BriefCard.jsx";
import FileRow from "../components/chat/FileRow.jsx";
import FileTile from "../components/chat/FileTile.jsx";
import { LookDialog } from "../components/chat/BriefEditors.jsx";
import { fileAsked, isPicture, sentFile, smallPicture } from "../lib/chatFiles.js";
import OutlineCard from "../components/chat/OutlineCard.jsx";
import RunCard from "../components/chat/RunCard.jsx";
import FormatsDialog from "../components/chat/FormatsDialog.jsx";
import { openQuestions, pipelineArgs, withAnswers, withDefaults, setField } from "../../../../packages/brief/brief.js";
import { briefOf, documentsOf, keptOf, nameOf, withUsualTheme, wordsOf } from "../lib/chatBrief.js";
import { askBeside, handOver, takeBeside, takeHandover } from "../lib/assistantHandover.js";
import { loadChats } from "../lib/chats.js";
import { cleanPlan } from "../lib/outline.js";
import { progressLabel } from "../lib/progress.js";
import { runs } from "../lib/runs.js";
import RecentWork from "../components/chat/RecentWork.jsx";
import { useEditorHandoff } from "../lib/useEditorHandoff.js";
import { useModels } from "../lib/useModels.js";
import { useStarts } from "../lib/useStarts.js";
import { usualTheme } from "../lib/usualTheme.js";
import { withBudgetRetry } from "../lib/budget.js";
import { useNarrow } from "../lib/viewport.js";

const now = () => new Date().toISOString();
let files = 0;

/** Where a chat stands: nothing said, being understood, an outline to agree on, or finished. */
export function phaseOf(chat) {
  if (chat.produced) return chat.kind === "report" ? "report" : "deck";
  if (chat.plan) return "outline";
  return chat.topic || chat.said?.length ? "brief" : "new";
}

export default function ChatView({ chat, onChatChanged, onPatchChat, onDeleteChat, onOpenDeck, onOpenReport, onDeckChanged, onOpenAccount, unverified = false, accountKey, name = "", example = "", onOpenProject, onAllProjects }) {
  const [input, setInput] = useState(chat.topic ? "" : example), [attached, setAttached] = useState([]);
  const [run, setRun] = useState(() => { const r = runs.get(chat.id); return r && !r.finished ? { label: r.status, step: r.step } : null; });
  const [error, setError] = useState(chat.error ?? "");
  const [answers, setAnswers] = useState(chat.answers ?? {});
  const [themes, setThemes] = useState([]), [types, setTypes] = useState({});
  const [draft, setDraft] = useState(chat.plan), [formats, setFormats] = useState(false), [choosing, setChoosing] = useState(false);
  const [deck, setDeck] = useState(null), [deckError, setDeckError] = useState(false), [reload, setReload] = useState(0);
  const [looking, setLooking] = useState(false);
  // The slides a first message is about, when it is not about new ones.
  const [target, setTarget] = useState(null);
  const [far, setFar] = useState(false);
  const models = useModels(), model = chat.model ?? "";
  const scroller = useRef(null), box = useRef(null), chatRef = useRef(chat), shown = useRef(false), resumed = useRef(false);
  const narrow = useNarrow("(width < 40rem)");
  const phase = phaseOf(chat), busy = Boolean(run), brief = phase === "new" ? null : chat.brief ?? (chat.said?.length ? null : briefOf(chat));
  const starts = useStarts({ onOpen: onOpenProject });
  useEffect(() => { chatRef.current = chat; }, [chat]);
  useEffect(() => { shown.current = true; return () => { shown.current = false; }; }, []);

  // The chat as it is stored: it may have been renamed or pinned since a run
  // began, and the run may outlive this view.
  const latest = () => loadChats(accountKey).find((c) => c.id === chat.id) ?? chatRef.current;
  const keep = (patch) => { const next = { ...latest(), ...patch, updatedAt: now() }; chatRef.current = next; onChatChanged(next); return next; };

  // A run belongs to the chat, not to the view that started it, so whoever
  // looks at the chat now follows it.
  useEffect(() => {
    const r = runs.get(chat.id);
    if (!r) return undefined;
    if (r.finished) { runs.end(chat.id); return undefined; }
    return follow();
  }, [chat.id]);
  function follow() {
    const onPatch = (patch) => {
      if (patch.finished) { setRun(null); if (patch.error) setError(patch.error); return; }
      if (patch.status != null) setRun({ label: patch.status, step: patch.step ?? null });
    };
    runs.subscribe(chat.id, onPatch);
    return () => runs.unsubscribe(chat.id, onPatch);
  }

  // One piece of work: it says how far it is, can be stopped, asks once more
  // when the day's limit is in the way, and leaves its error on the chat.
  function work(first, start) {
    setError(""); setRun({ label: first, step: null });
    runs.begin(chat.id, { abort: () => {}, status: first });
    const off = follow();
    const tell = { status: (p) => runs.update(chat.id, { status: progressLabel(p), step: p }) };
    const end = (err = null) => {
      const cancelled = err?.name === "AbortError", said = !err || cancelled ? "" : err.message;
      if (err) keep({ error: said || undefined });
      runs.finish(chat.id, { error: said, cancelled });
      off();
    };
    withBudgetRetry((allowOverrun) => { const j = start(allowOverrun, tell); runs.update(chat.id, { abort: j.abort }); return j.promise; }).then(() => end(), end);
  }
  const stop = () => { if (chat.plan && chat.deckSlug) api.stopGenerate(chat.deckSlug).catch(() => {}); runs.get(chat.id)?.abort?.(); };

  useEffect(() => {
    let live = true;
    api.allThemes().then((r) => live && setThemes(r.themes)).catch(() => {});
    api.types().then((r) => live && setTypes(r.descriptions ?? {})).catch(() => {});
    return () => { live = false; };
  }, []);
  useEffect(() => { setDraft(chat.plan); }, [chat.plan]);
  const themeLabel = (name) => themes.find((t) => t.name === name)?.label ?? (name.startsWith("my:") ? "Your own theme" : name.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" "));

  // What the server knows of the deck: whether it is being written somewhere
  // else, stopped halfway, or done.
  useEffect(() => {
    if (!chat.deckSlug || chat.kind === "report") return undefined;
    let live = true, timer = null;
    setDeckError(false);
    const look = () => api.deck(chat.deckSlug).then((r) => {
      if (!live) return;
      setDeck({ slug: chat.deckSlug, mode: r.meta?.mode, run: r.run ?? null });
      if (r.run?.active && !chatRef.current.produced) timer = setTimeout(look, 3000);
    }).catch(() => { if (live) setDeckError(true); });
    look();
    return () => { live = false; clearTimeout(timer); };
  }, [chat.deckSlug, chat.produced, busy, reload]);
  useEffect(() => { if (deck?.run?.active && !busy && !resumed.current && phase === "outline") { resumed.current = true; carryOn(); } }, [deck?.run?.active]);

  // Newest things are followed only by somebody already at the end.
  const atEnd = () => { const el = scroller.current; return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 200; };
  const toEnd = () => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  // A card taller than the window is met at its top, where reading starts.
  const toNewest = () => {
    const el = scroller.current, last = el?.firstElementChild?.lastElementChild;
    if (!last || last.offsetHeight < el.clientHeight - 48) return toEnd();
    el.scrollBy({ top: last.getBoundingClientRect().top - el.getBoundingClientRect().top - 16, behavior: "smooth" });
  };
  useEffect(() => {
    if (!scroller.current?.firstElementChild) return undefined;
    const seen = new ResizeObserver(() => setFar(!atEnd()));
    seen.observe(scroller.current.firstElementChild); seen.observe(scroller.current);
    return () => seen.disconnect();
  }, [phase === "new"]);
  useEffect(() => { if (atEnd() || phase === "outline") requestAnimationFrame(toNewest); }, [chat.said?.length, chat.turns?.length, phase, busy, error, Boolean(chat.brief)]);

  const change = (id, patch) => setAttached((all) => all.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  function addFiles(list, use = null) {
    for (const file of list) {
      const id = `f${++files}`, picture = isPicture(file);
      setAttached((all) => [...all, { id, name: file.name, reading: true, ...(picture ? { is: "picture" } : use && use !== "picture" ? { is: use, set: true } : {}) }]);
      if (picture) smallPicture(file).then((thumb) => change(id, { thumb }), () => {});
      api.stageBriefingUpload(file).then((r) => change(id, { reading: false, token: r.token, words: r.words, preview: r.preview, ...(r.thumb ? { thumb: r.thumb } : {}), ...(r.shows ? { shows: r.shows } : {}) }), (err) => change(id, { reading: false, error: err.message }));
    }
  }

  // Slides that exist are changed in the editor, so the message goes there.
  function sendTo(project, text) {
    handOver(project.id, text);
    Promise.resolve(onOpenProject(project.id)).then((opened) => { if (opened === false) takeHandover(project.id); });
  }

  function send() {
    const text = input.trim();
    if (phase === "new" && target) { if (text) sendTo(target, text); return; }
    if (busy || (!text && !attached.some((f) => f.token))) return;
    if (phase === "deck") { setInput(""); return askAssistant(text); }
    const documents = attached.filter((f) => f.token).map(sentFile);
    const earlier = chat.said ?? (chat.topic ? [{ text: chat.topic }] : []), said = [...earlier, { text, documents }];
    const first = nameOf(wordsOf(said), documentsOf(said));
    setInput(""); setAttached([]);
    read(keep({ said, topic: chat.topic || first, title: chat.title === "New chat" ? first : chat.title, error: undefined, ...(brief ? { brief } : {}) }));
  }

  // What was said, read into a brief. What the person set on the card stays.
  function read(c) {
    const title = nameOf(wordsOf(c.said), documentsOf(c.said));
    work("Reading your message…", (allowOverrun, tell) => api.understand({ words: wordsOf(c.said), documents: documentsOf(c.said).map(fileAsked), before: c.brief, model: model || undefined, allowOverrun }, {
      ...tell,
      result: ({ brief: found }) => {
        const u = c.look ? setField(found, "theme", c.look) : withUsualTheme(found, usualTheme()), topic = u.fields.topic?.value, named = u.fields.title?.value ?? topic;
        keep({ brief: u, topic: topic ?? c.topic, ...(named && latest().title === title ? { title: nameOf(named) } : {}), error: undefined });
      },
    }));
  }
  /** In the trial there is one thing it can answer, so any other leads there. */
  const seeExample = () => read(keep({ said: [{ text: example, documents: [] }], topic: example, title: nameOf(example), brief: undefined, error: undefined }));
  /** Without a model's reading, the words are the topic and the rest is on the card to fill. */
  const byHand = () => {
    const u = withDefaults({ words: wordsOf(chat.said), fields: {}, own: [], documents: documentsOf(chat.said).map(({ token, name, words, is = "material", shows }) => ({ token, name, words, is, shows })) });
    setError(""); keep({ brief: withUsualTheme(setField(u, "topic", wordsOf(chat.said) || nameOf("", documentsOf(chat.said))), usualTheme()), error: undefined });
  };

  // Told otherwise about a file, the message is read again with that in mind.
  function useFile(token, is) {
    const said = chat.said.map((s) => ({ ...s, documents: s.documents?.map((d) => (d.token === token ? { ...d, is: is ?? undefined, set: Boolean(is) } : d)) }));
    read(keep({ said, brief }));
  }

  const questions = brief && phase === "brief" ? openQuestions(brief) : [];
  function answer(id, a) { const next = { ...answers, [id]: a }; setAnswers(next); keep({ answers: next }); }

  function start() {
    const u = withAnswers(brief, Object.values(answers)), { makes, deck: deckArgs, report } = pipelineArgs(u, { model });
    keep({ brief: u, answers: undefined, topic: u.fields.topic.value, error: undefined });
    setAnswers({});
    api.saveBriefing(keptOf(u)).catch(() => { /* filled in again next time is all it costs */ });
    // A script is spoken over slides, so it brings them along.
    if (makes.every((m) => m === "report")) {
      return work("Starting…", (allowOverrun, tell) => api.createReport({ ...report, allowOverrun }, {
        ...tell, result: (d) => { keep({ kind: "report", produced: true, deckSlug: d.slug, title: nameOf(d.title ?? chat.title), error: undefined }); onDeckChanged?.(); },
      }));
    }
    return work("Starting…", (allowOverrun, tell) => api.createDeck({ ...deckArgs, allowOverrun }, {
      ...tell, plan: (d) => keep({ kind: "deck", plan: { ...d.plan, title: d.plan.title ?? u.fields.title?.value }, deckSlug: d.slug, unread: d.unread, title: nameOf(d.plan.title ?? chat.title), wanted: makes.filter((m) => m !== "deck"), error: undefined }),
    }));
  }

  const finished = (allowOverrun, tell) => ({
    ...tell,
    result: (r) => {
      const c = keep({ produced: true, deckSlug: r.slug ?? chat.deckSlug, error: undefined, ...(r.editor?.projectId ? { editorProjectId: r.editor.projectId } : {}) });
      onDeckChanged?.();
      // Shown at once, but only to somebody still on this chat.
      if (r.editor?.projectId && shown.current && !document.hidden) { askBeside(r.editor.projectId, c.wanted ?? []); keep({ wanted: [] }); onOpenProject(r.editor.projectId); }
    },
  });
  function approve() {
    const plan = cleanPlan(draft);
    if (!plan.slides.length) return;
    keep({ plan });
    work("Starting…", (allowOverrun, tell) => api.generate(chat.deckSlug, { plan, theme: (chat.brief ? chat.brief.fields.theme?.value : chat.briefing?.theme) || undefined, model: model || undefined, allowOverrun }, finished(allowOverrun, tell)));
  }
  const carryOn = () => work("Carrying on…", (allowOverrun, tell) => api.resumeGenerate(chat.deckSlug, { model: model || undefined, allowOverrun }, finished(allowOverrun, tell)));
  const finishOff = () => work("Finishing…", (allowOverrun, tell) => api.finalizeDeck(chat.deckSlug, { model: model || undefined, allowOverrun }, finished(allowOverrun, tell)));
  function backToBrief() {
    const old = chat.deckSlug;
    keep({ plan: null, deckSlug: null, brief: { ...brief, asked: true }, error: undefined });
    // Only an outline: nothing had been written for it.
    if (old) api.deleteDeck(old).then(onDeckChanged, () => {});
  }

  // A finished deck is changed in one place, by the editor's Assistant, which
  // shows what it wants to do and waits for a yes. A message typed here goes
  // there with the person.
  const asking = useRef(null);
  const handoff = useEditorHandoff({ slug: chat.deckSlug, mode: deck?.mode, accountKey, onOpenProject: (id) => {
    const { text, makes } = asking.current ?? {};
    asking.current = null;
    if (text) handOver(id, text);
    askBeside(id, makes ?? chatRef.current.wanted ?? []);
    return Promise.resolve(onOpenProject(id)).then((opened) => {
      if (opened === false) { takeHandover(id); takeBeside(id); return false; }
      const c = latest();
      keep({ wanted: [], ...(text ? { turns: [...(c.turns ?? []), { role: "user", text, at: now() }, { role: "assistant", text: "Sent to the Assistant in the editor.", at: now() }] } : {}) });
      return opened;
    });
  } });
  function askAssistant(text) {
    asking.current = { text };
    Promise.resolve(handoff.open()).then((opened) => {
      // It stays in the box when the editor could not be opened.
      if (!opened) { asking.current = null; setInput((typed) => typed || text); }
    });
  }
  const openWith = (makes) => { asking.current = makes ? { makes } : null; handoff.open(); };
  const canOpen = !busy && !unverified && deck?.slug === chat.deckSlug && handoff.state.status !== "opening" && handoff.state.status !== "expired";

  // A long or odd name would break the line it stands in.
  const first = name.trim().split(/\s+/)[0]?.length <= 14 ? name.trim().split(/\s+/)[0] : "";
  const line = useMemo(() => {
    const said = opener(first, { after: Number(sessionStorage.getItem("forge.opener") ?? -1) });
    sessionStorage.setItem("forge.opener", said.at);
    return said.text;
  }, [chat.id, first]);
  const picker = <ModelPicker models={models} value={model} disabled={busy} onPick={(m) => keep({ model: m || undefined })} onConnect={onOpenAccount} />;
  const chatBox = (big) => (
    <ChatBox big={big} inputRef={box} value={input} onChange={setInput} onSend={send} busy={busy} onStop={stop} disabled={unverified}
      files={phase === "deck" || (phase === "new" && target) ? null : attached} onAddFiles={addFiles} onFile={change}
      starts={phase === "new" && narrow ? [
        { key: "layout", label: "Choose a layout", icon: LayoutIcon, onSelect: () => setChoosing(true) },
        { key: "blank", label: "Blank slide", icon: SlideIcon, onSelect: () => starts.create("blank") },
      ] : []}
      onRemoveFile={(id) => setAttached((all) => all.filter((f) => f.id !== id))} onPowerPoint={phase === "new" ? starts.importPowerPoint : null}
      placeholder={unverified ? "Confirm your email address first" : phase === "new" && target ? "Say what to change in it" : phase === "new" ? (narrow ? "What is it about? Files help too" : "Say what it is about, and add any files you have") : phase === "deck" ? "Ask for a change to the slides" : "Add something, or change your mind"} />
  );
  const note = <p className="chat-note">Forged by AI, finished by you.<span className="max-sm:hidden"> Check the facts before you present.</span><span className="sm:hidden"> Check the facts.</span></p>;

  if (phase === "new") return (
    <div className="chat-page">
      <ChatHead chat={chat} />
      <div className="chat-fresh">
        <div className="settle">
          <h1 data-opener className="relative z-1 mb-10 text-balance sm:mb-16 text-center text-display-sm font-semibold tracking-[-0.025em] text-fg">{line}</h1>
          <div className="forge-box" data-lit={input.trim() ? "" : undefined}>
            <div className="box-tray">
              {chatBox(true)}
              <div className="box-row">
                <ProjectPick value={target} accountKey={accountKey} disabled={unverified} onPick={setTarget} onAll={onAllProjects} />
                {!target && <button type="button" data-chat-look={chat.look ?? ""} aria-haspopup="dialog" title="Choose the look" onClick={() => setLooking(true)} className="press model-pill"><span className="truncate">{chat.look ? themeLabel(chat.look) : "Look"}</span>{!chat.look && <ChevronDown className="h-3.5 w-3.5 flex-none" />}</button>}
                {!target && chat.look && <button type="button" aria-label="Let Forge choose the look" title="Let Forge choose the look" onClick={() => keep({ look: undefined })} className="press tap -ml-1.5 grid h-7 w-7 flex-none place-items-center rounded-full text-fg-faint hover:text-fg"><CloseIcon className="h-3.5 w-3.5" /></button>}
                <span className="flex-1" />
                {(!target || models.mode === "cloud") && picker}
              </div>
            </div>
          </div>
          <div className="relative z-1 mt-10 flex flex-wrap justify-center gap-2 max-sm:hidden">
            <StartChip icon={UploadIcon} data-import-pptx busy={starts.busy === "pptx"} disabled={starts.busy !== null} onPick={starts.importPowerPoint}>Open a PowerPoint</StartChip>
            <StartChip icon={LayoutIcon} data-create-layout disabled={starts.busy !== null} onClick={() => setChoosing(true)}>Choose a layout</StartChip>
            <StartChip icon={SlideIcon} data-create-blank busy={starts.busy === "blank"} disabled={starts.busy !== null} onClick={() => starts.create("blank")}>Blank slide</StartChip>
          </div>
          {starts.error && <p role="alert" className="mt-4 text-center text-sm text-danger">{starts.error}</p>}
          {starts.imported && <Imported result={starts.imported} onOpen={() => onOpenProject(starts.imported.project.id)} />}
        </div>
        {!starts.imported && <RecentWork accountKey={accountKey} onOpen={onOpenProject} onAll={onAllProjects} />}
      </div>
      <div className="px-4 pb-3">{note}</div>
      {looking && <LookDialog value={chat.look} onPick={(v) => { keep({ look: v || undefined }); setLooking(false); }} onClose={() => setLooking(false)} />}
      {choosing && <SlideTypes title="Choose a first slide" data-layout-chooser busy={starts.busy === "layout"} load={() => drawnTypes({ theme: chat.look || usualTheme() })} onClose={() => setChoosing(false)} onPick={(type) => starts.create("layout", type, chat.look || usualTheme())} />}
    </div>
  );

  const waiting = deck?.run && !deck.run.active && (deck.run.resumable || deck.run.needsFinalize) ? deck.run : null;
  const making = busy && phase === "outline";
  return (
    <div className="chat-page">
      <ChatHead chat={chat} onPatch={(patch) => onPatchChat(chat.id, patch)} onDelete={() => onDeleteChat(chat.id)} onOpen={phase === "deck" && canOpen ? () => openWith(null) : null} />
      <div ref={scroller} data-chat-thread className="chat-thread" onScroll={() => setFar(!atEnd())}>
        <div className="chat-column mx-auto w-full max-w-3xl space-y-5 px-4 pb-10 pt-4 sm:px-6">
          {(chat.said ?? [{ text: chat.topic }]).map((s, i) => <Said key={i} {...s} />)}
          {brief && phase === "brief" && !busy && <BriefCard u={brief} questions={questions} answers={answers} onAnswer={answer} onChange={(u) => keep({ brief: u, topic: u.fields.topic?.value ?? chat.topic })} onStart={start} onFormats={() => setFormats(true)} files={documentsOf(chat.said)} onFileUse={useFile} themeLabel={themeLabel} disabled={unverified} />}
          {brief && (phase !== "brief" || busy) && <BriefNote u={brief} themeLabel={themeLabel} />}
          {phase === "outline" && !busy && waiting && (
            <section data-deck-run className="run-card arrive">
              <p className="text-body font-medium text-fg">{waiting.needsFinalize ? "Every slide is written. One last check is left." : `${waiting.written} of ${waiting.total} slides are written.`}</p>
              {waiting.stop?.message && <p className="mt-1 text-sm text-fg-muted">{waiting.stop.message}</p>}
              <div className="mt-4 flex gap-2"><Button variant="primary" onClick={waiting.needsFinalize ? finishOff : carryOn}>{waiting.needsFinalize ? "Finish it" : "Carry on"}</Button><Button variant="outline" onClick={() => onOpenDeck(chat.deckSlug)}>See what is written</Button></div>
            </section>
          )}
          {phase === "outline" && !busy && !waiting && chat.unread?.length > 0 && (
            <section data-unread className="brief-card arrive mb-4 text-sm">
              <p className="px-2 font-medium text-fg">{chat.unread.every((r) => r.part) ? "Read only in part" : "Some of what you named was not read"}</p>
              <ul className="mt-1 px-2 text-fg-muted">{chat.unread.map((r) => <li key={r.asked} className="py-0.5 [overflow-wrap:anywhere]"><span className="text-fg">{r.asked}</span>: {r.why}</li>)}</ul>
              <p className="mt-2 px-2 text-fg-muted">The outline below does without {chat.unread.length > 1 ? "them" : "it"}. To have {chat.unread.length > 1 ? "them" : "it"} read, attach the PDF and make the outline again.</p>
            </section>
          )}
          {phase === "outline" && !busy && !waiting && draft && <OutlineCard plan={draft} types={types} people={(brief?.fields.team?.value.members ?? []).map((m) => m.name)} onPlan={setDraft} onApprove={approve} onAgain={backToBrief} disabled={unverified} />}
          {(chat.turns ?? []).map((t, i) => (t.role === "user" ? <Said key={`t${i}`} text={t.text} /> : <p key={`t${i}`} className="text-body leading-relaxed text-fg">{t.text}</p>))}
          {phase === "deck" && (
            <Finished title={chat.title} picture={<DeckThumb slug={chat.deckSlug} title={chat.title} className="h-full w-full" />}>
              <div data-editor-handoff>
                {deckError ? <p role="alert" className="text-sm text-danger">These slides could not be loaded. <button type="button" className="underline underline-offset-4" onClick={() => setReload((n) => n + 1)}>Try again</button></p> : (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" loading={handoff.state.status === "opening"} disabled={!canOpen} onClick={() => openWith(null)}>Open in editor</Button>
                    <Button disabled={!canOpen} onClick={() => openWith(["report"])}>Write the report</Button>
                    <Button disabled={!canOpen} onClick={() => openWith(["script"])}>Write the speaker script</Button>
                  </div>
                )}
                {["error", "expired"].includes(handoff.state.status) && <div className="mt-3"><HandoffError state={handoff.state}><a href={`#/deck/${encodeURIComponent(chat.deckSlug)}`} className="mt-2 inline-block underline underline-offset-4">See what else you can do with it</a></HandoffError></div>}
              </div>
            </Finished>
          )}
          {phase === "report" && <Finished title={chat.title} picture={<NotesIcon className="m-auto h-10 w-10 text-ember" />}><Button variant="primary" onClick={() => onOpenReport(chat.deckSlug)}>Open the report</Button></Finished>}
          {busy && <RunCard label={run.label} step={run.step} plan={making ? chat.plan : null} onStop={stop} />}
          {error && !busy && example && (
            <div role="status" className="arrive rounded-card border border-line bg-panel px-5 py-4 text-sm leading-relaxed text-fg">
              <p>{error}</p>
              {phase === "brief" && <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="ink" onClick={seeExample}>See the example</Button><Button size="sm" variant="outline" onClick={() => { window.location.hash = "#/install"; }}>Get Forge</Button></div>}
            </div>
          )}
          {error && !busy && !example && (
            <div role="alert" className="arrive rounded-card bg-danger/10 px-5 py-4 text-sm leading-relaxed text-fg">
              <p>{error}</p>
              {!brief && <div className="mt-3 flex gap-2"><Button size="sm" variant="ink" onClick={() => read(chat)}>Try again</Button><Button size="sm" variant="outline" data-by-hand onClick={byHand}>Fill it in myself</Button></div>}
            </div>
          )}
          {!brief && !busy && !error && <div className="flex gap-2"><Button variant="ink" onClick={() => read(chat)}>Read my message</Button><Button variant="outline" data-by-hand onClick={byHand}>Fill it in myself</Button></div>}
        </div>
      </div>
      <div className="chat-foot">
        {far && <button type="button" aria-label="Go to the end" title="Go to the end" onClick={toEnd} className="to-end arrive press"><ArrowDownIcon className="h-[18px] w-[18px]" /></button>}
        <div className="chat-column mx-auto w-full max-w-3xl px-4 sm:px-6">{["brief", "deck"].includes(phase) && chatBox(false)}
          {phase === "brief" ? <div className="box-row">{note}<span className="flex-1" />{picker}</div> : note}</div>
      </div>
      {formats && brief && <FormatsDialog u={brief} onChange={(u) => keep({ brief: u })} onClose={() => setFormats(false)} />}
    </div>
  );
}

function Said({ text, documents = [] }) {
  return (
    <div data-said className="ml-auto flex w-fit max-w-[85%] flex-col items-end gap-2">
      {documents.length > 0 && <FileRow end>{documents.map((d) => <FileTile key={d.token} file={d} />)}</FileRow>}
      {text && <p className="said">{text}</p>}
    </div>
  );
}

function Finished({ title, picture, children }) {
  return (
    <section data-finished className="brief-card arrive flex flex-wrap items-center gap-5">
      <div className="thumb grid w-52 max-w-full flex-none overflow-hidden bg-sunken">{picture}</div>
      <div className="min-w-[14rem] flex-1"><p className="mb-4 text-title font-semibold leading-snug text-fg">{title}</p>{children}</div>
    </section>
  );
}

function Imported({ result, onOpen }) {
  return (
    <div role="status" data-pptx-result className="brief-card arrive mt-6 text-sm">
      <p className="mb-1 font-medium text-fg">“{result.project.title}” is ready. A few things came in differently:</p>
      <ul className="mb-4 list-disc pl-5 text-fg-muted">{[...new Set(result.warnings.map((w) => w.message))].slice(0, 6).map((m) => <li key={m}>{m}</li>)}</ul>
      <Button variant="primary" onClick={onOpen}>Open it</Button>
    </div>
  );
}

function StartChip({ icon: Icon, children, busy = false, onClick, onPick = null, ...props }) {
  const file = useRef(null);
  return (
    <>
      {onPick && <input ref={file} type="file" hidden data-pptx-file accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPick(f); }} />}
      <button type="button" className="press chip chip-quiet" aria-busy={busy || undefined} onClick={onPick ? () => file.current.click() : onClick} {...props}><Icon aria-hidden="true" className="h-4 w-4" />{busy ? "Opening…" : children}</button>
    </>
  );
}
