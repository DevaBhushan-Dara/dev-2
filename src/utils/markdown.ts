/*
 * Pure, XSS-safe Markdown AST parser, URL sanitizer, and 6-color syntax tokenizer.
 * Produces structured tokens for safe React rendering without dangerouslySetInnerHTML.
 */

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "strong"; children: InlineToken[] }
  | { type: "em"; children: InlineToken[] }
  | { type: "del"; children: InlineToken[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: InlineToken[] };

export type BlockNode =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineToken[] }
  | { type: "paragraph"; children: InlineToken[] }
  | { type: "code"; language: string; code: string; streaming?: boolean }
  | { type: "blockquote"; blocks: BlockNode[] }
  | { type: "list"; ordered: boolean; start: number; items: InlineToken[][] }
  | {
      type: "table";
      headers: InlineToken[][];
      alignments: Array<"left" | "center" | "right">;
      rows: InlineToken[][][];
    }
  | { type: "hr" };

export type SyntaxTokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "comment"
  | "number"
  | "type"
  | "fn"
  | "punct";

export interface SyntaxToken {
  kind: SyntaxTokenKind;
  value: string;
}

const SAFE_URL_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/**
 * Validates and sanitizes link URLs so javascript:, data:, vbscript:, etc.
 * can never be rendered into href attributes.
 */
