import test from "node:test";
import assert from "node:assert/strict";
import {
  deriveFallbackTitle,
  exportThreadToMarkdown,
  filterThreads,
  getDateGroupLabel,
  groupThreadsByDate,
  parseStoredThreads,
  safeFilename,
} from "./threads";
import type { ChatThread } from "../types/chat";

test("deriveFallbackTitle keeps concise 3–5 word summary", () => {
  assert.equal(
    deriveFallbackTitle("Design a clean rate limiter in TypeScript using buckets"),
    "Design a clean rate limiter"
  );
  assert.equal(deriveFallbackTitle("   "), "New conversation");
});

test("getDateGroupLabel classifies Today, Yesterday, Previous 7 Days, and Earlier", () => {
  const now = new Date(2026, 11, 22, 15, 0, 0).getTime();
  const today = new Date(2026, 11, 22, 8, 30, 0).getTime();
  const yesterday = new Date(2026, 11, 21, 18, 0, 0).getTime();
  const threeDaysAgo = new Date(2026, 11, 19, 10, 0, 0).getTime();
  const twentyDaysAgo = new Date(2026, 11, 2, 10, 0, 0).getTime();

  assert.equal(getDateGroupLabel(today, now), "Today");
  assert.equal(getDateGroupLabel(yesterday, now), "Yesterday");
  assert.equal(getDateGroupLabel(threeDaysAgo, now), "Previous 7 Days");
  assert.equal(getDateGroupLabel(twentyDaysAgo, now), "Earlier");
});

test("groupThreadsByDate orders threads newest first and omits empty buckets", () => {
  const now = new Date(2026, 11, 22, 15, 0, 0).getTime();
  const threads: ChatThread[] = [
    {
      id: "old",
      title: "Old thread",
      titleGenerated: true,
      createdAt: now - 20 * 86400000,
      updatedAt: now - 20 * 86400000,
      model: "gemini-helium",
      mode: "balanced",
      messages: [],
    },
    {
      id: "today",
      title: "Today thread",
      titleGenerated: true,
      createdAt: now - 1000,
      updatedAt: now - 1000,
      model: "gemini-helium",
      mode: "balanced",
      messages: [],
    },
  ];

  const groups = groupThreadsByDate(threads, now);
  assert.deepEqual(
    groups.map((g) => g.label),
    ["Today", "Earlier"]
  );
  assert.equal(groups[0].threads[0].id, "today");
});

test("filterThreads matches titles and message contents case-insensitively", () => {
  const threads: ChatThread[] = [
    {
      id: "t1",
      title: "Token bucket design",
      titleGenerated: true,
      createdAt: 1,
      updatedAt: 1,
      model: "gemini-helium",
      mode: "balanced",
      messages: [{ id: "m1", role: "user", content: "Show TypeScript code", createdAt: 1 }],
    },
    {
      id: "t2",
      title: "SQL indexing notes",
      titleGenerated: true,
      createdAt: 2,
      updatedAt: 2,
      model: "gemini-helium",
      mode: "precise",
      messages: [{ id: "m2", role: "user", content: "Explain B-tree lookups", createdAt: 2 }],
    },
  ];

  assert.equal(filterThreads(threads, "typescript").length, 1);
  assert.equal(filterThreads(threads, "b-tree")[0].id, "t2");
  assert.equal(filterThreads(threads, "  ").length, 2);
  assert.equal(filterThreads(threads, "nonexistent").length, 0);
});

test("exportThreadToMarkdown and safeFilename produce clean markdown output", () => {
  const thread: ChatThread = {
    id: "t1",
    title: "SSE vs WebSockets!",
    titleGenerated: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    model: "gemini-helium",
    mode: "precise",
    messages: [
      { id: "m1", role: "user", content: "Compare SSE and WebSockets.", createdAt: 1700000000000 },
      { id: "m2", role: "assistant", content: "SSE is unidirectional HTTP.", createdAt: 1700000001000 },
    ],
  };

  const md = exportThreadToMarkdown(thread);
  assert.match(md, /^# SSE vs WebSockets!/);
  assert.match(md, /## User · /);
  assert.match(md, /## DEV · /);
  assert.match(md, /SSE is unidirectional HTTP\./);
  assert.equal(safeFilename(thread.title), "sse-vs-websockets.md");
});

test("parseStoredThreads ignores corrupted JSON and invalid entries", () => {
  assert.deepEqual(parseStoredThreads("not-json{"), []);
  assert.deepEqual(parseStoredThreads('{"bad": true}'), []);
  const valid = JSON.stringify([
    {
      id: "th_1",
      title: "Saved",
      titleGenerated: true,
      createdAt: 100,
      updatedAt: 200,
      model: "gemini-helium",
      mode: "creative",
      messages: [{ id: "m1", role: "user", content: "Hi", createdAt: 100 }],
    },
    { bad: true },
  ]);
  const parsed = parseStoredThreads(valid);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].mode, "creative");
});
