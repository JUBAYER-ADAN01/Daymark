import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  Goal,
  Priority,
  RecurrenceFrequency,
  Task,
  TaskStatus,
} from '../../shared/types';
import type { CreateTaskInput, UpdateTaskInput } from '../api/client';

interface TaskModalProps {
  open: boolean;
  defaultDate: string;
  categories: string[];
  goals: Goal[];
  editingTask: Task | null;
  onSave: (payload: { id?: string; create?: CreateTaskInput; update?: UpdateTaskInput }) => Promise<void>;
  onClose: () => void;
}

export function TaskModal({
  open,
  defaultDate,
  categories,
  goals,
  editingTask,
  onSave,
  onClose,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [scheduledDate, setScheduledDate] = useState(defaultDate);
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [category, setCategory] = useState(categories[0] ?? 'General');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [goalId, setGoalId] = useState('');
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency>('none');
  const [unfinishedReason, setUnfinishedReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setScheduledDate(editingTask.scheduledDate);
      setDueDate(editingTask.dueDate ?? '');
      setPriority(editingTask.priority);
      setCategory(editingTask.category);
      setStatus(editingTask.status);
      setGoalId(editingTask.goalId ?? '');
      setRecurrence(editingTask.recurrence);
      setUnfinishedReason(editingTask.unfinishedReason ?? '');
    } else {
      setTitle('');
      setDescription('');
      setScheduledDate(defaultDate);
      setDueDate('');
      setPriority('medium');
      setCategory(categories[0] ?? 'General');
      setStatus('pending');
      setGoalId('');
      setRecurrence('none');
      setUnfinishedReason('');
    }
  }, [open, editingTask, defaultDate, categories]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a task title.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingTask) {
        await onSave({
          id: editingTask.id,
          update: {
            title: trimmed,
            description: description.trim(),
            scheduledDate,
            dueDate: dueDate || null,
            priority,
            category: category.trim() || 'General',
            status,
            goalId: goalId || null,
            recurrence,
            unfinishedReason: unfinishedReason.trim() || null,
          },
        });
      } else {
        await onSave({
          create: {
            title: trimmed,
            description: description.trim(),
            scheduledDate,
            dueDate: dueDate || null,
            priority,
            category: category.trim() || 'General',
            status,
            goalId: goalId || null,
            recurrence,
            unfinishedReason: unfinishedReason.trim() || null,
          },
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-modal-title"
        className="animate-enter max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-line-strong bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
          <h2 id="task-modal-title" className="text-base font-semibold text-ink">
            {editingTask ? 'Edit task' : 'Add task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task dialog"
            className="rounded-md p-1 text-subtle hover:bg-surface-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="task-title-input" className="block text-xs font-medium text-muted">
              Title
            </label>
            <input
              id="task-title-input"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Draft Q1 project outline"
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
            />
          </div>

          <div>
            <label htmlFor="task-desc-input" className="block text-xs font-medium text-muted">
              Description (optional)
            </label>
            <textarea
              id="task-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Context, deliverables, or acceptance notes..."
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="task-date-input" className="block text-xs font-medium text-muted">
                Scheduled day
              </label>
              <input
                id="task-date-input"
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="task-due-input" className="block text-xs font-medium text-muted">
                Deadline (optional)
              </label>
              <input
                id="task-due-input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="task-priority-select" className="block text-xs font-medium text-muted">
                Priority
              </label>
              <select
                id="task-priority-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label htmlFor="task-category-input" className="block text-xs font-medium text-muted">
                Category
              </label>
              <input
                id="task-category-input"
                list="daymark-categories"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              />
              <datalist id="daymark-categories">
                {categories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="task-recurrence-select" className="block text-xs font-medium text-muted">
                Repeat
              </label>
              <select
                id="task-recurrence-select"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as RecurrenceFrequency)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="task-goal-select" className="block text-xs font-medium text-muted">
                Link to goal (optional)
              </label>
              <select
                id="task-goal-select"
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="">No linked goal</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({g.horizon.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="task-status-select" className="block text-xs font-medium text-muted">
                Status
              </label>
              <select
                id="task-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="pending">Planned</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="deferred">Deferred</option>
                <option value="cancelled">Cancelled (excluded from %)</option>
              </select>
            </div>
          </div>

          {editingTask && status !== 'completed' && (
            <div>
              <label htmlFor="task-unfinished-input" className="block text-xs font-medium text-muted">
                Reason if unfinished (optional)
              </label>
              <input
                id="task-unfinished-input"
                type="text"
                value={unfinishedReason}
                onChange={(e) => setUnfinishedReason(e.target.value)}
                placeholder="e.g., Waiting on feedback, underestimated scope"
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
              />
            </div>
          )}

          {editingTask?.history && editingTask.history.length > 0 && (
            <div className="border-t border-line pt-4">
              <p className="text-xs font-medium text-subtle">Task history</p>
              <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-[12px] text-muted">
                {editingTask.history.slice(0, 6).map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3">
                    <span className="truncate">
                      {h.note || `${h.eventType.replace('_', ' ')}${h.toValue ? ` → ${h.toValue}` : ''}`}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-subtle">
                      {new Date(h.createdAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && <p className="text-[13px] text-danger">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line-strong px-4 py-2 text-[13px] font-medium text-muted hover:bg-surface-hover hover:text-ink whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingTask ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
