import type { UserDisplaySource } from '@/lib/user-display';

export function extractUserFirstName(
  user: UserDisplaySource | null | undefined,
): string | null {
  if (user === null || user === undefined) {
    return null;
  }
  const metadata = user.user_metadata ?? null;
  const fullName =
    metadata !== null && typeof metadata.full_name === 'string'
      ? metadata.full_name.trim()
      : '';
  const altName =
    metadata !== null && typeof metadata.name === 'string'
      ? metadata.name.trim()
      : '';
  const rawName = fullName !== '' ? fullName : altName;
  if (rawName !== '') {
    const first = rawName.split(/\s+/)[0]?.trim() ?? '';
    return first !== '' ? first : null;
  }
  const email = typeof user.email === 'string' ? user.email.trim() : '';
  const localPart = email.split('@')[0]?.trim() ?? '';
  if (localPart === '') {
    return null;
  }
  const firstToken = localPart.split(/[._\-\s]+/)[0]?.trim() ?? '';
  return firstToken !== '' ? firstToken : null;
}

export function pickWelcomeGreeting(
  firstName: string | null,
  hour: number,
  randomValue = Math.random(),
): string {
  const safeName = firstName?.trim() ?? '';
  const defaultPool = [
    'Mulai dari mana?',
    safeName !== '' ? `Ada tugas apa, ${safeName}?` : 'Ada tugas apa?',
    'Siap untuk memberi task?',
  ];

  let pool: string[];
  if (hour >= 4 && hour < 12) {
    const morning =
      safeName !== ''
        ? `Menjadi early bird, ${safeName}?`
        : 'Menjadi early bird?';
    pool = [morning, ...defaultPool];
  } else if (hour >= 19 || hour < 4) {
    pool = ['Ada perlu untuk lembur?', ...defaultPool];
  } else {
    pool = defaultPool;
  }

  const clamped = Number.isFinite(randomValue)
    ? Math.min(Math.max(randomValue, 0), 0.999999)
    : 0;
  const index = Math.floor(clamped * pool.length);
  return pool[index] ?? defaultPool[0]!;
}
