import { Fragment, type ReactNode } from 'react';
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

type MarkdownBlock =
  | { readonly type: 'code'; readonly language: string; readonly content: string }
  | { readonly type: 'heading'; readonly level: 1 | 2 | 3; readonly text: string }
  | { readonly type: 'list'; readonly ordered: boolean; readonly items: readonly string[] }
  | { readonly type: 'paragraph'; readonly lines: readonly string[] };

const SAFE_LINK_PATTERN = /^(?:https?:\/\/|\/(?!\/))/i;

function isSafeHref(rawHref: string): boolean {
  const trimmed = rawHref.trim();
  if (trimmed === '' || trimmed.includes('\\')) {
    return false;
  }
  return SAFE_LINK_PATTERN.test(trimmed);
}

function renderInlineTokens(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/g;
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

function parseMarkdownBlocks(source: string): MarkdownBlock[] {
  const normalized = source.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();

    if (trimmed === '') {
      index += 1;
      continue;
    }

    const fenceMatch = /^```([a-zA-Z0-9_-]*)\s*$/.exec(trimmed);
    if (fenceMatch !== null) {
      const language = fenceMatch[1] ?? '';
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[index] ?? '');
        index += 1;
      }
      if (index < lines.length) {
        index += 1;
      }
      blocks.push({
        type: 'code',
        language,
        content: codeLines.join('\n'),
      });
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch !== null) {
      const marks = headingMatch[1] ?? '#';
      const headingText = headingMatch[2] ?? '';
      const level: 1 | 2 | 3 = marks.length === 1 ? 1 : marks.length === 2 ? 2 : 3;
      blocks.push({ type: 'heading', level, text: headingText });
      index += 1;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^[-*]\s+/.test((lines[index] ?? '').trim())) {
        items.push((lines[index] ?? '').trim().replace(/^[-*]\s+/, ''));
        index += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+\.\s+/.test((lines[index] ?? '').trim())) {
        items.push((lines[index] ?? '').trim().replace(/^\d+\.\s+/, ''));
        index += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const current = lines[index] ?? '';
      const currentTrimmed = current.trim();
      if (
        currentTrimmed === '' ||
        /^```/.test(currentTrimmed) ||
        /^#{1,3}\s+/.test(currentTrimmed) ||
        /^[-*]\s+/.test(currentTrimmed) ||
        /^\d+\.\s+/.test(currentTrimmed)
      ) {
        break;
      }
      paragraphLines.push(current);
      index += 1;
    }

    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraphLines });
    }
  }

  return blocks;
}

interface HighlightedCodePanelProps {
  readonly code: string;
  readonly language: string;
}

function HighlightedCodePanel({ code, language }: HighlightedCodePanelProps) {
  const highlightedLines = useHighlightedCode(code, language || 'text');

  return (
    <CodeBlock size="sm" className="my-1 bg-card">
      <CodeBlockHeader>
        <CodeBlockTitle>{language !== '' ? language : 'Kode'}</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton
            value={code}
            aria-label="Salin kode"
            className="min-h-8 min-w-8"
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
  const blocks = parseMarkdownBlocks(content);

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

        if (block.type === 'heading') {
          const headingClass =
            block.level === 1
              ? 'text-base font-semibold tracking-tight text-foreground'
              : 'text-sm font-semibold text-foreground';
          if (block.level === 1) {
            return (
              <h3 key={`h-${index}`} className={headingClass}>
                {renderInlineTokens(block.text, `h-${index}`)}
              </h3>
            );
          }
          return (
            <h4 key={`h-${index}`} className={headingClass}>
              {renderInlineTokens(block.text, `h-${index}`)}
            </h4>
          );
        }

        if (block.type === 'list') {
          if (block.ordered) {
            return (
              <ol
                key={`ol-${index}`}
                className="flex list-decimal flex-col gap-1 pl-5 text-foreground marker:text-muted-foreground"
              >
                {block.items.map((item, itemIndex) => (
                  <li key={`li-${index}-${itemIndex}`} className="wrap-break-word">
                    {renderInlineTokens(item, `ol-${index}-${itemIndex}`)}
                  </li>
                ))}
              </ol>
            );
          }
          return (
            <ul
              key={`ul-${index}`}
              className="flex list-disc flex-col gap-1 pl-5 text-foreground marker:text-muted-foreground"
            >
              {block.items.map((item, itemIndex) => (
                <li key={`li-${index}-${itemIndex}`} className="wrap-break-word">
                  {renderInlineTokens(item, `ul-${index}-${itemIndex}`)}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={`p-${index}`} className="wrap-break-word whitespace-pre-wrap text-foreground">
            {block.lines.map((line, lineIndex) => (
              <Fragment key={`pl-${index}-${lineIndex}`}>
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
