export const KONAMI_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a'
] as const;

export function normalizeSequenceKey(key: string): string {
  return key.length === 1 ? key.toLocaleLowerCase() : key;
}

export function advanceKonamiSequence(currentIndex: number, key: string): number {
  const normalizedKey = normalizeSequenceKey(key);
  const safeIndex =
    Number.isInteger(currentIndex) && currentIndex >= 0 && currentIndex < KONAMI_SEQUENCE.length
      ? currentIndex
      : 0;

  if (normalizedKey === KONAMI_SEQUENCE[safeIndex]) {
    return safeIndex + 1;
  }

  return normalizedKey === KONAMI_SEQUENCE[0] ? 1 : 0;
}

export function isKonamiSequenceComplete(index: number): boolean {
  return index === KONAMI_SEQUENCE.length;
}
