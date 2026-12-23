import { getTimeGreeting } from '../utils/chat-formatters';

export function ChatWelcome() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 text-center">
      <h1 className="text-balance text-3xl font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-4xl">
        {getTimeGreeting()}
      </h1>
    </div>
  );
}
