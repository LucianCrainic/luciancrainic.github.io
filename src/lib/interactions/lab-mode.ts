export const LAB_MODE_STORAGE_KEY = 'ldc-lab-mode';

export function parseLabModeValue(value: string | null): boolean {
  return value === '1';
}

export function serializeLabModeValue(enabled: boolean): string | null {
  return enabled ? '1' : null;
}
