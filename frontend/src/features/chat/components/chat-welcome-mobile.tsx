import { useState } from 'react';
import { useAuth } from '@/context/auth-context';
import {
  extractUserFirstName,
  pickWelcomeGreeting,
} from '../utils/chat-welcome-greeting';

export function ChatWelcomeMobile() {
  const { user } = useAuth();
  const [greeting] = useState(() =>
    pickWelcomeGreeting(extractUserFirstName(user), new Date().getHours()),
  );

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-6 text-center">
      <h1 className="text-balance text-2xl font-semibold leading-tight tracking-[-0.025em] text-foreground">
        {greeting}
      </h1>
    </div>
  );
}
