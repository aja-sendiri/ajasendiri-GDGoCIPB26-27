import { getTimeGreeting } from '../utils/chat-formatters';

export function ChatWelcomeMobile() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-6 text-center">
      <h1 className="text-balance text-2xl font-semibold leading-tight tracking-[-0.025em] text-foreground">
        {getTimeGreeting()}
      </h1>
    </div>
  );
}
