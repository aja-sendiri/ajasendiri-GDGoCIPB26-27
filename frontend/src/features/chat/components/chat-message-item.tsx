import { memo } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { ChatMarkdown } from '@/components/custom/chat-markdown';
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from '@/components/ui/attachment';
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
import { formatFileSize } from '../utils/chat-commands';
import {
  formatFullMessageDateTime,
  formatRelativeMessageTime,
} from '../utils/chat-formatters';
import { FileTypeIcon } from './file-type-icon';

export interface ChatMessageItemProps {
  readonly message: ChatMessageResource;
  readonly isMobile?: boolean;
}

export const ChatMessageItem = memo(function ChatMessageItem({
  message,
  isMobile = false,
}: ChatMessageItemProps) {
  const { copied, handleCopy } = useChatMessageActions(message.content);

  if (message.role === 'system' || message.role === 'tool') {
    return null;
  }

  const isUser = message.role === 'user';
  const relativeTime = formatRelativeMessageTime(message.created_at);
  const fullDateTime = formatFullMessageDateTime(message.created_at);
  const contextFiles = message.context_files ?? [];
  const iconButtonClass = cn(
    'cursor-pointer rounded-full text-muted-foreground hover:bg-muted hover:text-foreground',
    isMobile ? 'min-h-11 min-w-11' : 'size-6',
  );

  return (
    <Message align={isUser ? 'end' : 'start'} className="w-full">
      <MessageContent className={cn('gap-1.5', isUser ? 'items-end' : 'items-start')}>
        {isUser && contextFiles.length > 0 ? (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-1.5 md:max-w-[75%]">
            {contextFiles.map((file) => {
              const sizeLabel = formatFileSize(file.size_bytes);
              return (
                <Attachment
                  key={file.id}
                  size="sm"
                  state="done"
                  className="min-w-0 flex-nowrap gap-2.5 bg-card has-data-[slot=attachment-media]:py-2 has-data-[slot=attachment-media]:pl-2 has-data-[slot=attachment-media]:pr-3.5"
                >
                  <AttachmentMedia variant="icon">
                    <FileTypeIcon
                      fileName={file.file_name}
                      mimeType={file.mime_type}
                      sourceType={file.source_type}
                      className="size-3.5 text-muted-foreground"
                    />
                  </AttachmentMedia>
                  <AttachmentContent>
                    <AttachmentTitle className="max-w-44">{file.file_name}</AttachmentTitle>
                    {sizeLabel !== '' ? (
                      <AttachmentDescription>{sizeLabel}</AttachmentDescription>
                    ) : null}
                  </AttachmentContent>
                </Attachment>
              );
            })}
          </div>
        ) : null}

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
              'flex items-center justify-end px-1 text-[11px] text-muted-foreground opacity-100',
              isMobile ? 'min-h-11 gap-0.5' : 'h-6 gap-2',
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
              className={iconButtonClass}
            >
              {copied ? (
                <CheckIcon aria-hidden="true" className="size-3.5" />
              ) : (
                <CopyIcon aria-hidden="true" className="size-3.5" />
              )}
            </Button>
          </MessageFooter>
        ) : (
          <MessageFooter className="flex items-center gap-0.5 px-0 text-muted-foreground">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={handleCopy}
              aria-label={copied ? 'Pesan disalin' : 'Salin pesan'}
              className={iconButtonClass}
            >
              {copied ? (
                <CheckIcon aria-hidden="true" className="size-3.5" />
              ) : (
                <CopyIcon aria-hidden="true" className="size-3.5" />
              )}
            </Button>
          </MessageFooter>
        )}
      </MessageContent>
    </Message>
  );
});
