import { useMemo, useState } from 'react';
import { ArrowRight, Check, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import type { Goal, GoalHorizon, Task } from '../../shared/types';
import { EmptyState } from '../components/EmptyState';

interface GoalsViewProps {
  goals: Goal[];
  tasks: Task[];
  onNewGoal: () => void;
  onEditGoal: (goal: Goal) => void;
  onToggleGoalComplete: (goal: Goal) => void;
  onDeleteGoal: (goal: Goal) => void;
  onNewTask: () => void;
  onEditTask: (task: Task) => void;
  onToggleTaskComplete: (task: Task) => void;
  onMoveTaskTomorrow: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
}

const HORIZON_LABELS: Record<GoalHorizon, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  long_term: 'Long-term',
};

const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };

export function GoalsView({
  goals,
  tasks,
  onNewGoal,
  onEditGoal,
  onToggleGoalComplete,
  onDeleteGoal,
  onNewTask,
  onEditTask,
  onToggleTaskComplete,
  onMoveTaskTomorrow,
  onDeleteTask,
}: GoalsViewProps) {
  const [tab, setTab] = useState<'goals' | 'tasks'>('goals');
  const [horizonFilter, setHorizonFilter] = useState<'all' | GoalHorizon>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'priority' | 'title'>('date');

  const filteredGoals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return goals
      .filter((g) => (horizonFilter === 'all' ? true : g.horizon === horizonFilter))
      .filter((g) => {
        if (statusFilter === 'active') return g.status === 'active' || g.status === 'paused';
        if (statusFilter === 'completed') return g.status === 'completed';
        return true;
      })
      .filter((g) =>
        q ? g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q) : true
      )
      .sort((a, b) => {
        if (sortBy === 'priority') return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return (a.targetDate ?? '9999-99-99').localeCompare(b.targetDate ?? '9999-99-99');
      });
  }, [goals, horizonFilter, statusFilter, search, sortBy]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (statusFilter === 'active') return t.status !== 'completed' && t.status !== 'cancelled';
        if (statusFilter === 'completed') return t.status === 'completed';
        return true;
      })
      .filter((t) =>
        q
          ? t.title.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q)
          : true
      )
      .sort((a, b) => {
        if (sortBy === 'priority') return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        return b.scheduledDate.localeCompare(a.scheduledDate);
      });
  }, [tasks, statusFilter, search, sortBy]);

  return (
    <div className="animate-enter space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div
          role="tablist"
          aria-label="Goals and tasks view"
          className="inline-flex rounded-lg border border-line bg-surface p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'goals'}
            onClick={() => setTab('goals')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'goals' ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'
            }`}
          >
            Goals ({goals.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tasks'}
            onClick={() => setTab('tasks')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              tab === 'tasks' ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'
            }`}
          >
            All Tasks ({tasks.length})
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onNewGoal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New goal
          </button>
          <button
            type="button"
            onClick={onNewTask}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-hover whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New task
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3.5">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search goals and tasks"
            placeholder={tab === 'goals' ? 'Search goals...' : 'Search tasks...'}
            className="w-full rounded-lg border border-line-strong bg-canvas py-1.5 pl-8 pr-3 text-[13px] text-ink placeholder:text-subtle"
          />
        </div>

        {tab === 'goals' && (
          <select
            aria-label="Filter by horizon"
            value={horizonFilter}
            onChange={(e) => setHorizonFilter(e.target.value as 'all' | GoalHorizon)}
            className="rounded-lg border border-line-strong bg-canvas px-3 py-1.5 text-[13px] text-ink"
          >
            <option value="all">All horizons</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="long_term">Long-term</option>
          </select>
        )}

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'completed')}
          className="rounded-lg border border-line-strong bg-canvas px-3 py-1.5 text-[13px] text-ink"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
        </select>

        <select
          aria-label="Sort items"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'date' | 'priority' | 'title')}
          className="rounded-lg border border-line-strong bg-canvas px-3 py-1.5 text-[13px] text-ink"
        >
          <option value="date">Sort by date</option>
          <option value="priority">Sort by priority</option>
          <option value="title">Sort A–Z</option>
        </select>
      </div>

      {tab === 'goals' ? (
        filteredGoals.length === 0 ? (
          <EmptyState
            title="No goals match this view"
            description="Create daily, weekly, monthly, or long-term goals and link daily tasks to see real completion progress."
            actionLabel="Create first goal"
            onAction={onNewGoal}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredGoals.map((goal) => {
              const linked = tasks.filter((t) => t.goalId === goal.id && t.status !== 'cancelled');
              const linkedDone = linked.filter((t) => t.status === 'completed').length;
              const pct =
                linked.length > 0
                  ? Math.round((linkedDone / linked.length) * 100)
                  : goal.status === 'completed'
                    ? 100
                    : 0;
              return (
                <article
                  key={goal.id}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-subtle">
                          {HORIZON_LABELS[goal.horizon]}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          {goal.category}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className={goal.priority === 'urgent' ? 'text-danger' : goal.priority === 'high' ? 'text-accent' : ''}>
                            {goal.priority}
                          </span>
                        </p>
                        <h3
                          className={`mt-1 text-[15px] font-semibold ${
                            goal.status === 'completed' ? 'text-subtle line-through' : 'text-ink'
                          }`}
                        >
                          {goal.title}
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleGoalComplete(goal)}
                          aria-label={
                            goal.status === 'completed'
                              ? `Reopen goal "${goal.title}"`
                              : `Complete goal "${goal.title}"`
                          }
                          className={`rounded-md p-1.5 transition-colors ${
                            goal.status === 'completed'
                              ? 'bg-ok-soft text-ok'
                              : 'text-subtle hover:bg-surface-hover hover:text-ink'
                          }`}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditGoal(goal)}
                          aria-label={`Edit goal "${goal.title}"`}
                          className="rounded-md p-1.5 text-subtle hover:bg-surface-hover hover:text-ink"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(goal)}
                          aria-label={`Delete goal "${goal.title}"`}
                          className="rounded-md p-1.5 text-subtle hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {goal.description && (
                      <p className="mt-2 text-[13px] leading-relaxed text-muted">
                        {goal.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 border-t border-line pt-3">
                    <div className="flex items-center justify-between text-xs text-subtle tabular-nums">
                      <span>
                        {linked.length > 0
                          ? `${linkedDone} of ${linked.length} linked tasks done`
                          : 'No linked tasks yet'}
                      </span>
                      <span className="font-mono text-ink">
                        {goal.targetDate ? `Target ${goal.targetDate}` : `${pct}%`}
                      </span>
                    </div>
                    {linked.length > 0 && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                        <div
                          className="h-full rounded-full bg-accent transition-[width] duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          title="No tasks match your filters"
          description="Try clearing the search query or create a new task."
          actionLabel="Create task"
          onAction={onNewTask}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-line text-xs text-subtle">
                <th className="px-4 py-3 font-medium">Task</th>
                <th className="px-4 py-3 font-medium">Scheduled</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Priority</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredTasks.map((task) => {
                const isDone = task.status === 'completed';
                return (
                  <tr key={task.id} className="hover:bg-surface-hover/50">
                    <td className="max-w-xs px-4 py-3">
                      <span className={isDone ? 'text-subtle line-through' : 'font-medium text-ink'}>
                        {task.title}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-muted whitespace-nowrap">
                      {task.scheduledDate}
                    </td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">{task.category}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={
                          task.priority === 'urgent'
                            ? 'text-danger'
                            : task.priority === 'high'
                              ? 'text-accent'
                              : 'text-muted'
                        }
                      >
                        {task.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">
                      {task.status.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleTaskComplete(task)}
                          aria-label={
                            isDone ? `Reopen "${task.title}"` : `Complete "${task.title}"`
                          }
                          className="rounded p-1.5 text-subtle hover:bg-surface-hover hover:text-ok"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => onMoveTaskTomorrow(task)}
                            title="Move to next day"
                            aria-label={`Move "${task.title}" to next day`}
                            className="rounded p-1.5 text-subtle hover:bg-surface-hover hover:text-ink"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          aria-label={`Edit "${task.title}"`}
                          className="rounded p-1.5 text-subtle hover:bg-surface-hover hover:text-ink"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task)}
                          aria-label={`Delete "${task.title}"`}
                          className="rounded p-1.5 text-subtle hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
