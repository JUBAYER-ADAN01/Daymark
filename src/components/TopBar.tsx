import { Bell, Menu, Plus } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { getDisplayDate } from '../../shared/dates';
import type { NavSection, ReminderState } from '../../shared/types';

const VIEW_TITLES: Record<NavSection, string> = {
  overview: 'Overview',
  today: 'Today',
  goals: 'Goals',
  calendar: 'Calendar',
  monthly: 'Monthly Insights',
  overall: 'Overall Progress',
  intelligence: 'Progress Intelligence',
  settings: 'Settings',
};

interface TopBarProps {
  active: NavSection;
  today: string;
  dueReminders: ReminderState[];
  onQuickAdd: () => void;
  onOpenMobileMenu: () => void;
  onOpenReminderTarget: (type: 'planning' | 'checkin') => void;
  onDismissReminder: (type: 'planning' | 'checkin') => void;
  onSnoozeReminder: (type: 'planning' | 'checkin') => void;
}

export function TopBar({
  active,
  today,
  dueReminders,
  onQuickAdd,
  onOpenMobileMenu,
  onOpenReminderTarget,
  onDismissReminder,
  onSnoozeReminder,
}: TopBarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    if (notifOpen) document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [notifOpen]);

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-line bg-canvas/95 px-4 sm:px-7">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line text-muted hover:bg-surface-hover hover:text-ink lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 text-sm">
            <h1 className="truncate font-semibold text-ink">{VIEW_TITLES[active]}</h1>
            <span className="hidden text-subtle sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden truncate text-[13px] text-subtle sm:inline tabular-nums">
              {getDisplayDate(today)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <div className="relative" ref={popRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className={`relative inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              dueReminders.length > 0
                ? 'border-accent/40 bg-accent-soft text-accent'
                : 'border-line bg-surface text-muted hover:bg-surface-hover hover:text-ink'
            }`}
            aria-label={
              dueReminders.length > 0
                ? `${dueReminders.length} pending reminders`
                : 'Reminders'
            }
            aria-expanded={notifOpen}
          >
            <Bell className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            {dueReminders.length > 0 && (
              <span className="font-mono text-xs tabular-nums">{dueReminders.length}</span>
            )}
          </button>

          {notifOpen && (
            <div
              role="dialog"
              aria-label="Reminder notifications"
              className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-line-strong bg-surface p-4 shadow-xl"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">Reminders</span>
                <span className="text-[11px] text-subtle">Local device time</span>
              </div>
              {dueReminders.length === 0 ? (
                <p className="text-[13px] text-subtle">
                  No active or missed reminders right now. Your 6:00 AM and 11:00 AM schedule is configurable in Settings.
                </p>
              ) : (
                <div className="space-y-3">
                  {dueReminders.map((r) => (
                    <div
                      key={`${r.type}-${r.date}`}
                      className="rounded-lg border border-line bg-surface-2 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-ink">{r.title}</span>
                        <span className="font-mono tabular-nums text-subtle">
                          {r.isMissed ? `Missed · ${r.scheduledTime}` : r.scheduledTime}
                        </span>
                      </div>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{r.message}</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onOpenReminderTarget(r.type);
                            setNotifOpen(false);
                          }}
                          className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-ink hover:bg-accent-hover whitespace-nowrap"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onSnoozeReminder(r.type)}
                          className="rounded-md border border-line-strong px-2.5 py-1 text-xs font-medium text-muted hover:text-ink whitespace-nowrap"
                        >
                          Snooze 15m
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismissReminder(r.type)}
                          className="rounded-md px-2 py-1 text-xs font-medium text-subtle hover:text-ink whitespace-nowrap"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onQuickAdd}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3.5 text-[13px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
          <span>Add task</span>
        </button>
      </div>
    </header>
  );
}
