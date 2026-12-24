import { memo } from 'react';
import {
  CheckIcon,
  CopyIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Undo2Icon,
} from 'lucide-react';
import { ChatMarkdown } from '@/components/custom/chat-markdown';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import {
  Message,
  MessageContent,
  MessageFooter,
} from '@/components/ui/message';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useChatMessageActions } from '../hooks/useChatMessageActions';
import type { ChatMessageResource } from '../types/schema';
import {
  formatFullMessageDateTime,
  formatRelativeMessageTime,
} from '../utils/chat-formatters';

export interface ChatMessageItemProps {
  readonly message: ChatMessageResource;
  readonly isMobile?: boolean;
  readonly onUndoMessage?: (message: ChatMessageResource) => void;
}

export const ChatMessageItem = memo(function ChatMessageItem({
  message,
  isMobile = false,
  onUndoMessage,
}: ChatMessageItemProps) {
  const { copied, feedback, handleCopy, handleFeedback } = useChatMessageActions(
    message.content,
  );

  if (message.role === 'system' || message.role === 'tool') {
    return null;
  }

  const isUser = message.role === 'user';
  const relativeTime = formatRelativeMessageTime(message.created_at);
  const fullDateTime = formatFullMessageDateTime(message.created_at);
  const userIconClass = cn(
    'cursor-pointer rounded-none border-0 p-0 text-terracotta hover:bg-transparent hover:text-terracotta dark:hover:bg-transparent',
    isMobile ? 'size-11' : 'size-auto',
  );
  const assistantIconClass = cn(
    'cursor-pointer rounded-full text-terracotta hover:bg-terracotta/15 hover:text-terracotta dark:hover:bg-terracotta/15',
    isMobile ? 'size-11' : 'size-6',
  );

  return (
    <Message align={isUser ? 'end' : 'start'} className="w-full">
      <MessageContent className={cn('gap-1', isUser ? 'items-end' : 'items-start')}>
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
        {isUser ? (
          <MessageFooter
            className={cn(
              'flex items-center justify-end px-1 text-[11px] text-terracotta transition-opacity duration-150',
              isMobile
                ? 'min-h-11 gap-0.5 opacity-100'
                : 'pointer-events-none h-5 gap-2 opacity-0 group-hover/message:pointer-events-auto group-hover/message:opacity-100 group-focus-within/message:pointer-events-auto group-focus-within/message:opacity-100',
            )}
          >
            {relativeTime !== '' ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="cursor-default tabular-nums">{relativeTime}</span>
                </TooltipTrigger>
                {fullDateTime !== '' ? (
                  <TooltipContent side="top" className="px-2 py-1 text-[11px]">
                    {fullDateTime}
                  </TooltipContent>
                ) : null}
              </Tooltip>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={handleCopy}
              aria-label={copied ? 'Pesan disalin' : 'Salin pesan'}
              className={userIconClass}
            >
              {copied ? (
                <CheckIcon aria-hidden="true" className="size-3" />
              ) : (
                <CopyIcon aria-hidden="true" className="size-3" />
              )}
            </Button>
            {onUndoMessage !== undefined ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onUndoMessage(message)}
                aria-label="Undo ke pesan ini"
                className={userIconClass}
              >
                <Undo2Icon aria-hidden="true" className="size-3" />
              </Button>
            ) : null}
          </MessageFooter>
        ) : (
          <MessageFooter className="flex items-center gap-0.5 px-0 text-terracotta">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={handleCopy}
              aria-label={copied ? 'Pesan disalin' : 'Salin pesan'}
              className={assistantIconClass}
            >
              {copied ? (
                <CheckIcon aria-hidden="true" className="size-3" />
              ) : (
                <CopyIcon aria-hidden="true" className="size-3" />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => handleFeedback('good')}
              aria-label="Respons baik"
              aria-pressed={feedback === 'good'}
              className={assistantIconClass}
            >
              <ThumbsUpIcon
                aria-hidden="true"
                className={cn('size-3', feedback === 'good' && 'fill-current')}
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => handleFeedback('bad')}
              aria-label="Respons kurang baik"
              aria-pressed={feedback === 'bad'}
              className={assistantIconClass}
            >
              <ThumbsDownIcon
                aria-hidden="true"
                className={cn('size-3', feedback === 'bad' && 'fill-current')}
              />
            </Button>
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  );
});
