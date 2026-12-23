import { useCallback, useEffect, useState } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { ChatMarkdown } from '@/components/custom/chat-markdown';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import {
  Message,
  MessageContent,
  MessageFooter,
} from '@/components/ui/message';
import { cn } from '@/lib/utils';
import type { ChatMessageResource } from '../types/schema';
import { formatMessageTime } from '../utils/chat-formatters';

export interface ChatMessageItemProps {
  readonly message: ChatMessageResource;
  readonly isMobile?: boolean;
}

export function ChatMessageItem({
  message,
  isMobile = false,
}: ChatMessageItemProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => {
      setCopied(false);
    }, 1800);
    return () => {
      window.clearTimeout(timer);
    };
  }, [copied]);

  const handleCopy = useCallback(() => {
    if (typeof navigator === 'undefined' || navigator.clipboard === undefined) {
      return;
    }
    void navigator.clipboard
      .writeText(message.content)
      .then(() => {
        setCopied(true);
      })
      .catch(() => undefined);
  }, [message.content]);

  if (message.role === 'system' || message.role === 'tool') {
    return null;
  }

  const isUser = message.role === 'user';
  const timeLabel = formatMessageTime(message.created_at);

  return (
    <Message align={isUser ? 'end' : 'start'} className="w-full">
      <MessageContent className={cn('gap-1.5', isUser ? 'items-end' : 'items-start')}>
        <Bubble
          variant={isUser ? 'default' : 'ghost'}
          align={isUser ? 'end' : 'start'}
          className={cn(isUser ? 'max-w-[85%] md:max-w-[75%]' : 'w-full max-w-full')}
        >
          <BubbleContent
            className={cn(
              isUser ? 'px-4 py-2.5 text-primary-foreground' : 'w-full',
            )}
          >
            {isUser ? (
              <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">
                {message.content}
              </p>
            ) : (
              <ChatMarkdown content={message.content} />
            )}
          </BubbleContent>
        </Bubble>
        <MessageFooter
          className={cn(
            'flex items-center gap-2 text-xs text-muted-foreground',
            isUser ? 'px-1' : 'px-0',
          )}
        >
          {timeLabel !== '' ? (
            <span className="tabular-nums">{timeLabel}</span>
          ) : null}
          {!isUser ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              aria-label={copied ? 'Pesan disalin' : 'Salin pesan'}
              className={cn(
                'gap-1 text-xs text-muted-foreground hover:text-foreground',
                isMobile ? 'min-h-11 px-2.5' : 'h-7 px-2',
              )}
            >
              {copied ? (
                <>
                  <CheckIcon className="size-3.5 text-primary" />
                  Disalin
                </>
              ) : (
                <>
                  <CopyIcon className="size-3.5" />
                  Salin
                </>
              )}
            </Button>
          ) : null}
        </MessageFooter>
      </MessageContent>
    </Message>
  );
}
