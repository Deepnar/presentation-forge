import { test } from "node:test";
import assert from "node:assert/strict";
import { findEmptyChat, chatsKey, createChat, normalizeChat } from "../app/web/src/lib/chats.js";

const empty = () => createChat({ kind: "deck" });

test("findEmptyChat returns the reusable empty chat of the same kind", () => {
  const a = empty();
  const b = empty();
  assert.equal(findEmptyChat([a, b], "deck"), a);
});

test("findEmptyChat ignores chats that have a topic, a produced deck, or a different kind", () => {
  const fresh = empty();
  const withTopic = { ...empty(), topic: "Solar power" };
  const produced = { ...empty(), produced: true, deckSlug: "x" };
  const report = createChat({ kind: "report" });
  assert.equal(findEmptyChat([withTopic, produced, report], "deck"), null);
  assert.equal(findEmptyChat([withTopic, produced, report, fresh], "deck"), fresh);
  assert.equal(findEmptyChat([fresh], "report"), null, "a deck chat is not a reusable report chat");
});

test("findEmptyChat handles an empty or malformed list", () => {
  assert.equal(findEmptyChat([], "deck"), null);
  assert.equal(findEmptyChat(null, "deck"), null);
});

test("chatsKey is per-account and case-insensitive", () => {
  assert.equal(chatsKey("A@B.com"), chatsKey("a@b.com"));
  assert.match(chatsKey("a@b.com"), /forge\.chats\.a@b\.com/);
});

test("a chat keeps what was said, and what was read from it", () => {
  const chat = { ...createChat(), topic: "Tides", said: [{ text: "Tides", documents: [] }], brief: { fields: {} }, answers: "junk", wanted: "junk", briefStep: 4 };
  const kept = normalizeChat(chat);
  assert.deepEqual([kept.said, kept.brief], [chat.said, chat.brief]);
  for (const key of ["answers", "wanted", "briefStep"]) assert.equal(key in kept, false, key);
  assert.deepEqual(normalizeChat(kept), kept, "reading it again changes nothing");
});

test("a chat keeps the editor project its generation opened, and nothing else under that name", async () => {
  const { normalizeChat } = await import("../app/web/src/lib/chats.js");
  assert.equal(normalizeChat({ editorProjectId: "p_123" }).editorProjectId, "p_123");
  assert.equal("editorProjectId" in normalizeChat({ editorProjectId: 42 }), false);
  assert.equal("editorProjectId" in normalizeChat({ editorProjectId: "" }), false);
});
