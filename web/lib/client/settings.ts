import { isWriteIn, type WriteIn } from '@/lib/languages';

const KEY = 'talk-am-write-in';

/** Remembers the chosen language in this browser. Storage can be missing; then it just doesn't stick. */
export function loadWriteIn(): WriteIn {
  try {
    const saved = localStorage.getItem(KEY);
    return isWriteIn(saved) ? saved : 'spoken';
  } catch {
    return 'spoken';
  }
}

export function saveWriteIn(value: WriteIn): void {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Private mode or full storage.
  }
}
