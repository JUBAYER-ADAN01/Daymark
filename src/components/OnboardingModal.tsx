import { useState } from 'react';
import type { ThemeMode } from '../../shared/types';

interface OnboardingModalProps {
  open: boolean;
  initialTheme: ThemeMode;
  initialPlanningTime: string;
  initialCheckinTime: string;
  onComplete: (config: {
    displayName: string;
    theme: ThemeMode;
    planningTime: string;
    checkinTime: string;
    planningEnabled: boolean;
    checkinEnabled: boolean;
  }) => Promise<void>;
}

export function OnboardingModal({
  open,
  initialTheme,
  initialPlanningTime,
  initialCheckinTime,
  onComplete,
}: OnboardingModalProps) {
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [theme, setTheme] = useState<ThemeMode>(initialTheme);
  const [planningTime, setPlanningTime] = useState(initialPlanningTime);
  const [checkinTime, setCheckinTime] = useState(initialCheckinTime);
  const [planningEnabled, setPlanningEnabled] = useState(true);
  const [checkinEnabled, setCheckinEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const finish = async () => {
    setSaving(true);
    try {
      await onComplete({
        displayName: displayName.trim(),
        theme,
        planningTime,
        checkinTime,
        planningEnabled,
        checkinEnabled,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        className="animate-enter w-full max-w-xl rounded-2xl border border-line-strong bg-surface p-7 shadow-2xl"
      >
        <div className="flex items-center justify-between text-xs text-subtle">
          <span className="font-serif text-base font-semibold text-ink">DAYMARK</span>
          <span className="font-mono tabular-nums">Step {step + 1} of 3</span>
        </div>

        {step === 0 && (
          <div className="mt-6">
            <h2
              id="onboarding-title"
              className="font-serif text-2xl font-normal tracking-tight text-ink"
            >
              A quiet, local space for daily focus.
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-muted">
              No account, no subscription, and no cloud sync. Every goal, task, and check-in stays
              in a local SQLite database on your computer.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 border-y border-line py-5 sm:grid-cols-2">
              <div>
                <p className="font-mono text-xs tabular-nums text-accent">06:00 AM</p>
                <p className="mt-1 text-sm font-semibold text-ink">Morning Planning</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  Set your daily focus statement, choose essential tasks, and link work to larger goals.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs tabular-nums text-accent">11:00 AM</p>
                <p className="mt-1 text-sm font-semibold text-ink">Midday Check-In</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  Record what moved forward, note unexpected work or obstacles, and preserve every check-in.
                </p>
              </div>
            </div>

            <div className="mt-5">
              <label htmlFor="onboard-name" className="block text-xs font-medium text-muted">
                What should DAYMARK call you? (optional)
              </label>
              <input
                id="onboard-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Alex"
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-subtle"
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="mt-6">
            <h2
              id="onboarding-title"
              className="font-serif text-2xl font-normal tracking-tight text-ink"
            >
              Configure your daily reminders.
            </h2>
            <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
              Reminders use your operating system&apos;s local timezone and automatically adapt to
              daylight saving changes. You can adjust or disable them anytime in Settings.
            </p>

            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-surface-2 p-4">
                <div>
                  <p className="text-sm font-medium text-ink">Daily planning reminder</p>
                  <p className="text-[12.5px] text-subtle">
                    &ldquo;Good morning. It&apos;s time to set your goals for today.&rdquo;
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    aria-label="Planning reminder time"
                    type="time"
                    value={planningTime}
                    onChange={(e) => setPlanningTime(e.target.value)}
                    className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                  />
                  <label className="flex items-center gap-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={planningEnabled}
                      onChange={(e) => setPlanningEnabled(e.target.checked)}
                      className="accent-[var(--color-accent)]"
                    />
                    On
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-surface-2 p-4">
                <div>
                  <p className="text-sm font-medium text-ink">Progress check-in reminder</p>
                  <p className="text-[12.5px] text-subtle">
                    &ldquo;Time for your progress check-in. What have you accomplished so far?&rdquo;
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    aria-label="Check-in reminder time"
                    type="time"
                    value={checkinTime}
                    onChange={(e) => setCheckinTime(e.target.value)}
                    className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
                  />
                  <label className="flex items-center gap-2 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={checkinEnabled}
                      onChange={(e) => setCheckinEnabled(e.target.checked)}
                      className="accent-[var(--color-accent)]"
                    />
                    On
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-6">
            <h2
              id="onboarding-title"
              className="font-serif text-2xl font-normal tracking-tight text-ink"
            >
              Appearance and optional AI.
            </h2>
            <p className="mt-2.5 text-[14px] leading-relaxed text-muted">
              Choose your preferred workspace theme. Progress Intelligence works completely offline
              with local analytics; you can optionally add a Gemini API key later in Settings.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  theme === 'dark'
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface-2 hover:border-line-strong'
                }`}
              >
                <div className="h-10 w-full rounded-md border border-white/10 bg-[#0C0D10]" />
                <p className="mt-3 text-sm font-semibold text-ink">Dark (default)</p>
                <p className="mt-0.5 text-xs text-subtle">Low-glare charcoal and brass</p>
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  theme === 'light'
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface-2 hover:border-line-strong'
                }`}
              >
                <div className="h-10 w-full rounded-md border border-black/10 bg-[#F6F5F1]" />
                <p className="mt-3 text-sm font-semibold text-ink">Light</p>
                <p className="mt-0.5 text-xs text-subtle">Warm archival paper</p>
              </button>
            </div>

            <div className="mt-5 rounded-lg border border-line bg-surface-2 p-4 text-[12.5px] leading-relaxed text-muted">
              Your workspace starts completely empty—no sample or fake productivity entries are
              saved into your database.
            </div>
          </div>
        )}

        <div className="mt-7 flex items-center justify-between border-t border-line pt-4">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="rounded-lg px-3 py-2 text-[13px] font-medium text-muted hover:text-ink"
            >
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              className="rounded-lg px-3 py-2 text-[13px] font-medium text-subtle hover:text-ink"
            >
              Skip setup
            </button>
          )}

          {step < 2 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="rounded-lg bg-accent px-5 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              disabled={saving}
              className="rounded-lg bg-accent px-5 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover disabled:opacity-50"
            >
              {saving ? 'Opening...' : 'Open workspace'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