export function sanitizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject control characters and whitespace obfuscation before protocol check
  const stripped = trimmed.replace(/[\u0000-\u0020\u007f]+/g, "");
  if (!stripped) return null;

  // Allow safe relative paths and in-page anchors
  if (
    stripped.startsWith("/") && !stripped.startsWith("//") ||
    stripped.startsWith("./") ||
    stripped.startsWith("../") ||
    stripped.startsWith("#")
  ) {
    return trimmed;
  }

  // Block protocol-relative URLs or unknown schemes
  if (stripped.startsWith("//")) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (SAFE_URL_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Parses inline Markdown syntax (code spans, links, bold, italic, strikethrough)
 * safely with zero HTML interpretation.
 */
export function parseInline(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let i = 0;

  const pushText = (text: string) => {
    if (!text) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === "text") {
      prev.value += text;
    } else {
      tokens.push({ type: "text", value: text });
    }
  };

  while (i < input.length) {
    const ch = input[i];

    // Escaped character
    if (ch === "\\" && i + 1 < input.length && /[\\`*_{}[\]()#+\-.!~|]/.test(input[i + 1])) {
      pushText(input[i + 1]);
      i += 2;
      continue;
    }

    // Inline code span (`...` or ``...``)
    if (ch === "`") {
      let tickLen = 0;
      while (input[i + tickLen] === "`") tickLen++;
      const fence = "`".repeat(tickLen);
      const closeIdx = input.indexOf(fence, i + tickLen);
      if (closeIdx !== -1) {
        let code = input.slice(i + tickLen, closeIdx);
        if (code.length >= 2 && code.startsWith(" ") && code.endsWith(" ")) {
          code = code.slice(1, -1);
        }
        tokens.push({ type: "code", value: code });
        i = closeIdx + tickLen;
        continue;
      }
      pushText(fence);
      i += tickLen;
      continue;
    }

    // Markdown link [label](url)
    if (ch === "[") {
      const closeBracket = input.indexOf("]", i + 1);
      if (closeBracket !== -1 && input[closeBracket + 1] === "(") {
        let depth = 0;
        let closeParen = -1;
        for (let j = closeBracket + 2; j < input.length; j++) {
          if (input[j] === "(") depth++;
          else if (input[j] === ")") {
            if (depth === 0) {
              closeParen = j;
              break;
            }
            depth--;
          }
        }
        if (closeParen !== -1) {
          const label = input.slice(i + 1, closeBracket);
          const rawUrl = input.slice(closeBracket + 2, closeParen).trim();
          // Support optional title: [text](https://example.com "Title")
          const urlPart = rawUrl.split(/\s+/)[0].replace(/^<|>$/g, "");
          const safeHref = sanitizeUrl(urlPart);
          const children = parseInline(label);
          if (safeHref) {
            tokens.push({ type: "link", href: safeHref, children });
          } else {
            // Render plain label when link URL is unsafe
            tokens.push(...children);
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Bold (** or __)
    if (
      (ch === "*" && input[i + 1] === "*") ||
      (ch === "_" && input[i + 1] === "_")
    ) {
      const delim = ch + ch;
      const closeIdx = input.indexOf(delim, i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        const inner = input.slice(i + 2, closeIdx);
        tokens.push({ type: "strong", children: parseInline(inner) });
        i = closeIdx + 2;
        continue;
      }
    }

    // Strikethrough (~~)
    if (ch === "~" && input[i + 1] === "~") {
      const closeIdx = input.indexOf("~~", i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        const inner = input.slice(i + 2, closeIdx);
        tokens.push({ type: "del", children: parseInline(inner) });
        i = closeIdx + 2;
        continue;
      }
    }

    // Italic (* or _ with simple word-boundary check for underscore)
    if (ch === "*" || (ch === "_" && (i === 0 || !/[a-zA-Z0-9]/.test(input[i - 1])))) {
      const delim = ch;
      let closeIdx = -1;
      for (let j = i + 1; j < input.length; j++) {
        if (input[j] === delim && input[j - 1] !== " " && input[j - 1] !== "\\") {
          if (delim === "_" && j + 1 < input.length && /[a-zA-Z0-9]/.test(input[j + 1])) {
            continue;
          }
          closeIdx = j;
          break;
        }
      }
      if (closeIdx !== -1 && closeIdx > i + 1) {
        const inner = input.slice(i + 1, closeIdx);
        tokens.push({ type: "em", children: parseInline(inner) });
        i = closeIdx + 1;
        continue;
      }
    }

    // Autolink https://... or http://...
    if (
      (ch === "h" && (input.startsWith("https://", i) || input.startsWith("http://", i))) &&
      (i === 0 || /[\s(]/.test(input[i - 1]))
    ) {
      let end = i;
      while (end < input.length && !/[\s<>)\]]/.test(input[end])) end++;
      let url = input.slice(i, end);
      while (/[.,;:!?]/.test(url[url.length - 1] ?? "")) {
        url = url.slice(0, -1);
        end--;
      }
      const safeHref = sanitizeUrl(url);
      if (safeHref) {
        tokens.push({
          type: "link",
          href: safeHref,
          children: [{ type: "text", value: url }],
        });
        i = end;
        continue;
      }
    }

    pushText(ch);
    i++;
  }

  return tokens;
}

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) {
    trimmed = trimmed.slice(0, -1);
  }
  const cells: string[] = [];
  let current = "";
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i++;
      continue;
    }
    if (ch === "`") {
      inCode = !inCode;
      current += ch;
      continue;
    }
    if (ch === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function parseTableSeparator(line: string): Array<"left" | "center" | "right"> | null {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return null;
  const cells = splitTableRow(trimmed);
  if (cells.length === 0) return null;
  const alignments: Array<"left" | "center" | "right"> = [];
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/.test(cell)) return null;
    if (cell.startsWith(":") && cell.endsWith(":")) alignments.push("center");
    else if (cell.endsWith(":")) alignments.push("right");
    else alignments.push("left");
  }
  return alignments;
}

function isBlockBoundary(line: string, nextLine?: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (/^(`{3,}|~{3,})/.test(trimmed)) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^>\s?/.test(trimmed)) return true;
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return true;
  if (/^[-*+]\s+/.test(trimmed)) return true;
  if (/^\d+\.\s+/.test(trimmed)) return true;
  if (trimmed.includes("|") && nextLine && parseTableSeparator(nextLine) !== null) {
    return true;
  }
  return false;
}

/**
 * Parses full Markdown document text into a safe BlockNode AST.
 * Handles unclosed streaming fenced code blocks cleanly.
 */
export function parseMarkdown(markdown: string): BlockNode[] {
  const normalized = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block (``` or ~~~)
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})\s*([a-zA-Z0-9_+#.-]*)\s*$/);
    if (fenceMatch) {
      const fenceChar = fenceMatch[1][0];
      const fenceLen = fenceMatch[1].length;
      const language = fenceMatch[2] || "text";
      const codeLines: string[] = [];
      let closed = false;
      i++;
      while (i < lines.length) {
        const closeMatch = lines[i].trim().match(new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`));
        if (closeMatch) {
          closed = true;
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({
        type: "code",
        language,
        code: codeLines.join("\n"),
        streaming: !closed,
      });
      continue;
    }

    // Heading (# .. ######)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({
        type: "heading",
        level,
        children: parseInline(headingMatch[2]),
      });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({
        type: "blockquote",
        blocks: parseMarkdown(quoteLines.join("\n")),
      });
      continue;
    }

    // GFM Table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      parseTableSeparator(lines[i + 1]) !== null
    ) {
      const alignments = parseTableSeparator(lines[i + 1])!;
      const headerCells = splitTableRow(line);
      const colCount = alignments.length;
      const headers = Array.from({ length: colCount }, (_, idx) =>
        parseInline(headerCells[idx] ?? "")
      );
      i += 2;
      const rows: InlineToken[][][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        const rawCells = splitTableRow(lines[i]);
        rows.push(
          Array.from({ length: colCount }, (_, idx) => parseInline(rawCells[idx] ?? ""))
        );
        i++;
      }
      blocks.push({ type: "table", headers, alignments, rows });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length) {
        const curr = lines[i].trim();
        const match = curr.match(/^[-*+]\s+(.*)$/);
        if (match) {
          items.push(parseInline(match[1]));
          i++;
        } else if (curr && /^\s{2,}/.test(lines[i]) && items.length > 0) {
          const prev = items[items.length - 1];
          prev.push({ type: "text", value: " " }, ...parseInline(curr));
          i++;
        } else {
          break;
        }
      }
      blocks.push({ type: "list", ordered: false, start: 1, items });
      continue;
    }

    // Ordered list
    const olMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (olMatch) {
      const start = Number.parseInt(olMatch[1], 10) || 1;
      const items: InlineToken[][] = [];
      while (i < lines.length) {
        const curr = lines[i].trim();
        const match = curr.match(/^\d+\.\s+(.*)$/);
        if (match) {
          items.push(parseInline(match[1]));
          i++;
        } else if (curr && /^\s{2,}/.test(lines[i]) && items.length > 0) {
          const prev = items[items.length - 1];
          prev.push({ type: "text", value: " " }, ...parseInline(curr));
          i++;
        } else {
          break;
        }
      }
      blocks.push({ type: "list", ordered: true, start, items });
      continue;
    }

    // Paragraph (join contiguous non-boundary lines)
    const paraLines: string[] = [line];
    i++;
    while (i < lines.length && !isBlockBoundary(lines[i], lines[i + 1])) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({
      type: "paragraph",
      children: parseInline(paraLines.join("\n")),
    });
  }

  return blocks;
}

const COMMON_KEYWORDS = new Set([
  "abstract", "and", "as", "async", "await", "break", "case", "catch", "class",
  "const", "continue", "def", "default", "delete", "do", "elif", "else", "enum",
  "except", "export", "extends", "false", "finally", "fn", "for", "from", "func",
  "function", "go", "if", "impl", "import", "in", "instanceof", "interface", "is",
  "lambda", "let", "match", "mut", "new", "nil", "none", "not", "null", "of", "or",
  "package", "pass", "private", "protected", "pub", "public", "raise", "readonly",
  "return", "select", "self", "static", "struct", "super", "switch", "this",
  "throw", "true", "try", "type", "typeof", "undefined", "use", "var", "void",
  "where", "while", "with", "yield", "SELECT", "FROM", "WHERE", "INSERT", "INTO",
  "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE", "INDEX", "JOIN", "LEFT",
  "RIGHT", "INNER", "ON", "GROUP", "BY", "ORDER", "LIMIT", "AS", "AND", "OR", "NOT",
  "NULL", "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "BOOLEAN", "TEXT", "INTEGER",
]);

const HASH_COMMENT_LANGS = new Set([
  "py", "python", "sh", "bash", "zsh", "shell", "yaml", "yml", "toml", "ruby",
  "rb", "perl", "r", "makefile", "dockerfile", "env",
]);

const SQL_LANGS = new Set(["sql", "postgres", "postgresql", "sqlite", "mysql"]);

/**
 * Lightweight, zero-dependency syntax tokenizer strictly styled with DEV's 6-color system.
 */
export function tokenizeCode(code: string, language: string): SyntaxToken[] {
  const lang = language.toLowerCase();
  const usesHashComments = HASH_COMMENT_LANGS.has(lang);
  const usesDashComments = SQL_LANGS.has(lang);
  const tokens: SyntaxToken[] = [];

  const push = (kind: SyntaxTokenKind, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === kind) {
      prev.value += value;
    } else {
      tokens.push({ kind, value });
    }
  };

  let i = 0;
  const len = code.length;

  while (i < len) {
    const ch = code[i];

    // Single-line // comment
    if (!usesHashComments && !usesDashComments && ch === "/" && code[i + 1] === "/") {
      let end = code.indexOf("\n", i);
      if (end === -1) end = len;
      push("comment", code.slice(i, end));
      i = end;
      continue;
    }

    // Block /* ... */ comment
    if (!usesHashComments && ch === "/" && code[i + 1] === "*") {
      let end = code.indexOf("*/", i + 2);
      if (end === -1) end = len;
      else end += 2;
      push("comment", code.slice(i, end));
      i = end;
      continue;
    }

    // Hash # comment
    if (usesHashComments && ch === "#") {
      let end = code.indexOf("\n", i);
      if (end === -1) end = len;
      push("comment", code.slice(i, end));
      i = end;
      continue;
    }

    // SQL -- comment
    if (usesDashComments && ch === "-" && code[i + 1] === "-") {
      let end = code.indexOf("\n", i);
      if (end === -1) end = len;
      push("comment", code.slice(i, end));
      i = end;
      continue;
    }

    // Strings: "...", '...', `...`
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (code[j] === "\\" && j + 1 < len) {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j++;
          break;
        }
        if (quote !== "`" && code[j] === "\n") {
          break;
        }
        j++;
      }
      push("string", code.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[a-zA-Z_$]/.test(code[i - 1]))) {
      let j = i;
      while (j < len && /[0-9a-fA-FxXoObB._]/.test(code[j])) j++;
      push("number", code.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers, keywords, types, function names
    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i;
      while (j < len && /[a-zA-Z0-9_$]/.test(code[j])) j++;
      const word = code.slice(i, j);
      if (COMMON_KEYWORDS.has(word)) {
        push("keyword", word);
      } else if (/^[A-Z][a-zA-Z0-9]*$/.test(word) && word.length > 1) {
        push("type", word);
      } else if (code[j] === "(") {
        push("fn", word);
      } else {
        push("plain", word);
      }
      i = j;
      continue;
    }

    // Punctuation & operators
    if (/[{}[\]().,:;<>?=+\-*/%&|!~^]/.test(ch)) {
      push("punct", ch);
      i++;
      continue;
    }

    push("plain", ch);
    i++;
  }

  return tokens;
}
