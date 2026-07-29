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
