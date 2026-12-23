import { Fragment, useMemo, type ReactNode } from "react";
import { parseMarkdown, type BlockNode, type InlineToken } from "../utils/markdown";
import { CodeBlock } from "./CodeBlock";

interface MarkdownContentProps {
  content: string;
  isStreaming?: boolean;
}

function renderInline(tokens: InlineToken[], keyPrefix: string): ReactNode {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "text":
        return <Fragment key={key}>{token.value}</Fragment>;
      case "strong":
        return <strong key={key}>{renderInline(token.children, key)}</strong>;
      case "em":
        return <em key={key}>{renderInline(token.children, key)}</em>;
      case "del":
        return <del key={key}>{renderInline(token.children, key)}</del>;
      case "code":
        return (
          <code key={key} className="dev-inline-code">
            {token.value}
          </code>
        );
      case "link": {
        const isExternal = /^https?:\/\//i.test(token.href);
        return (
          <a
            key={key}
            href={token.href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
          >
            {renderInline(token.children, key)}
          </a>
        );
      }
      default:
        return null;
    }
  });
}

function renderBlock(
  block: BlockNode,
  idx: number,
  isLast: boolean,
  isStreaming: boolean
): ReactNode {
  const key = `b-${idx}`;
  const cursor =
    isLast && isStreaming && block.type !== "code" ? (
      <span className="dev-stream-cursor" aria-hidden="true" />
    ) : null;

  switch (block.type) {
    case "heading": {
      const content = (
        <>
          {renderInline(block.children, key)}
          {cursor}
        </>
      );
      if (block.level === 1) return <h1 key={key}>{content}</h1>;
      if (block.level === 2) return <h2 key={key}>{content}</h2>;
      if (block.level === 3) return <h3 key={key}>{content}</h3>;
      if (block.level === 4) return <h4 key={key}>{content}</h4>;
      if (block.level === 5) return <h5 key={key}>{content}</h5>;
      return <h6 key={key}>{content}</h6>;
    }
    case "paragraph":
      return (
        <p key={key} className="whitespace-pre-wrap">
          {renderInline(block.children, key)}
          {cursor}
        </p>
      );
    case "code":
      return (
        <CodeBlock
          key={key}
          language={block.language}
          code={block.code}
          streaming={Boolean(isLast && isStreaming && block.streaming)}
        />
      );
    case "blockquote":
      return (
        <blockquote key={key}>
          {block.blocks.map((child, childIdx) =>
            renderBlock(
              child,
              childIdx,
              isLast && childIdx === block.blocks.length - 1,
              isStreaming
            )
          )}
        </blockquote>
      );
    case "list":
      if (block.ordered) {
        return (
          <ol key={key} start={block.start}>
            {block.items.map((item, itemIdx) => (
              <li key={`${key}-li-${itemIdx}`}>
                {renderInline(item, `${key}-li-${itemIdx}`)}
                {isLast && isStreaming && itemIdx === block.items.length - 1 ? (
                  <span className="dev-stream-cursor" aria-hidden="true" />
                ) : null}
              </li>
            ))}
          </ol>
        );
      }
      return (
        <ul key={key}>
          {block.items.map((item, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`}>
              {renderInline(item, `${key}-li-${itemIdx}`)}
              {isLast && isStreaming && itemIdx === block.items.length - 1 ? (
                <span className="dev-stream-cursor" aria-hidden="true" />
              ) : null}
            </li>
          ))}
        </ul>
      );
    case "table":
      return (
        <div key={key} className="dev-table-wrap">
          <table>
            <thead>
              <tr>
                {block.headers.map((cell, cIdx) => (
                  <th
                    key={`${key}-th-${cIdx}`}
                    style={{ textAlign: block.alignments[cIdx] ?? "left" }}
                  >
                    {renderInline(cell, `${key}-th-${cIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={`${key}-td-${rIdx}-${cIdx}`}
                      style={{ textAlign: block.alignments[cIdx] ?? "left" }}
                    >
                      {renderInline(cell, `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "hr":
      return <hr key={key} />;
    default:
      return null;
  }
}

export function MarkdownContent({ content, isStreaming = false }: MarkdownContentProps) {
  const blocks = useMemo(() => parseMarkdown(content), [content]);

  if (blocks.length === 0) {
    return isStreaming ? (
      <div
        className="dev-prose flex min-h-[1.6em] items-center gap-2"
        aria-live="polite"
      >
        <span
          className="font-mono text-[12px]"
          style={{ color: "var(--text-muted)" }}
        >
          Drafting
        </span>
        <span className="dev-stream-cursor" aria-hidden="true" />
      </div>
    ) : null;
  }

  return (
    <div className="dev-prose">
      {blocks.map((block, idx) =>
        renderBlock(block, idx, idx === blocks.length - 1, isStreaming)
      )}
    </div>
  );
}
