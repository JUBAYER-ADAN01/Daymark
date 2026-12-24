import { formatLocalDate, isTimeValidHHMM, localDateAtTime } from './dates';
import type { ReminderSettings, ReminderState, ReminderType } from './types';

export interface ReminderEvaluationInput {
  now: Date;
  settings: ReminderSettings;
  lastDelivered: Partial<Record<ReminderType, string>>;
  dismissed: Partial<Record<ReminderType, string>>;
  snoozed: Partial<Record<ReminderType, { date: string; until: string }>>;
  missedGraceMinutes?: number;
}

const REMINDER_COPY: Record<ReminderType, { title: string; message: string }> = {
  planning: {
    title: 'Daily Planning',
    message: "Good morning. It's time to set your goals for today.",
  },
  checkin: {
    title: 'Progress Check-In',
    message: 'Time for your progress check-in. What have you accomplished so far?',
  },
};

/**
 * Computes the next scheduled Date for a daily HH:MM reminder in local time.
 * Always derives the next calendar occurrence from local wall-clock parts so DST
 * transitions keep firing at the user's intended local hour (e.g. 06:00, 11:00).
 */
export function computeNextTrigger(now: Date, hhmm: string): Date {
  if (!isTimeValidHHMM(hhmm)) {
    throw new Error(`Invalid reminder time format: ${hhmm}`);
  }
  const todayStr = formatLocalDate(now);
  const candidateToday = localDateAtTime(todayStr, hhmm);
  if (candidateToday.getTime() > now.getTime()) {
    return candidateToday;
  }
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12, 0, 0, 0);
  return localDateAtTime(formatLocalDate(tomorrow), hhmm);
}

/**
 * Evaluates which reminders are currently due or were missed today while the app was closed.
 * Does not fire if dismissed today or currently snoozed into the future.
 */
export function evaluateDueReminders(input: ReminderEvaluationInput): ReminderState[] {
  const { now, settings, lastDelivered, dismissed, snoozed, missedGraceMinutes = 2 } = input;
  const today = formatLocalDate(now);
  const results: ReminderState[] = [];

  const configs: Array<{ type: ReminderType; enabled: boolean; time: string }> = [
    { type: 'planning', enabled: settings.planningEnabled, time: settings.planningTime },
    { type: 'checkin', enabled: settings.checkinEnabled, time: settings.checkinTime },
  ];

  for (const cfg of configs) {
    if (!cfg.enabled || !isTimeValidHHMM(cfg.time)) continue;
    if (dismissed[cfg.type] === today) continue;

    const scheduled = localDateAtTime(today, cfg.time);
    if (now.getTime() < scheduled.getTime()) continue;

    const snoozeEntry = snoozed[cfg.type];
    if (snoozeEntry && snoozeEntry.date === today) {
      const snoozeTime = new Date(snoozeEntry.until);
      if (!Number.isNaN(snoozeTime.getTime()) && now.getTime() < snoozeTime.getTime()) {
        continue;
      }
    }

    const alreadyDeliveredToday = lastDelivered[cfg.type] === today;
    // If snooze has expired, surface it again even if it was originally delivered today
    const snoozeExpired =
      Boolean(snoozeEntry && snoozeEntry.date === today) &&
      now.getTime() >= new Date(snoozeEntry!.until).getTime();

    if (alreadyDeliveredToday && !snoozeExpired) continue;

    const minutesPast = (now.getTime() - scheduled.getTime()) / 60000;
    const isMissed = !snoozeExpired && minutesPast >= missedGraceMinutes;

    results.push({
      type: cfg.type,
      date: today,
      scheduledTime: cfg.time,
      status: snoozeExpired ? 'snoozed' : 'pending',
      snoozedUntil: snoozeExpired ? snoozeEntry!.until : null,
      isMissed,
      title: REMINDER_COPY[cfg.type].title,
      message: REMINDER_COPY[cfg.type].message,
    });
  }

  return results;
}

export function getReminderCopy(type: ReminderType): { title: string; message: string } {
  return REMINDER_COPY[type];
}

export function computeSnoozeUntil(now: Date, minutes: number = 15): string {
  return new Date(now.getTime() + minutes * 60 * 1000).toISOString();
}
