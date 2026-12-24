import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeMonthlyMetrics } from '../../shared/analytics';
import { getMonthLabel, parseLocalDate, shiftMonth } from '../../shared/dates';
import type { CheckIn, DailyPlan, Task } from '../../shared/types';
import { EmptyState } from '../components/EmptyState';

interface MonthlyViewProps {
  today: string;
  tasks: Task[];
  plans: DailyPlan[];
  checkIns: CheckIn[];
  onOpenDay: (date: string) => void;
}

function heatColor(rate: number | null, hasTasks: boolean): string {
  if (!hasTasks || rate === null) return 'var(--heat-0)';
  if (rate >= 85) return 'var(--heat-4)';
  if (rate >= 60) return 'var(--heat-3)';
  if (rate >= 30) return 'var(--heat-2)';
  return 'var(--heat-1)';
}

export function MonthlyView({ today, tasks, plans, checkIns, onOpenDay }: MonthlyViewProps) {
  const [month, setMonth] = useState(today.slice(0, 7));

  const metrics = useMemo(
    () => computeMonthlyMetrics(month, tasks, checkIns, plans, today),
    [month, tasks, checkIns, plans, today]
  );

  const firstWeekday = parseLocalDate(metrics.days[0].date).getDay();
  const leadingBlanks = Array.from({ length: firstWeekday }, (_, i) => i);

  return (
    <div className="animate-enter space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-2xl font-normal tracking-tight text-ink">
            {getMonthLabel(month)}
          </h2>
          <p className="mt-1 text-[13px] text-subtle">
            Only days with eligible planned tasks are included in averages—missing days are never
            counted as 0%.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            aria-label="Previous month"
            className="rounded-lg border border-line bg-surface p-2 text-muted hover:bg-surface-hover hover:text-ink"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMonth(today.slice(0, 7))}
            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-muted hover:bg-surface-hover hover:text-ink whitespace-nowrap"
          >
            Current month
          </button>
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            aria-label="Next month"
            className="rounded-lg border border-line bg-surface p-2 text-muted hover:bg-surface-hover hover:text-ink"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs text-subtle">Completed / planned</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {metrics.totalCompleted}
            <span className="text-base font-normal text-subtle"> / {metrics.totalPlanned}</span>
          </p>
          <p className="mt-1 text-[12px] text-subtle tabular-nums">
            {metrics.comparison.hasPreviousData
              ? `${metrics.comparison.completedDelta! >= 0 ? '+' : ''}${metrics.comparison.completedDelta} vs ${metrics.previousMonth}`
              : `No prior records in ${metrics.previousMonth}`}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs text-subtle">Average daily completion</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {metrics.averageDailyCompletion === null ? '—' : `${metrics.averageDailyCompletion}%`}
          </p>
          <p className="mt-1 text-[12px] text-subtle tabular-nums">
            {metrics.comparison.averageDelta !== null
              ? `${metrics.comparison.averageDelta >= 0 ? '+' : ''}${metrics.comparison.averageDelta} pts vs prev month`
              : `${metrics.daysTracked} tracked day${metrics.daysTracked === 1 ? '' : 's'}`}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs text-subtle">Consistency (days ≥ 70%)</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {metrics.consistencyRate === null ? '—' : `${metrics.consistencyRate}%`}
          </p>
          <p className="mt-1 text-[12px] text-subtle tabular-nums">
            Current streak: {metrics.currentStreak} day{metrics.currentStreak === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs text-subtle">Best day</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {metrics.bestDay ? `${metrics.bestDay.rate}%` : '—'}
          </p>
          <p className="mt-1 text-[12px] text-subtle tabular-nums">
            {metrics.bestDay
              ? `${metrics.bestDay.date} · ${metrics.bestDay.completed}/${metrics.bestDay.total}`
              : 'No data recorded'}
          </p>
        </div>
      </div>

      {metrics.daysTracked === 0 ? (
        <EmptyState
          title={`No tracked tasks in ${getMonthLabel(month)}`}
          description="DAYMARK never fabricates historical records. Add tasks in Today or switch to another month with saved entries."
          actionLabel="Open Today"
          onAction={() => onOpenDay(today)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Calendar Heatmap */}
          <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-ink">Completion heatmap</h3>
              <div className="flex items-center gap-1.5 text-[11px] text-subtle">
                <span>No data</span>
                {[0, 1, 2, 3, 4].map((lvl) => (
                  <span
                    key={lvl}
                    className="h-3 w-3 rounded-sm"
                    style={{ backgroundColor: `var(--heat-${lvl})` }}
                    aria-hidden="true"
                  />
                ))}
                <span>100%</span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-2 text-center text-[11px] text-subtle">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="mt-2 grid grid-cols-7 gap-2">
              {leadingBlanks.map((b) => (
                <div key={`b-${b}`} className="aspect-square" aria-hidden="true" />
              ))}
              {metrics.days.map((day) => {
                const hasTasks = day.plannedEligible > 0;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => onOpenDay(day.date)}
                    title={
                      hasTasks
                        ? `${day.date}: ${day.completed}/${day.plannedEligible} (${day.completionRate}%)`
                        : `${day.date}: No planned tasks`
                    }
                    aria-label={
                      hasTasks
                        ? `${day.date}, ${day.completionRate}% complete`
                        : `${day.date}, no data`
                    }
                    className="flex aspect-square flex-col items-center justify-center rounded-lg border border-line/60 text-xs font-mono tabular-nums transition-transform hover:scale-[1.03]"
                    style={{ backgroundColor: heatColor(day.completionRate, hasTasks) }}
                  >
                    <span
                      className={
                        hasTasks && (day.completionRate ?? 0) >= 60
                          ? 'font-semibold text-white'
                          : 'text-ink'
                      }
                    >
                      {Number(day.date.slice(8))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Unfinished vs Completed Trend */}
          <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-ink">Daily completion &amp; unfinished</h3>
              <span className="text-xs text-subtle tabular-nums">
                {metrics.totalUnfinished} unfinished total
              </span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.unfinishedTrend}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                >
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--text-subtle)', fontSize: 10 }}
                    axisLine={{ stroke: 'var(--border-subtle)' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, (max: number) => Math.max(3, max + 1)]}
                    tick={{ fill: 'var(--text-subtle)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--bg-surface-hover)' }}
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-strong)',
                      borderRadius: '8px',
                      color: 'var(--text-ink)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="completed"
                    name="Completed"
                    stackId="m"
                    fill="var(--color-accent)"
                    radius={[0, 0, 2, 2]}
                    maxBarSize={18}
                  />
                  <Bar
                    dataKey="unfinished"
                    name="Unfinished"
                    stackId="m"
                    fill="var(--border-strong)"
                    radius={[2, 2, 0, 0]}
                    maxBarSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
