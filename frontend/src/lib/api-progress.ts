type ApiProgressListener = (activeCount: number) => void;

let activeRequestCount = 0;
const listeners = new Set<ApiProgressListener>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener(activeRequestCount);
  }
}

export function beginApiRequest(): void {
  activeRequestCount += 1;
  notifyListeners();
}

export function endApiRequest(): void {
  if (activeRequestCount === 0) {
    return;
  }
  activeRequestCount = Math.max(0, activeRequestCount - 1);
  notifyListeners();
}

export function getActiveApiRequestCount(): number {
  return activeRequestCount;
}

export function subscribeApiRequestCount(listener: ApiProgressListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetApiProgressForTests(): void {
  activeRequestCount = 0;
  listeners.clear();
}
