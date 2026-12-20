const shortDateFormatter = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
});

const relativeDateFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function formatDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return shortDateFormatter.format(date);
}

export function formatRelativeDate(value: string | Date, now = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'recently';
  const differenceInDays = Math.round((date.getTime() - now.getTime()) / 86_400_000);
  if (Math.abs(differenceInDays) < 31) {
    return relativeDateFormatter.format(differenceInDays, 'day');
  }
  const differenceInMonths = Math.round(differenceInDays / 30.44);
  if (Math.abs(differenceInMonths) < 12) {
    return relativeDateFormatter.format(differenceInMonths, 'month');
  }
  return relativeDateFormatter.format(Math.round(differenceInDays / 365.25), 'year');
}

export function toIsoDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export interface MonthDate {
  year: number;
  month: number;
}

const monthDateFormatter = new Intl.DateTimeFormat('en', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC'
});

/** Formats a configured month, such as `{ year: 2024, month: 10 }`, as "October 2024". */
export function formatMonthDate(date: MonthDate): string {
  return monthDateFormatter.format(new Date(Date.UTC(date.year, date.month - 1, 1)));
}

/** Returns the `<time datetime>` value for a configured month, such as "2024-10". */
export function toMonthDateAttribute(date: MonthDate): string {
  return `${date.year}-${String(date.month).padStart(2, '0')}`;
}
