import { ArrowRight, Check, Circle } from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeDailyMetric } from '../../shared/analytics';
import { addLocalDays, getGreeting, getShortDate } from '../../shared/dates';
import type {
  CheckIn,
  DailyPlan,
  Goal,
  NavSection,
  Task,
} from '../../shared/types';
import { EmptyState } from '../components/EmptyState';
import { ProgressRing } from '../components/ProgressRing';

interface OverviewViewProps {
  today: string;
  displayName: string;
  tasks: Task[];
  goals: Goal[];
  plans: DailyPlan[];
  checkIns: CheckIn[];
  onToggleTaskComplete: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onQuickAdd: () => void;
  onNavigate: (section: NavSection) => void;
}

const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };

export function OverviewView({
  today,
  displayName,
  tasks,
  goals,
  plans,
  checkIns,
  onToggleTaskComplete,
  onEditTask,
  onQuickAdd,
  onNavigate,
}: OverviewViewProps) {
  const metric = computeDailyMetric(today, tasks, checkIns, plans);
  const todayTasks = tasks
    .filter((t) => t.scheduledDate === today && t.status !== 'cancelled')
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const todayCheckIns = checkIns
    .filter((c) => c.date === today)
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const todayPlan = plans.find((p) => p.date === today);

  const priorityTasks = todayTasks
    .filter((t) => t.status !== 'completed')
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
    .slice(0, 5);

  const last7Days = Array.from({ length: 7 }, (_, i) => addLocalDays(today, i - 6)).map((date) => {
    const m = computeDailyMetric(date, tasks, checkIns, plans);
    return {
      date,
      label: getShortDate(date),
      completed: m.completed,
      remaining: m.remaining,
      rate: m.completionRate,
    };
  });
  const hasWeeklyData = last7Days.some((d) => d.completed + d.remaining > 0);

  const goalTitle = (id: string | null) =>
    id ? goals.find((g) => g.id === id)?.title ?? null : null;

  const recentActivity = [
    ...tasks
      .flatMap((t) =>
        (t.history ?? []).map((h) => ({
          id: h.id,
          createdAt: h.createdAt,
          label: `${t.title} — ${h.note || h.eventType.replace('_', ' ')}`,
          date: t.scheduledDate,
        }))
      )
      .slice(0, 12),
    ...checkIns.map((c) => ({
      id: `ci-${c.id}`,
      createdAt: c.recordedAt,
      label: `Progress check-in recorded${c.obstacles ? ` · obstacle noted` : ''}`,
      date: c.date,
    })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  const greeting = getGreeting();

  return (
    <div className="animate-enter space-y-8">
      {/* Hero Summary Row */}
      <section className="flex flex-col justify-between gap-6 rounded-2xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:p-7">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-accent">
            {today} · {todayCheckIns.length} check-in{todayCheckIns.length === 1 ? '' : 's'} today
          </p>
          <h2 className="mt-1.5 font-serif text-3xl font-normal tracking-tight text-ink">
            {greeting}
            {displayName ? `, ${displayName}` : ''}.
          </h2>
          <p className="mt-2.5 max-w-2xl text-[14.5px] leading-relaxed text-muted">
            {todayPlan?.focusStatement?.trim()
              ? todayPlan.focusStatement
              : 'No daily focus set yet. Open Today to write your intention and choose the tasks that matter most.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('today')}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink transition-colors hover:bg-accent-hover whitespace-nowrap"
            >
              <span>Open daily plan</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onQuickAdd}
              className="rounded-lg border border-line-strong px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-surface-hover whitespace-nowrap"
            >
              Quick add task
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-5 sm:border-l sm:border-line sm:pl-7">
          <ProgressRing
            percent={metric.completionRate}
            label={metric.plannedEligible === 0 ? 'No tasks yet' : 'Complete'}
          />
          <div className="space-y-1.5 text-[13px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-subtle">Planned</span>
              <span className="font-mono font-semibold tabular-nums text-ink">
                {metric.plannedEligible}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-subtle">Completed</span>
              <span className="font-mono font-semibold tabular-nums text-ok">
                {metric.completed}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-subtle">Remaining</span>
              <span className="font-mono font-semibold tabular-nums text-ink">
                {metric.remaining}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Priority Tasks & 7-day Completion Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-[15px] font-semibold text-ink">Priority tasks for today</h3>
            <button
              type="button"
              onClick={() => onNavigate('today')}
              className="text-xs font-medium text-accent hover:underline whitespace-nowrap"
            >
              View all ({todayTasks.length})
            </button>
          </div>

          {priorityTasks.length === 0 ? (
            metric.plannedEligible > 0 && metric.remaining === 0 ? (
              <div className="rounded-xl border border-line bg-surface-2 px-5 py-8 text-center">
                <p className="text-sm font-semibold text-ok">All planned tasks complete</p>
                <p className="mt-1 text-[13px] text-muted">
                  You completed {metric.completed} of {metric.plannedEligible} eligible tasks today.
                </p>
              </div>
            ) : (
              <EmptyState
                title="Start with 2–3 clear tasks"
                description="Your day starts empty with no fake entries. Add what you intend to accomplish today to track real progress."
                actionLabel="Add first task"
                onAction={onQuickAdd}
              />
            )
          ) : (
            <ul className="divide-y divide-line">
              {priorityTasks.map((task) => {
                const linkedGoal = goalTitle(task.goalId);
                return (
                  <li key={task.id} className="flex items-start gap-3 py-3 first:pt-1 last:pb-1">
                    <button
                      type="button"
                      onClick={() => onToggleTaskComplete(task)}
                      aria-label={`Mark "${task.title}" as completed`}
                      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-line-strong text-transparent transition-colors hover:border-accent"
                    >
                      <Circle className="h-3 w-3" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onEditTask(task)}
                        className="text-left text-[14px] font-medium text-ink hover:text-accent"
                      >
                        {task.title}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-subtle">
                        <span
                          className={
                            task.priority === 'urgent'
                              ? 'text-danger'
                              : task.priority === 'high'
                                ? 'text-accent'
                                : 'text-subtle'
                          }
                        >
                          {task.priority} priority
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{task.category}</span>
                        {linkedGoal && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{linkedGoal}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="flex flex-col rounded-2xl border border-line bg-surface p-6 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-ink">Last 7 days</h3>
            <span className="text-xs text-subtle">Completed vs. remaining</span>
          </div>

          {!hasWeeklyData ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line-strong px-4 py-10 text-center">
              <p className="text-[13.5px] font-medium text-ink">No 7-day history yet</p>
              <p className="mt-1 max-w-xs text-[12.5px] text-subtle">
                Days with no tasks are never counted as 0% productivity. Data appears here as you log days.
              </p>
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={last7Days} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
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
                    dataKey="completed"
                    name="Completed"
                    stackId="a"
                    fill="var(--color-accent)"
                    radius={[0, 0, 3, 3]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="remaining"
                    name="Remaining"
                    stackId="a"
                    fill="var(--border-strong)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Split: Daily Timeline (Morning Plan + Check-Ins) & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-[15px] font-semibold text-ink">Today&apos;s timeline</h3>
            <button
              type="button"
              onClick={() => onNavigate('today')}
              className="text-xs font-medium text-accent hover:underline whitespace-nowrap"
            >
              Add check-in
            </button>
          </div>

          <ol className="space-y-4">
            <li className="border-b border-line pb-4">
              <div className="flex items-center justify-between gap-2 text-xs text-subtle">
                <span className="font-semibold text-ink">Morning plan</span>
                <span className="font-mono tabular-nums">
                  {todayPlan ? `Updated ${new Date(todayPlan.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Not set'}
                </span>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                {todayPlan?.focusStatement?.trim() || 'No focus statement recorded for today yet.'}
              </p>
              {todayPlan?.notes?.trim() && (
                <p className="mt-1 text-[12.5px] text-subtle">{todayPlan.notes}</p>
              )}
            </li>

            {todayCheckIns.length === 0 ? (
              <li className="text-[13px] text-subtle">
                No check-ins logged today yet. Check-ins recorded at 11:00 AM (or any other time) appear here in chronological order.
              </li>
            ) : (
              todayCheckIns.map((ci, idx) => (
                <li key={ci.id} className="border-b border-line pb-4 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-ink">Check-in #{idx + 1}</span>
                    <span className="font-mono tabular-nums text-subtle">
                      {new Date(ci.recordedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1 text-[13px] text-muted">
                    {ci.newlyCompletedText && (
                      <p>
                        <span className="text-ink">Progress:</span> {ci.newlyCompletedText}
                      </p>
                    )}
                    {ci.obstacles && (
                      <p>
                        <span className="text-ink">Obstacles:</span> {ci.obstacles}
                      </p>
                    )}
                    {ci.unexpectedActivities && (
                      <p>
                        <span className="text-ink">Unexpected:</span> {ci.unexpectedActivities}
                      </p>
                    )}
                    {ci.notes && (
                      <p>
                        <span className="text-ink">Notes:</span> {ci.notes}
                      </p>
                    )}
                  </div>
                </li>
              ))
            )}
          </ol>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-ink">Recent activity</h3>
            <span className="text-xs text-subtle">From local history</span>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-[13px] text-subtle">
              Every task created, completed, moved, or check-in saved is logged here automatically.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {recentActivity.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-2.5 text-[13px]">
                  <span className="flex items-start gap-2 text-muted min-w-0">
                    {item.label.includes('completed') ? (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />
                    ) : null}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-subtle">
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
