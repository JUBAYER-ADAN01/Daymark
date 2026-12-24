import type { RecurrenceFrequency } from './types';

/**
 * Pure local-timezone date helpers.
 * All calendar dates use YYYY-MM-DD in local device time so DST shifts
 * never drift a task onto the previous or next calendar day.
 */
export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalMonth(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function parseLocalDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid local date string: ${dateStr}`);
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  // Construct at local noon so DST spring-forward/fall-back at 2 AM never shifts the calendar day
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function isValidLocalDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsed = parseLocalDate(dateStr);
  return formatLocalDate(parsed) === dateStr;
}

export function addLocalDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

export function shiftMonth(monthStr: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
  if (!match) throw new Error(`Invalid month string: ${monthStr}`);
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = new Date(y, m - 1 + delta, 1, 12, 0, 0, 0);
  return formatLocalMonth(d);
}

export function getDaysInMonth(monthStr: string): string[] {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
  if (!match) throw new Error(`Invalid month string: ${monthStr}`);
  const y = Number(match[1]);
  const m = Number(match[2]);
  const count = new Date(y, m, 0).getDate();
  const days: string[] = [];
  for (let day = 1; day <= count; day++) {
    days.push(`${match[1]}-${match[2]}-${String(day).padStart(2, '0')}`);
  }
  return days;
}

export function getMonthLabel(monthStr: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
  if (!match) return monthStr;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1, 12, 0, 0, 0);
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function getDisplayDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getShortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function getGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getNextRecurrenceDate(
  fromDate: string,
  frequency: RecurrenceFrequency
): string | null {
  if (frequency === 'none') return null;
  const base = parseLocalDate(fromDate);

  switch (frequency) {
    case 'daily':
      base.setDate(base.getDate() + 1);
      return formatLocalDate(base);
    case 'weekdays': {
      do {
        base.setDate(base.getDate() + 1);
      } while (base.getDay() === 0 || base.getDay() === 6);
      return formatLocalDate(base);
    }
    case 'weekly':
      base.setDate(base.getDate() + 7);
      return formatLocalDate(base);
    case 'monthly': {
      const targetDay = base.getDate();
      const targetMonth = base.getMonth() + 1;
      const targetYear = base.getFullYear() + Math.floor(targetMonth / 12);
      const normMonth = targetMonth % 12;
      const maxDay = new Date(targetYear, normMonth + 1, 0).getDate();
      const result = new Date(targetYear, normMonth, Math.min(targetDay, maxDay), 12, 0, 0, 0);
      return formatLocalDate(result);
    }
  }
}

export function isTimeValidHHMM(value: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value);
}

/**
 * Returns a local Date representing HH:MM on the given YYYY-MM-DD local date.
 * Handles DST transitions gracefully using local calendar components.
 */
export function localDateAtTime(dateStr: string, hhmm: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}
