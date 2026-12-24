import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Goal, GoalHorizon, GoalStatus, Priority } from '../../shared/types';
import type { CreateGoalInput, UpdateGoalInput } from '../api/client';

interface GoalModalProps {
  open: boolean;
  categories: string[];
  editingGoal: Goal | null;
  onSave: (payload: { id?: string; create?: CreateGoalInput; update?: UpdateGoalInput }) => Promise<void>;
  onClose: () => void;
}

export function GoalModal({ open, categories, editingGoal, onSave, onClose }: GoalModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<GoalHorizon>('weekly');
  const [category, setCategory] = useState(categories[0] ?? 'General');
  const [priority, setPriority] = useState<Priority>('medium');
  const [status, setStatus] = useState<GoalStatus>('active');
  const [targetDate, setTargetDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingGoal) {
      setTitle(editingGoal.title);
      setDescription(editingGoal.description);
      setHorizon(editingGoal.horizon);
      setCategory(editingGoal.category);
      setPriority(editingGoal.priority);
      setStatus(editingGoal.status);
      setTargetDate(editingGoal.targetDate ?? '');
    } else {
      setTitle('');
      setDescription('');
      setHorizon('weekly');
      setCategory(categories[0] ?? 'General');
      setPriority('medium');
      setStatus('active');
      setTargetDate('');
    }
  }, [open, editingGoal, categories]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a goal title.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const data = {
        title: trimmed,
        description: description.trim(),
        horizon,
        category: category.trim() || 'General',
        priority,
        status,
        targetDate: targetDate || null,
      };
      if (editingGoal) {
        await onSave({ id: editingGoal.id, update: data });
      } else {
        await onSave({ create: data });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save goal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="goal-modal-title"
        className="animate-enter w-full max-w-lg rounded-xl border border-line-strong bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
          <h2 id="goal-modal-title" className="text-base font-semibold text-ink">
            {editingGoal ? 'Edit goal' : 'New goal'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close goal dialog"
            className="rounded-md p-1 text-subtle hover:bg-surface-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="goal-title-input" className="block text-xs font-medium text-muted">
              Title
            </label>
            <input
              id="goal-title-input"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Complete certification study plan"
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
            />
          </div>

          <div>
            <label htmlFor="goal-desc-input" className="block text-xs font-medium text-muted">
              Description (optional)
            </label>
            <textarea
              id="goal-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does completion look like?"
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="goal-horizon-select" className="block text-xs font-medium text-muted">
                Horizon
              </label>
              <select
                id="goal-horizon-select"
                value={horizon}
                onChange={(e) => setHorizon(e.target.value as GoalHorizon)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="long_term">Long-term</option>
              </select>
            </div>
            <div>
              <label htmlFor="goal-target-input" className="block text-xs font-medium text-muted">
                Target date (optional)
              </label>
              <input
                id="goal-target-input"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="goal-category-input" className="block text-xs font-medium text-muted">
                Category
              </label>
              <input
                id="goal-category-input"
                list="daymark-goal-cats"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              />
              <datalist id="daymark-goal-cats">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="goal-priority-select" className="block text-xs font-medium text-muted">
                Priority
              </label>
              <select
                id="goal-priority-select"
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
              <label htmlFor="goal-status-select" className="block text-xs font-medium text-muted">
                Status
              </label>
              <select
                id="goal-status-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as GoalStatus)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="paused">Paused</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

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
              {saving ? 'Saving...' : editingGoal ? 'Save goal' : 'Create goal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
