import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { computeDailyMetric } from '../../shared/analytics';
import {
  formatLocalMonth,
  getDaysInMonth,
  getDisplayDate,
  getMonthLabel,
  parseLocalDate,
  shiftMonth,
} from '../../shared/dates';
import type { CheckIn, DailyPlan, Task } from '../../shared/types';

interface CalendarViewProps {
  today: string;
  tasks: Task[];
  plans: DailyPlan[];
  checkIns: CheckIn[];
  onOpenDayInToday: (date: string) => void;
  onAddTaskForDate: (date: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({
  today,
  tasks,
  plans,
  checkIns,
  onOpenDayInToday,
  onAddTaskForDate,
}: CalendarViewProps) {
  const [month, setMonth] = useState(formatLocalMonth(parseLocalDate(today)));
  const [selectedDate, setSelectedDate] = useState(today);

  const days = getDaysInMonth(month);
  const firstWeekday = parseLocalDate(days[0]).getDay();
  const leadingBlanks = Array.from({ length: firstWeekday }, (_, i) => i);

  const selectedMetric = computeDailyMetric(selectedDate, tasks, checkIns, plans);
  const selectedTasks = tasks
    .filter((t) => t.scheduledDate === selectedDate)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const selectedCheckIns = checkIns.filter((c) => c.date === selectedDate);

  return (
    <div className="animate-enter grid grid-cols-1 gap-6 xl:grid-cols-12">
      <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-8">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="font-serif text-xl font-normal text-ink">{getMonthLabel(month)}</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              aria-label="Previous month"
              className="rounded-lg border border-line p-2 text-muted hover:bg-surface-hover hover:text-ink"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMonth(today.slice(0, 7));
                setSelectedDate(today);
              }}
              className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted hover:bg-surface-hover hover:text-ink whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              aria-label="Next month"
              className="rounded-lg border border-line p-2 text-muted hover:bg-surface-hover hover:text-ink"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-medium text-subtle">
          {WEEKDAYS.map((w) => (
            <div key={w} className="pb-1">
              {w}
            </div>
          ))}
        </div>

        <div className="mt-1 grid grid-cols-7 gap-2">
          {leadingBlanks.map((b) => (
            <div key={`blank-${b}`} className="h-20 rounded-lg bg-transparent" aria-hidden="true" />
          ))}
          {days.map((date) => {
            const m = computeDailyMetric(date, tasks, checkIns, plans);
            const isSelected = date === selectedDate;
            const isToday = date === today;
            return (
              <button
                key={date}
                type="button"
                onClick={() => setSelectedDate(date)}
                aria-label={`${date}: ${m.plannedEligible} planned, ${m.completed} completed`}
                className={`flex h-20 flex-col justify-between rounded-lg border p-2 text-left transition-colors ${
                  isSelected
                    ? 'border-accent bg-accent-soft'
                    : isToday
                      ? 'border-line-strong bg-surface-2 hover:border-accent/60'
                      : 'border-line bg-canvas/40 hover:bg-surface-hover'
                }`}
              >
                <div className="flex w-full items-center justify-between text-xs">
                  <span
                    className={`font-mono tabular-nums ${
                      isToday ? 'font-semibold text-accent' : 'text-ink'
                    }`}
                  >
                    {Number(date.slice(8))}
                  </span>
                  {m.completionRate !== null && (
                    <span className="font-mono text-[10.5px] tabular-nums text-subtle">
                      {m.completionRate}%
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  {m.plannedEligible > 0 && (
                    <div className="h-1 w-full overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${m.completionRate ?? 0}%` }}
                      />
                    </div>
                  )}
                  <p className="truncate text-[10.5px] text-subtle tabular-nums">
                    {m.plannedEligible > 0
                      ? `${m.completed}/${m.plannedEligible} done`
                      : m.checkInCount > 0
                        ? `${m.checkInCount} check-in`
                        : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <aside className="rounded-2xl border border-line bg-surface p-6 xl:col-span-4">
        <p className="text-xs text-subtle">Selected day</p>
        <h3 className="mt-1 font-serif text-lg text-ink">{getDisplayDate(selectedDate)}</h3>

        <div className="mt-4 flex items-center gap-4 border-y border-line py-3 text-[13px] tabular-nums">
          <div>
            <p className="text-xs text-subtle">Planned</p>
            <p className="font-mono font-semibold text-ink">{selectedMetric.plannedEligible}</p>
          </div>
          <div>
            <p className="text-xs text-subtle">Completed</p>
            <p className="font-mono font-semibold text-ok">{selectedMetric.completed}</p>
          </div>
          <div>
            <p className="text-xs text-subtle">Rate</p>
            <p className="font-mono font-semibold text-ink">
              {selectedMetric.completionRate === null ? '—' : `${selectedMetric.completionRate}%`}
            </p>
          </div>
        </div>

        {selectedMetric.focusStatement && (
          <div className="mt-4">
            <p className="text-xs text-subtle">Daily focus</p>
            <p className="mt-1 text-[13px] text-muted">{selectedMetric.focusStatement}</p>
          </div>
        )}

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-medium text-ink">
              Tasks ({selectedTasks.length})
            </p>
            <button
              type="button"
              onClick={() => onAddTaskForDate(selectedDate)}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              <Plus className="h-3 w-3" /> Add
            </button>
          </div>
          {selectedTasks.length === 0 ? (
            <p className="text-[13px] text-subtle">
              No tasks logged for this day. Missing days are not counted as zero productivity.
            </p>
          ) : (
            <ul className="space-y-1.5 text-[13px]">
              {selectedTasks.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2"
                >
                  <span
                    className={`truncate ${
                      t.status === 'completed' ? 'text-subtle line-through' : 'text-ink'
                    }`}
                  >
                    {t.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-subtle">{t.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {selectedCheckIns.length > 0 && (
          <p className="mt-4 text-xs text-subtle">
            {selectedCheckIns.length} check-in{selectedCheckIns.length === 1 ? '' : 's'} saved on this day.
          </p>
        )}

        <button
          type="button"
          onClick={() => onOpenDayInToday(selectedDate)}
          className="mt-6 w-full rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover"
        >
          Open day in planner
        </button>
      </aside>
    </div>
  );
}
