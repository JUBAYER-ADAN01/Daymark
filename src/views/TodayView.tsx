import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Edit3,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { computeDailyMetric } from '../../shared/analytics';
import { addLocalDays, getDisplayDate } from '../../shared/dates';
import type { CheckIn, DailyPlan, Goal, Task } from '../../shared/types';
import { EmptyState } from '../components/EmptyState';

interface TodayViewProps {
  selectedDate: string;
  today: string;
  tasks: Task[];
  goals: Goal[];
  plans: DailyPlan[];
  checkIns: CheckIn[];
  onChangeDate: (date: string) => void;
  onSavePlan: (date: string, focusStatement: string, notes: string) => Promise<void>;
  onQuickCreateTask: (title: string, date: string) => Promise<void>;
  onOpenNewTask: (date: string) => void;
  onEditTask: (task: Task) => void;
  onToggleComplete: (task: Task) => void;
  onMoveTaskTomorrow: (task: Task) => void;
  onReorderTasks: (date: string, orderedIds: string[]) => Promise<void>;
  onDeleteTask: (task: Task) => void;
  onCreateCheckIn: (payload: {
    date: string;
    completedTaskIds: string[];
    unfinishedTaskIds: string[];
    newlyCompletedText: string;
    obstacles: string;
    unexpectedActivities: string;
    notes: string;
    unfinishedExplanations: Record<string, string>;
  }) => Promise<void>;
}

