import { X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'neutral' | 'ok' | 'error';
}

interface ToastStackProps {
  items: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ items, onDismiss }: ToastStackProps) {
  if (items.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[80] flex max-w-sm flex-col gap-2"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className={`animate-enter flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-[13px] shadow-lg ${
            item.tone === 'error'
              ? 'border-danger/40 bg-surface text-danger'
              : item.tone === 'ok'
                ? 'border-ok/40 bg-surface text-ink'
                : 'border-line-strong bg-surface text-ink'
          }`}
        >
          <span>{item.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            aria-label="Dismiss message"
            className="shrink-0 text-subtle hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
