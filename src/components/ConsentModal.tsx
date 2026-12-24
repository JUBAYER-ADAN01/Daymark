import { X } from 'lucide-react';

interface ConsentModalProps {
  open: boolean;
  dateStart: string;
  dateEnd: string;
  taskCount: number;
  checkInCount: number;
  planCount: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConsentModal({
  open,
  dateStart,
  dateEnd,
  taskCount,
  checkInCount,
  planCount,
  onConfirm,
  onCancel,
}: ConsentModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-modal-title"
        className="animate-enter w-full max-w-lg rounded-xl border border-line-strong bg-surface p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="consent-modal-title" className="text-base font-semibold text-ink">
            Confirm data sent to Gemini
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close consent dialog"
            className="rounded-md p-1 text-subtle hover:bg-surface-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-[13.5px] leading-relaxed text-muted">
          Because DAYMARK keeps your data local, nothing is transmitted until you approve it.
          Running Gemini analysis will send the following summary for{' '}
          <span className="font-mono text-ink">
            {dateStart} to {dateEnd}
          </span>{' '}
          to Google&apos;s Gemini API:
        </p>

        <ul className="mt-4 space-y-1.5 rounded-lg border border-line bg-surface-2 p-4 text-[13px] text-ink">
          <li>
            <span className="font-mono tabular-nums">{taskCount}</span> task titles, dates,
            priorities, categories, statuses, and unfinished reasons
          </li>
          <li>
            <span className="font-mono tabular-nums">{planCount}</span> daily focus statements
          </li>
          <li>
            <span className="font-mono tabular-nums">{checkInCount}</span> check-in notes,
            obstacles, and unexpected activities
          </li>
        </ul>

        <p className="mt-3 text-[12.5px] leading-relaxed text-subtle">
          Your API key, settings, backups, and records outside this date range are never included.
          You can use offline local analysis at any time instead.
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-line-strong px-4 py-2 text-[13px] font-medium text-muted hover:bg-surface-hover hover:text-ink whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap"
          >
            Send summary &amp; analyze
          </button>
        </div>
      </div>
    </div>
  );
}
