import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Bell, Download, HardDrive, KeyRound, Trash2, Upload } from 'lucide-react';
import type {
  AIKeyStatus,
  AppSettings,
  BackupInfo,
  PlatformInfo,
  ThemeMode,
} from '../../shared/types';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SettingsViewProps {
  settings: AppSettings;
  aiKeyStatus: AIKeyStatus;
  platformInfo: PlatformInfo;
  backups: BackupInfo[];
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onTestNotification: () => Promise<{ ok: boolean; message: string }>;
  onSaveApiKey: (key: string) => Promise<void>;
  onClearApiKey: () => Promise<void>;
  onCreateBackup: () => Promise<void>;
  onRestoreBackupFile: (filename: string) => Promise<void>;
  onRestoreBackupUpload: (payload: unknown) => Promise<void>;
  onExportJson: () => Promise<void>;
  onExportCsv: () => Promise<void>;
  onClearAllData: () => Promise<void>;
}

export function SettingsView({
  settings,
  aiKeyStatus,
  platformInfo,
  backups,
  onUpdateSettings,
  onTestNotification,
  onSaveApiKey,
  onClearApiKey,
  onCreateBackup,
  onRestoreBackupFile,
  onRestoreBackupUpload,
  onExportJson,
  onExportCsv,
  onClearAllData,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(settings.displayName);
  const [planningTime, setPlanningTime] = useState(settings.reminders.planningTime);
  const [checkinTime, setCheckinTime] = useState(settings.reminders.checkinTime);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [notifResult, setNotifResult] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [restorePendingFile, setRestorePendingFile] = useState<string | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({ displayName: displayName.trim() });
  };

  const handleSaveReminders = async (e: FormEvent) => {
    e.preventDefault();
    await onUpdateSettings({
      reminders: {
        ...settings.reminders,
        planningTime,
        checkinTime,
      },
    });
  };

  const handleKeySubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = apiKeyInput.trim();
    if (trimmed.length < 10) {
      setKeyError('Enter a valid Gemini API key.');
      return;
    }
    setKeyError(null);
    await onSaveApiKey(trimmed);
    setApiKeyInput('');
  };

  const handleTest = async () => {
    const res = await onTestNotification();
    setNotifResult(res.message);
  };

  const handleUploadRestore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await onRestoreBackupUpload(parsed);
    } catch {
      setNotifResult('Invalid backup JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  const setTheme = (theme: ThemeMode) => onUpdateSettings({ theme });

  return (
    <div className="animate-enter max-w-4xl space-y-6">
      {/* Appearance & Profile */}
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-[15px] font-semibold text-ink">Appearance &amp; workspace</h2>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {(['dark', 'light'] as ThemeMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTheme(mode)}
              className={`rounded-lg border px-4 py-2 text-[13px] font-medium capitalize transition-colors ${
                settings.theme === mode
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line-strong bg-canvas text-muted hover:text-ink'
              }`}
            >
              {mode} theme
            </button>
          ))}
        </div>

        <form onSubmit={handleSaveProfile} className="mt-5 flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1">
            <label htmlFor="settings-display-name" className="block text-xs font-medium text-muted">
              Display name (stored locally)
            </label>
            <input
              id="settings-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Optional greeting name"
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-line-strong px-4 py-2 text-[13px] font-medium text-ink hover:bg-surface-hover whitespace-nowrap"
          >
            Save name
          </button>
        </form>
      </section>

      {/* Reminders */}
      <section className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">Daily reminders</h2>
            <p className="mt-0.5 text-[12.5px] text-subtle">
              Timezone: {platformInfo.timezone} · Handles daylight saving transitions automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={handleTest}
            className="inline-flex items-center gap-2 rounded-lg border border-line-strong px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-hover whitespace-nowrap"
          >
            <Bell className="h-3.5 w-3.5" />
            Send test notification
          </button>
        </div>

        <form onSubmit={handleSaveReminders} className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface-2 p-4">
            <div>
              <p className="text-sm font-medium text-ink">Daily planning</p>
              <p className="text-[12.5px] text-subtle">
                &ldquo;Good morning. It&apos;s time to set your goals for today.&rdquo;
              </p>
            </div>
            <div className="flex items-center gap-3">
              <input
                aria-label="Daily planning time"
                type="time"
                value={planningTime}
                onChange={(e) => setPlanningTime(e.target.value)}
                className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
              />
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={settings.reminders.planningEnabled}
                  onChange={(e) =>
                    onUpdateSettings({
                      reminders: { ...settings.reminders, planningEnabled: e.target.checked },
                    })
                  }
                  className="accent-[var(--color-accent)]"
                />
                Enabled
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface-2 p-4">
            <div>
              <p className="text-sm font-medium text-ink">Progress check-in</p>
              <p className="text-[12.5px] text-subtle">
                &ldquo;Time for your progress check-in. What have you accomplished so far?&rdquo;
              </p>
            </div>
            <div className="flex items-center gap-3">
              <input
                aria-label="Daily check-in time"
                type="time"
                value={checkinTime}
                onChange={(e) => setCheckinTime(e.target.value)}
                className="rounded-md border border-line-strong bg-canvas px-2.5 py-1.5 font-mono text-xs text-ink"
              />
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={settings.reminders.checkinEnabled}
                  onChange={(e) =>
                    onUpdateSettings({
                      reminders: { ...settings.reminders, checkinEnabled: e.target.checked },
                    })
                  }
                  className="accent-[var(--color-accent)]"
                />
                Enabled
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <label className="flex items-center gap-2.5 text-[13px] text-muted">
              <input
                type="checkbox"
                disabled={!platformInfo.launchAtStartupSupported}
                checked={settings.reminders.launchAtStartup}
                onChange={(e) =>
                  onUpdateSettings({
                    reminders: { ...settings.reminders, launchAtStartup: e.target.checked },
                  })
                }
                className="accent-[var(--color-accent)]"
              />
              <span>
                Launch at startup{' '}
                {!platformInfo.launchAtStartupSupported && (
                  <span className="text-xs text-subtle">(available in packaged desktop app)</span>
                )}
              </span>
            </label>

            <button
              type="submit"
              className="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap"
            >
              Save reminder times
            </button>
          </div>
        </form>

        {notifResult && (
          <p className="mt-3 text-[12.5px] text-accent">{notifResult}</p>
        )}

        <div className="mt-4 rounded-xl border border-line bg-canvas p-4 text-[12.5px] leading-relaxed text-muted">
          <p className="font-medium text-ink">How notifications behave when closed</p>
          <p className="mt-1">{platformInfo.backgroundNotificationsExplanation}</p>
        </div>
      </section>

      {/* Progress Intelligence API Key */}
      <section className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div className="flex-1">
            <h2 className="text-[15px] font-semibold text-ink">
              Progress Intelligence (Optional Gemini API)
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              Your key is processed strictly in the local main process (never bundled into the
              frontend, never logged, and never included in exports or backups). A locally stored
              API key is still sensitive—protect your computer user account and remove it if sharing
              this device.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-4 py-3 text-[13px]">
          <span>
            Status:{' '}
            <strong className={aiKeyStatus.configured ? 'text-ok' : 'text-ink'}>
              {aiKeyStatus.configured
                ? `Configured (${aiKeyStatus.source === 'env' ? 'Environment variable' : `Local key ${aiKeyStatus.maskedSuffix ?? ''}`})`
                : 'Not configured'}
            </strong>
          </span>
          <span className="text-xs text-subtle">{aiKeyStatus.storageMechanism}</span>
        </div>

        <form onSubmit={handleKeySubmit} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1">
            <label htmlFor="gemini-key-input" className="block text-xs font-medium text-muted">
              Save or replace local Gemini API key
            </label>
            <input
              id="gemini-key-input"
              type="password"
              autoComplete="off"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste key (stored encrypted locally)"
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 font-mono text-sm text-ink placeholder:text-subtle"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap"
          >
            Save key
          </button>
          {aiKeyStatus.configured && aiKeyStatus.source === 'local' && (
            <button
              type="button"
              onClick={onClearApiKey}
              className="rounded-lg border border-line-strong px-4 py-2 text-[13px] font-medium text-muted hover:text-danger whitespace-nowrap"
            >
              Remove key
            </button>
          )}
        </form>
        {keyError && <p className="mt-2 text-xs text-danger">{keyError}</p>}
      </section>

      {/* Local Data, Export & Backups */}
      <section className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex items-start gap-3">
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div className="flex-1">
            <h2 className="text-[15px] font-semibold text-ink">Local SQLite data &amp; backups</h2>
            <p className="mt-1 break-all font-mono text-[12px] text-subtle">
              Database: {platformInfo.databasePath}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-line-strong px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-hover whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-line-strong px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-hover whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onCreateBackup}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover whitespace-nowrap"
          >
            Create backup now
          </button>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line-strong px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-hover whitespace-nowrap">
            <Upload className="h-3.5 w-3.5" />
            <span>Restore from JSON</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleUploadRestore}
              className="sr-only"
            />
          </label>
        </div>

        {backups.length > 0 && (
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-medium text-muted">Recent local backups</p>
            <ul className="mt-2 divide-y divide-line">
              {backups.slice(0, 6).map((b) => (
                <li
                  key={b.filename}
                  className="flex items-center justify-between gap-3 py-2 text-[12.5px]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-ink">{b.filename}</p>
                    <p className="text-[11.5px] text-subtle tabular-nums">
                      {new Date(b.createdAt).toLocaleString()} · {(b.sizeBytes / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRestorePendingFile(b.filename)}
                    className="shrink-0 rounded-md border border-line-strong px-2.5 py-1 text-xs font-medium text-muted hover:text-ink"
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 border-t border-line pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-danger">Clear all local data</p>
              <p className="text-[12.5px] text-subtle">
                Creates an automatic backup first, then removes all tasks, goals, plans, check-ins, and saved reports.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setClearConfirmOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-danger/40 px-3.5 py-2 text-xs font-medium text-danger hover:bg-danger-soft whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear all data
            </button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(restorePendingFile)}
        title="Restore this backup?"
        description={`Restoring "${restorePendingFile ?? ''}" will replace current tasks, goals, plans, and check-ins. A safety backup of your current state is created automatically first.`}
        confirmLabel="Restore backup"
        onConfirm={async () => {
          if (restorePendingFile) await onRestoreBackupFile(restorePendingFile);
          setRestorePendingFile(null);
        }}
        onCancel={() => setRestorePendingFile(null)}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title="Clear all workspace data?"
        description="This permanently removes your tasks, goals, daily plans, check-ins, and reports from the active database. A safety backup is saved in your backups folder first."
        confirmLabel="Clear all data"
        danger
        requireTypedPhrase="DELETE"
        onConfirm={async () => {
          await onClearAllData();
          setClearConfirmOpen(false);
        }}
        onCancel={() => setClearConfirmOpen(false)}
      />
    </div>
  );
}
