import { useState } from 'react';
import { useAuth } from '@/context/auth-context';
import {
  extractUserFirstName,
  pickWelcomeGreeting,
} from '../utils/chat-welcome-greeting';

export function ChatWelcome() {
  const { user } = useAuth();
  const [greeting] = useState(() =>
    pickWelcomeGreeting(extractUserFirstName(user), new Date().getHours()),
  );

  return (
    <div className="mx-auto w-full max-w-xl px-4 text-center">
      <h1 className="text-balance text-3xl font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-4xl">
        {greeting}
      </h1>
    </div>
  );
}
