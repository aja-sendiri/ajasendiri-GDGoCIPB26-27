import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

export type ChatMessageFeedback = 'good' | 'bad' | null;

export interface UseChatMessageActionsResult {
  readonly copied: boolean;
  readonly feedback: ChatMessageFeedback;
  readonly handleCopy: () => void;
  readonly handleFeedback: (kind: Exclude<ChatMessageFeedback, null>) => void;
}

export function useChatMessageActions(content: string): UseChatMessageActionsResult {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<ChatMessageFeedback>(null);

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
      .writeText(content)
      .then(() => {
        setCopied(true);
      })
      .catch(() => undefined);
  }, [content]);

  const handleFeedback = useCallback(
    (kind: Exclude<ChatMessageFeedback, null>) => {
      const next: ChatMessageFeedback = feedback === kind ? null : kind;
      setFeedback(next);
      if (next !== null) {
        toast.success('Terima kasih feedbackmu');
      }
    },
    [feedback],
  );

  return {
    copied,
    feedback,
    handleCopy,
    handleFeedback,
  };
}
