import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeOverallMetrics } from '../../shared/analytics';
import { addLocalDays } from '../../shared/dates';
import type { CheckIn, DailyPlan, Goal, Task } from '../../shared/types';
import { EmptyState } from '../components/EmptyState';

interface OverallViewProps {
  today: string;
  tasks: Task[];
  goals: Goal[];
  plans: DailyPlan[];
  checkIns: CheckIn[];
  onOpenToday: () => void;
}

type RangePreset = 'all' | '30' | '90' | '365';

export function OverallView({
  today,
  tasks,
  goals,
  plans,
  checkIns,
  onOpenToday,
}: OverallViewProps) {
  const [preset, setPreset] = useState<RangePreset>('all');

  const { dateStart, dateEnd } = useMemo(() => {
    if (preset === 'all') return { dateStart: null, dateEnd: null };
    return { dateStart: addLocalDays(today, -(Number(preset) - 1)), dateEnd: today };
  }, [preset, today]);

  const metrics = useMemo(
    () => computeOverallMetrics(tasks, goals, checkIns, plans, today, dateStart, dateEnd),
    [tasks, goals, checkIns, plans, today, dateStart, dateEnd]
  );

  return (
    <div className="animate-enter space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-2xl font-normal tracking-tight text-ink">
            Long-term progress
          </h2>
          <p className="mt-1 text-[13px] text-subtle">
            Every figure below is computed directly from stored SQLite records.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Date range filter"
          className="inline-flex rounded-lg border border-line bg-surface p-0.5"
        >
          {(
            [
              ['30', '30 days'],
              ['90', '90 days'],
              ['365', '1 year'],
              ['all', 'All time'],
            ] as Array<[RangePreset, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={preset === id}
              onClick={() => setPreset(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                preset === id ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs text-subtle">Tasks completed</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {metrics.lifetimeCompleted}
          </p>
          <p className="mt-1 text-[12px] text-subtle tabular-nums">
            of {metrics.lifetimeEligible} eligible
            {metrics.lifetimeCompletionRate !== null ? ` (${metrics.lifetimeCompletionRate}%)` : ''}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs text-subtle">Daily average</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {metrics.dailyAverageCompleted ?? '—'}
          </p>
          <p className="mt-1 text-[12px] text-subtle tabular-nums">
            across {metrics.daysTracked} active day{metrics.daysTracked === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs text-subtle">Monthly average</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {metrics.monthlyAverageCompleted ?? '—'}
          </p>
          <p className="mt-1 text-[12px] text-subtle">completed per active month</p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-5">
          <p className="text-xs text-subtle">Longest streak</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
            {metrics.longestStreak}
            <span className="text-base font-normal text-subtle">
              {' '}
              {metrics.longestStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-1 text-[12px] text-subtle tabular-nums">
            Current: {metrics.currentStreak} day{metrics.currentStreak === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {metrics.lifetimeEligible === 0 && metrics.totalGoals === 0 ? (
        <EmptyState
          title="Your long-term record starts today"
          description="As you plan days, complete tasks, and check in, historical charts, category breakdowns, and milestones will populate here from real data."
          actionLabel="Go to Today"
          onAction={onOpenToday}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-ink">Historical completion</h3>
                <span className="text-xs text-subtle">Completed vs. planned</span>
              </div>

              {metrics.historicalSeries.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-subtle">
                  No task records in the selected date range.
                </p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={metrics.historicalSeries}
                      margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                    >
                      <XAxis
                        dataKey="label"
                        tick={{ fill: 'var(--text-subtle)', fontSize: 11 }}
                        axisLine={{ stroke: 'var(--border-subtle)' }}
                        tickLine={false}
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
                        dataKey="planned"
                        name="Planned"
                        fill="var(--border-strong)"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={42}
                      />
                      <Bar
                        dataKey="completed"
                        name="Completed"
                        fill="var(--color-accent)"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={42}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-5">
              <h3 className="text-[15px] font-semibold text-ink">Category breakdown</h3>
              {metrics.categoryBreakdown.length === 0 ? (
                <p className="mt-4 text-[13px] text-subtle">No categories recorded in this range.</p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {metrics.categoryBreakdown.map((cat) => (
                    <li key={cat.category}>
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-ink">{cat.category}</span>
                        <span className="font-mono text-xs tabular-nums text-subtle">
                          {cat.completed}/{cat.total} ({cat.rate ?? 0}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${cat.rate ?? 0}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Milestones & Goal History */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-6">
              <h3 className="text-[15px] font-semibold text-ink">Milestones</h3>
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {metrics.milestones.map((m) => (
                  <li
                    key={m.id}
                    className={`rounded-xl border p-4 ${
                      m.achieved ? 'border-accent/40 bg-accent-soft' : 'border-line bg-surface-2'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className={m.achieved ? 'font-semibold text-accent' : 'text-subtle'}>
                        {m.achieved ? 'Achieved' : `${m.currentValue}/${m.targetValue}`}
                      </span>
                      <span className="font-mono text-subtle">{m.thresholdLabel}</span>
                    </div>
                    <p className="mt-1.5 text-[14px] font-semibold text-ink">{m.title}</p>
                    <p className="mt-0.5 text-[12px] text-muted">{m.description}</p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-6">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-ink">Goal completion history</h3>
                <span className="font-mono text-xs tabular-nums text-subtle">
                  {metrics.completedGoals}/{metrics.totalGoals} completed
                </span>
              </div>

              {metrics.goalHistory.length === 0 ? (
                <p className="text-[13px] text-subtle">
                  Create goals in the Goals view to track long-term completion history.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {metrics.goalHistory.map((g) => (
                    <li key={g.id} className="flex items-center justify-between gap-3 py-3 text-[13px]">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{g.title}</p>
                        <p className="text-[12px] text-subtle">
                          {g.horizon.replace('_', ' ')} · {g.category} · {g.linkedTasksCompleted}/
                          {g.linkedTasksTotal} linked tasks
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-medium ${
                          g.status === 'completed' ? 'text-ok' : 'text-subtle'
                        }`}
                      >
                        {g.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
