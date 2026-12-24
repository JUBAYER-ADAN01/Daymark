import { Clock } from 'lucide-react';
import type { ReminderState, ReminderType } from '../../shared/types';

interface ReminderBannerProps {
  reminders: ReminderState[];
  onOpen: (type: ReminderType) => void;
  onSnooze: (type: ReminderType) => void;
  onDismiss: (type: ReminderType) => void;
}

export function ReminderBanner({ reminders, onOpen, onSnooze, onDismiss }: ReminderBannerProps) {
  if (reminders.length === 0) return null;
  const first = reminders[0];

  return (
    <div
      role="status"
      className="animate-enter mb-6 flex flex-col justify-between gap-4 rounded-xl border border-accent/35 bg-accent-soft px-5 py-4 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={1.85} />
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-accent">
            <span className="font-semibold">{first.title}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {first.isMissed ? `Missed at ${first.scheduledTime}` : `Scheduled ${first.scheduledTime}`}
            </span>
          </div>
          <p className="mt-0.5 text-[13.5px] text-ink">{first.message}</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onOpen(first.type)}
          className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap"
        >
          {first.type === 'planning' ? 'Open planning' : 'Start check-in'}
        </button>
        <button
          type="button"
          onClick={() => onSnooze(first.type)}
          className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-hover whitespace-nowrap"
        >
          Snooze 15m
        </button>
        <button
          type="button"
          onClick={() => onDismiss(first.type)}
          className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted hover:text-ink whitespace-nowrap"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
