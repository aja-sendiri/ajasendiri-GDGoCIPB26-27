import { Fragment, useMemo, type ReactNode } from 'react';
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from '@/components/ui/code-block';
import { useHighlightedCode } from '@/hooks/use-highlighted-code';
import { cn } from '@/lib/utils';
import { isSafeHref, parseMarkdownBlocks } from './chat-markdown-parser';

function renderInlineTokens(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <Fragment key={`${keyPrefix}-t-${tokenIndex}`}>
          {text.slice(lastIndex, match.index)}
        </Fragment>,
      );
      tokenIndex += 1;
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${tokenIndex}`}
          className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${tokenIndex}`} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={`${keyPrefix}-s-${tokenIndex}`} className="text-muted-foreground line-through">
          {token.slice(2, -2)}
        </del>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${tokenIndex}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(token);
      if (linkMatch !== null) {
        const label = linkMatch[1] ?? '';
        const href = linkMatch[2] ?? '';
        if (isSafeHref(href)) {
          const isExternal = /^https?:\/\//i.test(href);
          nodes.push(
            <a
              key={`${keyPrefix}-a-${tokenIndex}`}
              href={href}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className="font-medium text-primary underline underline-offset-4 hover:opacity-80 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {label}
            </a>,
          );
        } else {
          nodes.push(<Fragment key={`${keyPrefix}-l-${tokenIndex}`}>{label}</Fragment>);
        }
      }
    }

    lastIndex = pattern.lastIndex;
    tokenIndex += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={`${keyPrefix}-end`}>{text.slice(lastIndex)}</Fragment>);
  }

  return nodes;
}

function HighlightedCodePanel({
  code,
  language,
}: {
  readonly code: string;
  readonly language: string;
}) {
  const highlightedLines = useHighlightedCode(code, language || 'text');

  return (
    <CodeBlock size="sm" className="my-1 bg-card">
      <CodeBlockHeader>
        <CodeBlockTitle>{language !== '' ? language : 'Kode'}</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton
            value={code}
            aria-label="Salin kode"
            className="min-h-11 min-w-11 md:min-h-8 md:min-w-8"
          />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent>
        {highlightedLines.map((line, lineIndex) => (
          <CodeBlockLine key={lineIndex}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  );
}

export interface ChatMarkdownProps {
  readonly content: string;
  readonly className?: string;
}

export function ChatMarkdown({ content, className }: ChatMarkdownProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  return (
    <div className={cn('flex min-w-0 flex-col gap-2.5 text-sm leading-relaxed', className)}>
      {blocks.map((block, index) => {
        if (block.type === 'code') {
          return (
            <HighlightedCodePanel
              key={`code-${index}`}
              code={block.content}
              language={block.language}
            />
          );
        }
        if (block.type === 'table') {
          return (
            <div key={`table-${index}`} className="w-full overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-muted/60">
                  <tr>
                    {block.headers.map((header, cellIdx) => (
                      <th
                        key={cellIdx}
                        className="border-b border-border px-3 py-2 font-semibold text-foreground"
                      >
                        {renderInlineTokens(header, `th-${index}-${cellIdx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="border-b border-border/60 last:border-b-0">
                      {block.headers.map((_, cellIdx) => (
                        <td key={cellIdx} className="px-3 py-2 text-foreground">
                          {renderInlineTokens(row[cellIdx] ?? '', `td-${index}-${rowIdx}-${cellIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={`q-${index}`}
              className="border-l-2 border-primary/50 pl-3 text-muted-foreground italic"
            >
              {block.lines.map((line, lineIndex) => (
                <Fragment key={lineIndex}>
                  {lineIndex > 0 ? <br /> : null}
                  {renderInlineTokens(line, `q-${index}-${lineIndex}`)}
                </Fragment>
              ))}
            </blockquote>
          );
        }
        if (block.type === 'heading') {
          const headingClass =
            block.level === 1
              ? 'text-base font-semibold tracking-tight text-foreground'
              : 'text-sm font-semibold text-foreground';
          return block.level === 1 ? (
            <h3 key={`h-${index}`} className={headingClass}>
              {renderInlineTokens(block.text, `h-${index}`)}
            </h3>
          ) : (
            <h4 key={`h-${index}`} className={headingClass}>
              {renderInlineTokens(block.text, `h-${index}`)}
            </h4>
          );
        }
        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={`list-${index}`}
              className={cn(
                'flex flex-col gap-1 pl-5 text-foreground marker:text-muted-foreground',
                block.ordered ? 'list-decimal' : 'list-disc',
              )}
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="wrap-break-word">
                  {renderInlineTokens(item, `li-${index}-${itemIndex}`)}
                </li>
              ))}
            </ListTag>
          );
        }
        return (
          <p key={`p-${index}`} className="wrap-break-word whitespace-pre-wrap text-foreground">
            {block.lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                {renderInlineTokens(line, `p-${index}-${lineIndex}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
