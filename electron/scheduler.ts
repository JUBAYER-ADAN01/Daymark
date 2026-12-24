import { Notification } from 'electron';
import { computeNextTrigger, evaluateDueReminders, getReminderCopy } from '../shared/scheduler-logic';
import type { ReminderState, ReminderType } from '../shared/types';
import type { DaymarkDatabase } from './services/database';

/**
 * Native Electron reminder scheduler.
 * Uses local wall-clock checks every 30 seconds AND exact next-trigger timers
 * so DST changes and OS sleep/wake cycles never miss a scheduled reminder.
 */
export class DesktopReminderScheduler {
  private intervalHandle: NodeJS.Timeout | null = null;
  private activeTimerHandles: NodeJS.Timeout[] = [];
  private notifiedKeys = new Set<string>();

  constructor(
    private readonly db: DaymarkDatabase,
    private readonly onReminderClick: (type: ReminderType) => void
  ) {}

  public start(): void {
    this.stop();
    // Immediate check on app launch for any missed reminders while closed
    this.checkAndDispatch();
    this.scheduleNextWallClockTimers();

    // Poll every 30s to survive system sleep/wake and DST shifts cleanly
    this.intervalHandle = setInterval(() => {
      this.checkAndDispatch();
    }, 30_000);
  }

  public reschedule(): void {
    this.start();
  }

  public stop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
    for (const h of this.activeTimerHandles) clearTimeout(h);
    this.activeTimerHandles = [];
  }

  private scheduleNextWallClockTimers(): void {
    const settings = this.db.getSettings();
    const now = new Date();
    const entries: Array<{ type: ReminderType; enabled: boolean; time: string }> = [
      { type: 'planning', enabled: settings.reminders.planningEnabled, time: settings.reminders.planningTime },
      { type: 'checkin', enabled: settings.reminders.checkinEnabled, time: settings.reminders.checkinTime },
    ];

    for (const entry of entries) {
      if (!entry.enabled) continue;
      try {
        const next = computeNextTrigger(now, entry.time);
        const delayMs = next.getTime() - now.getTime();
        // Clamp to 24h max safe timeout
        if (delayMs > 0 && delayMs <= 24 * 60 * 60 * 1000) {
          const handle = setTimeout(() => {
            this.checkAndDispatch();
            this.scheduleNextWallClockTimers();
          }, delayMs + 250);
          this.activeTimerHandles.push(handle);
        }
      } catch {
        // Ignore invalid configured time
      }
    }
  }

  public getDueReminders(): ReminderState[] {
    const settings = this.db.getSettings();
    return evaluateDueReminders({
      now: new Date(),
      settings: settings.reminders,
      lastDelivered: settings.lastReminderDelivery,
      dismissed: settings.dismissedReminders,
      snoozed: settings.snoozedReminders,
    });
  }

  public checkAndDispatch(): void {
    if (!Notification.isSupported()) return;
    const due = this.getDueReminders();
    for (const item of due) {
      const key = `${item.type}:${item.date}:${item.snoozedUntil ?? 'orig'}`;
      if (this.notifiedKeys.has(key)) continue;
      this.notifiedKeys.add(key);

      const copy = getReminderCopy(item.type);
      const n = new Notification({
        title: item.isMissed ? `DAYMARK — Missed ${copy.title}` : `DAYMARK — ${copy.title}`,
        body: copy.message,
        silent: false,
      });
      n.on('click', () => {
        this.onReminderClick(item.type);
      });
      n.show();
    }
  }

  public sendTest(): { ok: boolean; message: string } {
    if (!Notification.isSupported()) {
      return {
        ok: false,
        message: 'Native OS notifications are not supported in this desktop session.',
      };
    }
    const n = new Notification({
      title: 'DAYMARK — Test Notification',
      body: 'Desktop notifications are working properly on this computer.',
    });
    n.on('click', () => this.onReminderClick('planning'));
    n.show();
    return { ok: true, message: 'Test notification sent.' };
  }
}
