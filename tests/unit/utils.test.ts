import { describe, expect, it } from 'vitest';

import { formatDate, formatRelativeDate, toIsoDate } from '../../src/lib/utils/date';

describe('date utilities', () => {
  describe('formatDate', () => {
    it('formats ISO strings and Date instances in the English short form', () => {
      expect(formatDate('2026-07-29')).toBe('Jul 29, 2026');
      expect(formatDate(new Date('2024-02-29T12:00:00.000Z'))).toBe('Feb 29, 2024');
    });

    it('always formats the UTC calendar date rather than the host timezone', () => {
      const latePacificEvening = new Date('2026-07-29T23:30:00-07:00');

      expect(formatDate(latePacificEvening)).toBe('Jul 30, 2026');
    });

    it('returns a stable fallback for invalid input', () => {
      expect(formatDate('not-a-date')).toBe('Date unavailable');
      expect(formatDate(new Date(Number.NaN))).toBe('Date unavailable');
    });
  });

  describe('formatRelativeDate', () => {
    const now = new Date('2026-07-29T12:00:00.000Z');

    it.each([
      ['2026-07-28T12:00:00.000Z', 'yesterday'],
      ['2026-07-29T12:00:00.000Z', 'today'],
      ['2026-07-30T12:00:00.000Z', 'tomorrow']
    ])('formats nearby date %s as %s', (value, expected) => {
      expect(formatRelativeDate(value, now)).toBe(expected);
    });

    it('uses days inside the 31-day boundary and months beyond it', () => {
      expect(formatRelativeDate('2026-08-28T12:00:00.000Z', now)).toBe('in 30 days');
      expect(formatRelativeDate('2026-08-29T12:00:00.000Z', now)).toBe('next month');
      expect(formatRelativeDate('2026-06-28T12:00:00.000Z', now)).toBe('last month');
    });

    it('uses years once the rounded month difference reaches twelve', () => {
      expect(formatRelativeDate('2027-07-29T12:00:00.000Z', now)).toBe('next year');
      expect(formatRelativeDate('2025-07-29T12:00:00.000Z', now)).toBe('last year');
    });

    it('returns a stable fallback for invalid input', () => {
      expect(formatRelativeDate('not-a-date', now)).toBe('recently');
      expect(formatRelativeDate(new Date(Number.NaN), now)).toBe('recently');
    });
  });

  describe('toIsoDate', () => {
    it('returns the UTC YYYY-MM-DD portion for strings and Date instances', () => {
      expect(toIsoDate('2026-07-29T00:00:00.000Z')).toBe('2026-07-29');
      expect(toIsoDate(new Date('2026-07-29T23:30:00-07:00'))).toBe('2026-07-30');
    });

    it('preserves valid leap-day dates', () => {
      expect(toIsoDate('2024-02-29T23:59:59.999Z')).toBe('2024-02-29');
    });

    it('returns an empty string for invalid input', () => {
      expect(toIsoDate('not-a-date')).toBe('');
      expect(toIsoDate(new Date(Number.NaN))).toBe('');
    });
  });
});
