import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { addLocalDays } from '../../shared/dates';
import type {
  AIKeyStatus,
  CheckIn,
  DailyPlan,
  ProgressIntelligenceReport,
  Task,
} from '../../shared/types';
import { ConsentModal } from '../components/ConsentModal';
import { EmptyState } from '../components/EmptyState';

interface IntelligenceViewProps {
  today: string;
  tasks: Task[];
  plans: DailyPlan[];
  checkIns: CheckIn[];
  reports: ProgressIntelligenceReport[];
  aiKeyStatus: AIKeyStatus;
  onRunAnalysis: (request: {
    dateStart: string;
    dateEnd: string;
    mode: 'auto' | 'gemini' | 'offline';
    consentConfirmed: boolean;
  }) => Promise<{ report: ProgressIntelligenceReport; notice: string | null }>;
  onGoToSettings: () => void;
}

export function IntelligenceView({
  today,
  tasks,
  plans,
  checkIns,
  reports,
  aiKeyStatus,
  onRunAnalysis,
  onGoToSettings,
}: IntelligenceViewProps) {
  const [dateStart, setDateStart] = useState(addLocalDays(today, -6));
  const [dateEnd, setDateEnd] = useState(today);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(reports[0]?.id ?? null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeReport =
    reports.find((r) => r.id === selectedReportId) ?? reports[0] ?? null;

  const rangeTaskCount = tasks.filter(
    (t) => t.scheduledDate >= dateStart && t.scheduledDate <= dateEnd && t.status !== 'cancelled'
  ).length;
  const rangeCheckInCount = checkIns.filter(
    (c) => c.date >= dateStart && c.date <= dateEnd
  ).length;
  const rangePlanCount = plans.filter(
    (p) => p.date >= dateStart && p.date <= dateEnd && p.focusStatement.trim()
  ).length;

  const executeAnalysis = async (mode: 'gemini' | 'offline', consentConfirmed: boolean) => {
    setConsentOpen(false);
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await onRunAnalysis({
        dateStart,
        dateEnd,
        mode,
        consentConfirmed,
      });
      setSelectedReportId(res.report.id);
      if (res.notice) setNotice(res.notice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete analysis.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="animate-enter space-y-6">
      <div className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div>
            <h2 className="font-serif text-2xl font-normal tracking-tight text-ink">
              Progress Intelligence
            </h2>
            <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-muted">
              Honest, non-judgmental reflections separating factual SQLite metrics from interpretive
              analysis. Runs locally offline anytime, or optionally uses Gemini when you configure
              an API key and approve data transmission.
            </p>
            <p className="mt-2 text-xs text-subtle">
              Gemini status:{' '}
              <span className={aiKeyStatus.configured ? 'text-ok' : 'text-ink'}>
                {aiKeyStatus.configured
                  ? `Configured (${aiKeyStatus.source === 'env' ? 'environment' : 'local encrypted key'})`
                  : 'Not configured (offline local analyst ready)'}
              </span>
              {!aiKeyStatus.configured && (
                <>
                  {' · '}
                  <button
                    type="button"
                    onClick={onGoToSettings}
                    className="text-accent hover:underline"
                  >
                    Configure in Settings
                  </button>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-end gap-3 border-t border-line pt-5">
          <div>
            <label htmlFor="ai-date-start" className="block text-xs font-medium text-muted">
              From
            </label>
            <input
              id="ai-date-start"
              type="date"
              value={dateStart}
              onChange={(e) => setDateStart(e.target.value)}
              className="mt-1 rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="ai-date-end" className="block text-xs font-medium text-muted">
              To
            </label>
            <input
              id="ai-date-end"
              type="date"
              value={dateEnd}
              onChange={(e) => setDateEnd(e.target.value)}
              className="mt-1 rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>

          <button
            type="button"
            disabled={running}
            onClick={() => executeAnalysis('offline', false)}
            className="rounded-lg border border-line-strong bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink hover:bg-surface-hover whitespace-nowrap disabled:opacity-50"
          >
            {running ? 'Analyzing...' : 'Run offline analysis'}
          </button>

          <button
            type="button"
            disabled={running || !aiKeyStatus.configured}
            onClick={() => setConsentOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" />
            <span>Analyze with Gemini</span>
          </button>
        </div>

        {notice && (
          <p className="mt-4 rounded-lg border border-accent/30 bg-accent-soft px-4 py-2.5 text-[13px] text-ink">
            {notice}
          </p>
        )}
        {error && (
          <p className="mt-4 rounded-lg border border-danger/40 bg-danger-soft px-4 py-2.5 text-[13px] text-danger">
            {error}
          </p>
        )}
      </div>

      {!activeReport ? (
        <EmptyState
          title="No analyses generated yet"
          description="Choose a date range above and run offline local analysis (or Gemini if configured) to generate a grounded reflection."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-6 xl:col-span-9">
            {/* Factual Stored Data Section */}
            <section className="rounded-2xl border border-line bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <h3 className="text-[15px] font-semibold text-ink">
                  Actual stored records ({activeReport.dateStart} to {activeReport.dateEnd})
                </h3>
                <span className="text-xs text-subtle">Factual SQLite data</span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 tabular-nums">
                <div>
                  <p className="text-xs text-subtle">Active days</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-ink">
                    {activeReport.actualDataSummary.daysWithRecords}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-subtle">Completed</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-ok">
                    {activeReport.actualDataSummary.completedTasks}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-subtle">Unfinished</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-ink">
                    {activeReport.actualDataSummary.unfinishedTasks}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-subtle">Avg completion</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-ink">
                    {activeReport.actualDataSummary.averageDailyCompletion === null
                      ? '—'
                      : `${activeReport.actualDataSummary.averageDailyCompletion}%`}
                  </p>
                </div>
              </div>
            </section>

            {/* Interpretation Section */}
            <section className="rounded-2xl border border-line bg-surface p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <h3 className="text-[15px] font-semibold text-ink">
                  Reflection &amp; interpretation
                </h3>
                <span className="text-xs text-accent">
                  {activeReport.mode === 'gemini'
                    ? `Gemini (${activeReport.model ?? 'cloud'})`
                    : 'Offline local rules'}
                </span>
              </div>

              <p className="font-serif text-[16px] leading-relaxed text-ink">
                {activeReport.reflection}
              </p>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <h4 className="text-xs font-semibold text-ok">What went well</h4>
                  <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted">
                    {activeReport.wentWell.length === 0 ? (
                      <li>No completed items in this window yet.</li>
                    ) : (
                      activeReport.wentWell.map((item, i) => <li key={i}>• {item}</li>)
                    )}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-ink">Left unfinished</h4>
                  <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted">
                    {activeReport.leftUnfinished.length === 0 ? (
                      <li>No unfinished tasks recorded in this range.</li>
                    ) : (
                      activeReport.leftUnfinished.map((item, i) => <li key={i}>• {item}</li>)
                    )}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-ink">Recurring obstacles</h4>
                  <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted">
                    {activeReport.recurringObstacles.length === 0 ? (
                      <li>No obstacles logged in check-ins.</li>
                    ) : (
                      activeReport.recurringObstacles.map((item, i) => <li key={i}>• {item}</li>)
                    )}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-ink">Patterns across days</h4>
                  <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted">
                    {activeReport.patternsAcrossDays.map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-accent">Realistic suggestions</h4>
                  <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted">
                    {activeReport.improvementSuggestions.map((item, i) => (
                      <li key={i}>• {item}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-accent">Tomorrow&apos;s priorities</h4>
                  <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-muted">
                    {activeReport.tomorrowPriorities.length === 0 ? (
                      <li>No unfinished tasks to carry forward.</li>
                    ) : (
                      activeReport.tomorrowPriorities.map((item, i) => <li key={i}>• {item}</li>)
                    )}
                  </ul>
                </div>
              </div>

              {activeReport.monthlySummary && (
                <div className="border-t border-line pt-4">
                  <h4 className="text-xs font-semibold text-ink">Range summary</h4>
                  <p className="mt-1.5 text-[13.5px] text-muted">{activeReport.monthlySummary}</p>
                </div>
              )}

              <p className="border-t border-line pt-3 text-[12px] text-subtle">
                {activeReport.disclaimer}
              </p>
            </section>
          </div>

          <aside className="rounded-2xl border border-line bg-surface p-5 xl:col-span-3">
            <h3 className="text-sm font-semibold text-ink">Saved analyses</h3>
            <ul className="mt-3 space-y-1.5">
              {reports.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedReportId(r.id)}
                    className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      activeReport.id === r.id
                        ? 'bg-accent-soft text-accent'
                        : 'text-muted hover:bg-surface-hover hover:text-ink'
                    }`}
                  >
                    <p className="font-mono tabular-nums">
                      {r.dateStart} → {r.dateEnd}
                    </p>
                    <p className="mt-0.5 text-[11px] text-subtle">
                      {r.mode === 'gemini' ? 'Gemini' : 'Offline'} ·{' '}
                      {new Date(r.createdAt).toLocaleDateString()}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}

      <ConsentModal
        open={consentOpen}
        dateStart={dateStart}
        dateEnd={dateEnd}
        taskCount={rangeTaskCount}
        checkInCount={rangeCheckInCount}
        planCount={rangePlanCount}
        onConfirm={() => executeAnalysis('gemini', true)}
        onCancel={() => setConsentOpen(false)}
      />
    </div>
  );
}
