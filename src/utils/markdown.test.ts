import test from "node:test";
import assert from "node:assert/strict";
import { parseInline, parseMarkdown, sanitizeUrl, tokenizeCode } from "./markdown";

test("sanitizeUrl allows http, https, mailto, and safe relative paths", () => {
  assert.equal(sanitizeUrl("https://example.com/docs"), "https://example.com/docs");
  assert.equal(sanitizeUrl("http://localhost:3000/test"), "http://localhost:3000/test");
  assert.equal(sanitizeUrl("mailto:dev@example.com"), "mailto:dev@example.com");
  assert.equal(sanitizeUrl("/relative/path"), "/relative/path");
  assert.equal(sanitizeUrl("#section-1"), "#section-1");
});

test("sanitizeUrl rejects dangerous URL schemes and obfuscations", () => {
  assert.equal(sanitizeUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeUrl("JAVASCRIPT:alert(1)"), null);
  assert.equal(sanitizeUrl("java\nscript:alert(1)"), null);
  assert.equal(sanitizeUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(sanitizeUrl("vbscript:msgbox(1)"), null);
  assert.equal(sanitizeUrl("//evil.example.com/phish"), null);
  assert.equal(sanitizeUrl(""), null);
});

test("parseInline strips unsafe link URLs while keeping safe text", () => {
  const tokens = parseInline('Read [safe](https://example.com) and [bad](javascript:alert(1))');
  const links = tokens.filter((t) => t.type === "link");
  assert.equal(links.length, 1);
  if (links[0].type === "link") {
    assert.equal(links[0].href, "https://example.com/");
  }
  const hasBadText = tokens.some((t) => t.type === "text" && t.value.includes("bad"));
  assert.equal(hasBadText, true);
});

test("parseMarkdown treats raw HTML as plain text without XSS nodes", () => {
  const blocks = parseMarkdown('<script>alert("xss")</script>\n\n**bold** and `inline`');
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].type, "paragraph");
  if (blocks[0].type === "paragraph") {
    assert.deepEqual(blocks[0].children, [
      { type: "text", value: '<script>alert("xss")</script>' },
    ]);
  }
});

test("parseMarkdown parses headings, lists, blockquotes, GFM tables, and fenced code", () => {
  const md = [
    "# Title",
    "",
    "> A concise note",
    "",
    "- First item",
    "- Second item",
    "",
    "| Option | Latency |",
    "| :--- | ---: |",
    "| SSE | Low |",
    "| WS | Lowest |",
    "",
    "```typescript",
    "const answer = 42;",
    "```",
  ].join("\n");

  const blocks = parseMarkdown(md);
  assert.equal(blocks[0].type, "heading");
  assert.equal(blocks[1].type, "blockquote");
  assert.equal(blocks[2].type, "list");
  assert.equal(blocks[3].type, "table");
  if (blocks[3].type === "table") {
    assert.equal(blocks[3].headers.length, 2);
    assert.deepEqual(blocks[3].alignments, ["left", "right"]);
    assert.equal(blocks[3].rows.length, 2);
  }
  assert.equal(blocks[4].type, "code");
  if (blocks[4].type === "code") {
    assert.equal(blocks[4].language, "typescript");
    assert.equal(blocks[4].code, "const answer = 42;");
    assert.equal(blocks[4].streaming, false);
  }
});

test("parseMarkdown handles unclosed streaming code fences", () => {
  const blocks = parseMarkdown("```python\ndef greet():\n    return 'hi'");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "code");
  if (blocks[0].type === "code") {
    assert.equal(blocks[0].language, "python");
    assert.equal(blocks[0].streaming, true);
    assert.equal(blocks[0].code, "def greet():\n    return 'hi'");
  }
});

test("tokenizeCode highlights keywords, strings, comments, and numbers", () => {
  const tokens = tokenizeCode('const msg = "ok"; // note 123', "typescript");
  assert.equal(tokens.some((t) => t.kind === "keyword" && t.value === "const"), true);
  assert.equal(tokens.some((t) => t.kind === "string" && t.value === '"ok"'), true);
  assert.equal(tokens.some((t) => t.kind === "comment" && t.value.startsWith("//")), true);
  assert.equal(tokens.some((t) => t.kind === "number" && t.value === "123"), false); // inside comment

  const numTokens = tokenizeCode("const count = 42;", "javascript");
  assert.equal(numTokens.some((t) => t.kind === "number" && t.value === "42"), true);
});