export function TodayView({
  selectedDate,
  today,
  tasks,
  goals,
  plans,
  checkIns,
  onChangeDate,
  onSavePlan,
  onQuickCreateTask,
  onOpenNewTask,
  onEditTask,
  onToggleComplete,
  onMoveTaskTomorrow,
  onReorderTasks,
  onDeleteTask,
  onCreateCheckIn,
}: TodayViewProps) {
  const [activeTab, setActiveTab] = useState<'plan' | 'checkin'>('plan');
  const [quickTitle, setQuickTitle] = useState('');
  const [focusStatement, setFocusStatement] = useState('');
  const [planNotes, setPlanNotes] = useState('');
  const [savingPlan, setSavingPlan] = useState(false);

  // Check-in form state
  const [newlyCompletedText, setNewlyCompletedText] = useState('');
  const [obstacles, setObstacles] = useState('');
  const [unexpectedActivities, setUnexpectedActivities] = useState('');
  const [checkInNotes, setCheckInNotes] = useState('');
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const plan = plans.find((p) => p.date === selectedDate);
  useEffect(() => {
    setFocusStatement(plan?.focusStatement ?? '');
    setPlanNotes(plan?.notes ?? '');
  }, [selectedDate, plan?.focusStatement, plan?.notes]);

  const dayTasks = tasks
    .filter((t) => t.scheduledDate === selectedDate)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const eligibleTasks = dayTasks.filter((t) => t.status !== 'cancelled');
  const unfinishedTasks = eligibleTasks.filter((t) => t.status !== 'completed');
  const completedTasks = eligibleTasks.filter((t) => t.status === 'completed');

  const dayCheckIns = checkIns
    .filter((c) => c.date === selectedDate)
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

  const metric = computeDailyMetric(selectedDate, tasks, checkIns, plans);

  const handlePlanSave = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      await onSavePlan(selectedDate, focusStatement.trim(), planNotes.trim());
    } finally {
      setSavingPlan(false);
    }
  };

  const handleQuickSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    setQuickTitle('');
    await onQuickCreateTask(trimmed, selectedDate);
  };

  const moveOrder = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= dayTasks.length) return;
    const ids = dayTasks.map((t) => t.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(nextIdx, 0, moved);
    await onReorderTasks(selectedDate, ids);
  };

  const handleCheckInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCheckIn(true);
    try {
      await onCreateCheckIn({
        date: selectedDate,
        completedTaskIds: completedTasks.map((t) => t.id),
        unfinishedTaskIds: unfinishedTasks.map((t) => t.id),
        newlyCompletedText: newlyCompletedText.trim(),
        obstacles: obstacles.trim(),
        unexpectedActivities: unexpectedActivities.trim(),
        notes: checkInNotes.trim(),
        unfinishedExplanations: explanations,
      });
      setNewlyCompletedText('');
      setObstacles('');
      setUnexpectedActivities('');
      setCheckInNotes('');
      setExplanations({});
    } finally {
      setSavingCheckIn(false);
    }
  };

  const goalName = (id: string | null) =>
    id ? goals.find((g) => g.id === id)?.title ?? null : null;

  return (
    <div className="animate-enter space-y-6">
      {/* Date switcher + Segmented routine switcher */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-2xl font-normal tracking-tight text-ink">
            {getDisplayDate(selectedDate)}
          </h2>
          <p className="mt-1 text-[13px] text-subtle tabular-nums">
            {metric.completed} of {metric.plannedEligible} completed
            <span className="mx-2" aria-hidden="true">·</span>
            {metric.completionRate === null ? 'No eligible tasks' : `${metric.completionRate}%`}
            <span className="mx-2" aria-hidden="true">·</span>
            {dayCheckIns.length} check-in{dayCheckIns.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center rounded-lg border border-line bg-surface p-0.5">
            <button
              type="button"
              onClick={() => onChangeDate(addLocalDays(selectedDate, -1))}
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surface-hover hover:text-ink whitespace-nowrap"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => onChangeDate(today)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                selectedDate === today
                  ? 'bg-accent-soft text-accent'
                  : 'text-muted hover:bg-surface-hover hover:text-ink'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => onChangeDate(addLocalDays(selectedDate, 1))}
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted hover:bg-surface-hover hover:text-ink whitespace-nowrap"
            >
              Next
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Daily workflow mode"
            className="flex items-center rounded-lg border border-line bg-surface p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'plan'}
              onClick={() => setActiveTab('plan')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'plan'
                  ? 'bg-accent text-accent-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Morning Plan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'checkin'}
              onClick={() => setActiveTab('checkin')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'checkin'
                  ? 'bg-accent text-accent-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Check-In ({dayCheckIns.length})
            </button>
          </div>
        </div>
      </div>

      {activeTab === 'plan' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Focus & Intention */}
          <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-4">
            <h3 className="text-[15px] font-semibold text-ink">Daily focus</h3>
            <p className="mt-1 text-[12.5px] text-subtle">
              Set the one intention that defines a solid day.
            </p>
            <form onSubmit={handlePlanSave} className="mt-4 space-y-4">
              <div>
                <label htmlFor="daily-focus-input" className="block text-xs font-medium text-muted">
                  Intention statement
                </label>
                <textarea
                  id="daily-focus-input"
                  rows={3}
                  value={focusStatement}
                  onChange={(e) => setFocusStatement(e.target.value)}
                  placeholder="What would make today feel genuinely worthwhile?"
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
                />
              </div>
              <div>
                <label htmlFor="daily-notes-input" className="block text-xs font-medium text-muted">
                  Planning notes (optional)
                </label>
                <textarea
                  id="daily-notes-input"
                  rows={4}
                  value={planNotes}
                  onChange={(e) => setPlanNotes(e.target.value)}
                  placeholder="Constraints, energy level, meetings, or prep notes..."
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
                />
              </div>
              <button
                type="submit"
                disabled={savingPlan}
                className="w-full rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
              >
                {savingPlan ? 'Saving...' : 'Save daily focus'}
              </button>
            </form>
          </section>

          {/* Task List */}
          <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[15px] font-semibold text-ink">Planned tasks</h3>
              <button
                type="button"
                onClick={() => onOpenNewTask(selectedDate)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-hover whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Detailed task
              </button>
            </div>

            <form onSubmit={handleQuickSubmit} className="mt-4 flex gap-2">
              <label htmlFor="quick-task-inline" className="sr-only">
                Quick add task for {selectedDate}
              </label>
              <input
                id="quick-task-inline"
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Add a task and press Enter..."
                className="flex-1 rounded-lg border border-line-strong bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-subtle"
              />
              <button
                type="submit"
                className="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap"
              >
                Add
              </button>
            </form>

            {dayTasks.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  title="Nothing planned for this day"
                  description="Add a quick task above or open Detailed task to attach a goal, deadline, priority, or recurrence schedule."
                />
              </div>
            ) : (
              <ul className="mt-5 divide-y divide-line">
                {dayTasks.map((task, idx) => {
                  const isDone = task.status === 'completed';
                  const isCancelled = task.status === 'cancelled';
                  const linked = goalName(task.goalId);
                  return (
                    <li
                      key={task.id}
                      className="flex items-start justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleComplete(task)}
                          aria-label={
                            isDone
                              ? `Mark "${task.title}" as pending`
                              : `Mark "${task.title}" as completed`
                          }
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                            isDone
                              ? 'border-ok bg-ok text-white'
                              : 'border-line-strong text-transparent hover:border-accent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-[14px] font-medium ${
                              isDone
                                ? 'text-subtle line-through'
                                : isCancelled
                                  ? 'text-subtle line-through opacity-60'
                                  : 'text-ink'
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-subtle">
                            <span
                              className={
                                task.priority === 'urgent'
                                  ? 'text-danger'
                                  : task.priority === 'high'
                                    ? 'text-accent'
                                    : ''
                              }
                            >
                              {task.priority}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{task.category}</span>
                            {task.status === 'deferred' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-accent">deferred</span>
                              </>
                            )}
                            {isCancelled && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>cancelled (excluded)</span>
                              </>
                            )}
                            {task.dueDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">due {task.dueDate}</span>
                              </>
                            )}
                            {task.recurrence !== 'none' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Repeat className="h-3 w-3" />
                                  {task.recurrence}
                                </span>
                              </>
                            )}
                            {linked && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{linked}</span>
                              </>
                            )}
                          </div>
                          {task.unfinishedReason && !isDone && (
                            <p className="mt-1 text-[12px] text-muted">
                              Note: {task.unfinishedReason}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveOrder(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move "${task.title}" up`}
                          className="rounded-md p-1.5 text-subtle hover:bg-surface-hover hover:text-ink disabled:opacity-25"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveOrder(idx, 1)}
                          disabled={idx === dayTasks.length - 1}
                          aria-label={`Move "${task.title}" down`}
                          className="rounded-md p-1.5 text-subtle hover:bg-surface-hover hover:text-ink disabled:opacity-25"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => onMoveTaskTomorrow(task)}
                            title="Move to next day (keeps history)"
                            aria-label={`Move "${task.title}" to next day`}
                            className="rounded-md p-1.5 text-subtle hover:bg-surface-hover hover:text-ink"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          aria-label={`Edit "${task.title}"`}
                          className="rounded-md p-1.5 text-subtle hover:bg-surface-hover hover:text-ink"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task)}
                          aria-label={`Delete "${task.title}"`}
                          className="rounded-md p-1.5 text-subtle hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* New Check-In Form */}
          <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-7">
            <h3 className="text-[15px] font-semibold text-ink">Record a progress check-in</h3>
            <p className="mt-1 text-[12.5px] text-subtle">
              Multiple check-ins per day are preserved chronologically—earlier entries are never
              overwritten. Mentioning a task in text does not automatically mark it complete.
            </p>

            <form onSubmit={handleCheckInSubmit} className="mt-5 space-y-4">
              {eligibleTasks.length > 0 && (
                <div className="rounded-xl border border-line bg-surface-2 p-4">
                  <p className="text-xs font-semibold text-ink">Update task statuses directly</p>
                  <ul className="mt-3 space-y-2.5">
                    {eligibleTasks.map((task) => {
                      const isDone = task.status === 'completed';
                      return (
                        <li key={task.id} className="space-y-1.5">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => onToggleComplete(task)}
                              aria-label={
                                isDone
                                  ? `Mark "${task.title}" incomplete`
                                  : `Mark "${task.title}" complete`
                              }
                              className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border ${
                                isDone
                                  ? 'border-ok bg-ok text-white'
                                  : 'border-line-strong text-transparent hover:border-accent'
                              }`}
                            >
                              <Check className="h-3 w-3" strokeWidth={2.5} />
                            </button>
                            <span
                              className={`text-[13.5px] ${
                                isDone ? 'text-subtle line-through' : 'text-ink'
                              }`}
                            >
                              {task.title}
                            </span>
                          </div>
                          {!isDone && (
                            <input
                              type="text"
                              value={explanations[task.id] ?? ''}
                              onChange={(e) =>
                                setExplanations((prev) => ({
                                  ...prev,
                                  [task.id]: e.target.value,
                                }))
                              }
                              aria-label={`Why is "${task.title}" still unfinished?`}
                              placeholder="Optional: why is this still unfinished?"
                              className="ml-7 w-[calc(100%-1.75rem)] rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink placeholder:text-subtle"
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div>
                <label htmlFor="ci-newly-done" className="block text-xs font-medium text-muted">
                  Newly completed work
                </label>
                <textarea
                  id="ci-newly-done"
                  rows={2}
                  value={newlyCompletedText}
                  onChange={(e) => setNewlyCompletedText(e.target.value)}
                  placeholder="What have you finished since your last plan or check-in?"
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ci-obstacles" className="block text-xs font-medium text-muted">
                    Obstacles or friction
                  </label>
                  <textarea
                    id="ci-obstacles"
                    rows={2}
                    value={obstacles}
                    onChange={(e) => setObstacles(e.target.value)}
                    placeholder="Interruptions, blockers, unclear specs..."
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
                  />
                </div>
                <div>
                  <label htmlFor="ci-unexpected" className="block text-xs font-medium text-muted">
                    Unexpected activities
                  </label>
                  <textarea
                    id="ci-unexpected"
                    rows={2}
                    value={unexpectedActivities}
                    onChange={(e) => setUnexpectedActivities(e.target.value)}
                    placeholder="Unplanned requests or urgent work..."
                    className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ci-notes" className="block text-xs font-medium text-muted">
                  Additional notes
                </label>
                <textarea
                  id="ci-notes"
                  rows={2}
                  value={checkInNotes}
                  onChange={(e) => setCheckInNotes(e.target.value)}
                  placeholder="Adjustments for the rest of the day..."
                  className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
                />
              </div>

              <button
                type="submit"
                disabled={savingCheckIn}
                className="rounded-lg bg-accent px-5 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
              >
                {savingCheckIn ? 'Saving...' : 'Save check-in'}
              </button>
            </form>
          </section>

          {/* Preserved Check-In History */}
          <section className="rounded-2xl border border-line bg-surface p-6 xl:col-span-5">
            <h3 className="text-[15px] font-semibold text-ink">
              Saved check-ins ({dayCheckIns.length})
            </h3>
            <p className="mt-1 text-[12.5px] text-subtle">
              Earlier entries stay intact below.
            </p>

            {dayCheckIns.length === 0 ? (
              <p className="mt-6 text-[13px] text-subtle">
                No check-ins saved for {selectedDate} yet.
              </p>
            ) : (
              <ol className="mt-5 space-y-4">
                {dayCheckIns.map((ci, index) => (
                  <li
                    key={ci.id}
                    className="rounded-xl border border-line bg-surface-2 p-4 text-[13px]"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">Check-in #{index + 1}</span>
                      <span className="font-mono tabular-nums text-subtle">
                        {new Date(ci.recordedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-subtle tabular-nums">
                      Snapshot: {ci.completedTaskIds.length} completed ·{' '}
                      {ci.unfinishedTaskIds.length} unfinished
                    </p>
                    {ci.newlyCompletedText && (
                      <p className="mt-2.5 text-muted">
                        <span className="font-medium text-ink">Completed:</span>{' '}
                        {ci.newlyCompletedText}
                      </p>
                    )}
                    {ci.obstacles && (
                      <p className="mt-1.5 text-muted">
                        <span className="font-medium text-ink">Obstacles:</span> {ci.obstacles}
                      </p>
                    )}
                    {ci.unexpectedActivities && (
                      <p className="mt-1.5 text-muted">
                        <span className="font-medium text-ink">Unexpected:</span>{' '}
                        {ci.unexpectedActivities}
                      </p>
                    )}
                    {ci.notes && (
                      <p className="mt-1.5 text-muted">
                        <span className="font-medium text-ink">Notes:</span> {ci.notes}
                      </p>
                    )}
                    {Object.entries(ci.unfinishedExplanations).filter(([, v]) => v.trim()).length >
                      0 && (
                      <div className="mt-2 border-t border-line pt-2 text-[12px] text-muted">
                        {Object.entries(ci.unfinishedExplanations)
                          .filter(([, v]) => v.trim())
                          .map(([tid, reason]) => {
                            const task = tasks.find((t) => t.id === tid);
                            return (
                              <p key={tid}>
                                <span className="text-ink">{task?.title ?? 'Task'}:</span> {reason}
                              </p>
                            );
                          })}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
