import type {
  AIKeyStatus,
  AppSettings,
  BackupInfo,
  CheckIn,
  DailyPlan,
  Goal,
  GoalHorizon,
  GoalStatus,
  Priority,
  ProgressIntelligenceReport,
  RecurrenceFrequency,
  ReminderState,
  ReminderType,
  Task,
  TaskStatus,
  WorkspaceSnapshot,
} from '../../shared/types';

interface DesktopBridge {
  getWorkspace: () => Promise<WorkspaceSnapshot>;
  createTask: (input: CreateTaskInput) => Promise<Task>;
  updateTask: (id: string, patch: UpdateTaskInput) => Promise<{ task: Task; spawnedNextTask: Task | null }>;
  reorderTasks: (date: string, orderedIds: string[]) => Promise<{ ok: boolean }>;
  deleteTask: (id: string) => Promise<{ ok: boolean }>;
  createGoal: (input: CreateGoalInput) => Promise<Goal>;
  updateGoal: (id: string, patch: UpdateGoalInput) => Promise<Goal>;
  deleteGoal: (id: string) => Promise<{ ok: boolean }>;
  upsertPlan: (input: { date: string; focusStatement: string; notes: string }) => Promise<DailyPlan>;
  createCheckIn: (input: CreateCheckInInput) => Promise<CheckIn>;
  deleteCheckIn: (id: string) => Promise<{ ok: boolean }>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  getDueReminders: () => Promise<ReminderState[]>;
  dismissReminder: (type: ReminderType, date: string) => Promise<AppSettings>;
  snoozeReminder: (type: ReminderType, date: string, minutes?: number) => Promise<AppSettings>;
  sendTestNotification: () => Promise<{ ok: boolean; message: string }>;
  runAnalysis: (request: {
    dateStart: string;
    dateEnd: string;
    mode: 'auto' | 'gemini' | 'offline';
    consentConfirmed: boolean;
  }) => Promise<{ report: ProgressIntelligenceReport; notice: string | null }>;
  saveApiKey: (apiKey: string) => Promise<AIKeyStatus>;
  clearApiKey: () => Promise<AIKeyStatus>;
  createBackup: () => Promise<BackupInfo[]>;
  restoreBackupFile: (filename: string) => Promise<WorkspaceSnapshot>;
  restoreBackupPayload: (payload: unknown) => Promise<WorkspaceSnapshot>;
  exportJsonFile: () => Promise<{ ok: boolean; path?: string; cancelled?: boolean }>;
  exportCsvFile: () => Promise<{ ok: boolean; path?: string; cancelled?: boolean }>;
  clearAllData: () => Promise<WorkspaceSnapshot>;
  onNavigateFromNotification: (cb: (view: string, reminderType: string) => void) => () => void;
}

declare global {
  interface Window {
    daymarkDesktop?: DesktopBridge;
  }
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  scheduledDate: string;
  dueDate?: string | null;
  priority?: Priority;
  category?: string;
  status?: TaskStatus;
  goalId?: string | null;
  recurrence?: RecurrenceFrequency;
  unfinishedReason?: string | null;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string;
  scheduledDate?: string;
  dueDate?: string | null;
  priority?: Priority;
  category?: string;
  status?: TaskStatus;
  sortOrder?: number;
  goalId?: string | null;
  recurrence?: RecurrenceFrequency;
  unfinishedReason?: string | null;
  note?: string;
}

export interface CreateGoalInput {
  title: string;
  description?: string;
  horizon: GoalHorizon;
  category?: string;
  priority?: Priority;
  status?: GoalStatus;
  targetDate?: string | null;
  progressManual?: number | null;
}

export type UpdateGoalInput = Partial<CreateGoalInput>;

export interface CreateCheckInInput {
  date: string;
  completedTaskIds: string[];
  unfinishedTaskIds: string[];
  newlyCompletedText: string;
  obstacles: string;
  unexpectedActivities: string;
  notes: string;
  unfinishedExplanations: Record<string, string>;
}

async function httpJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

const bridge = () => (typeof window !== 'undefined' ? window.daymarkDesktop : undefined);

export const api = {
  isElectron: () => Boolean(bridge()),

  getWorkspace: async (): Promise<WorkspaceSnapshot> => {
    const b = bridge();
    if (b) return b.getWorkspace();
    return httpJson<WorkspaceSnapshot>('/api/workspace');
  },

  createTask: async (input: CreateTaskInput): Promise<Task> => {
    const b = bridge();
    if (b) return b.createTask(input);
    return httpJson<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(input) });
  },

  updateTask: async (
    id: string,
    patch: UpdateTaskInput
  ): Promise<{ task: Task; spawnedNextTask: Task | null }> => {
    const b = bridge();
    if (b) return b.updateTask(id, patch);
    return httpJson(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  reorderTasks: async (date: string, orderedIds: string[]) => {
    const b = bridge();
    if (b) return b.reorderTasks(date, orderedIds);
    return httpJson<{ ok: boolean }>('/api/tasks/reorder', {
      method: 'POST',
      body: JSON.stringify({ date, orderedIds }),
    });
  },

  deleteTask: async (id: string) => {
    const b = bridge();
    if (b) return b.deleteTask(id);
    return httpJson<{ ok: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  createGoal: async (input: CreateGoalInput): Promise<Goal> => {
    const b = bridge();
    if (b) return b.createGoal(input);
    return httpJson<Goal>('/api/goals', { method: 'POST', body: JSON.stringify(input) });
  },

  updateGoal: async (id: string, patch: UpdateGoalInput): Promise<Goal> => {
    const b = bridge();
    if (b) return b.updateGoal(id, patch);
    return httpJson<Goal>(`/api/goals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteGoal: async (id: string) => {
    const b = bridge();
    if (b) return b.deleteGoal(id);
    return httpJson<{ ok: boolean }>(`/api/goals/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  upsertPlan: async (input: { date: string; focusStatement: string; notes: string }) => {
    const b = bridge();
    if (b) return b.upsertPlan(input);
    return httpJson<DailyPlan>('/api/plans', { method: 'PUT', body: JSON.stringify(input) });
  },

  createCheckIn: async (input: CreateCheckInInput): Promise<CheckIn> => {
    const b = bridge();
    if (b) return b.createCheckIn(input);
    return httpJson<CheckIn>('/api/checkins', { method: 'POST', body: JSON.stringify(input) });
  },

  deleteCheckIn: async (id: string) => {
    const b = bridge();
    if (b) return b.deleteCheckIn(id);
    return httpJson<{ ok: boolean }>(`/api/checkins/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  updateSettings: async (patch: Partial<AppSettings>): Promise<AppSettings> => {
    const b = bridge();
    if (b) return b.updateSettings(patch);
    return httpJson<AppSettings>('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) });
  },

  getDueReminders: async (): Promise<ReminderState[]> => {
    const b = bridge();
    if (b) return b.getDueReminders();
    return httpJson<ReminderState[]>('/api/reminders/due');
  },

  dismissReminder: async (type: ReminderType, date: string): Promise<AppSettings> => {
    const b = bridge();
    if (b) return b.dismissReminder(type, date);
    return httpJson<AppSettings>('/api/reminders/dismiss', {
      method: 'POST',
      body: JSON.stringify({ type, date }),
    });
  },

  snoozeReminder: async (
    type: ReminderType,
    date: string,
    minutes: number = 15
  ): Promise<AppSettings> => {
    const b = bridge();
    if (b) return b.snoozeReminder(type, date, minutes);
    return httpJson<AppSettings>('/api/reminders/snooze', {
      method: 'POST',
      body: JSON.stringify({ type, date, minutes }),
    });
  },

  sendTestNotification: async (): Promise<{ ok: boolean; message: string }> => {
    const b = bridge();
    if (b) return b.sendTestNotification();
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        try {
          await Notification.requestPermission();
        } catch {
          // ignore
        }
      }
      if (Notification.permission === 'granted') {
        new Notification('DAYMARK — Test Notification', {
          body: 'Browser notifications are active while this window is open.',
        });
        return { ok: true, message: 'Test notification sent via your browser.' };
      }
      return {
        ok: false,
        message: 'Notification permission is blocked in this browser. In-app reminder prompts remain active.',
      };
    }
    return { ok: false, message: 'OS notifications are unavailable in this browser context.' };
  },

  runAnalysis: async (request: {
    dateStart: string;
    dateEnd: string;
    mode: 'auto' | 'gemini' | 'offline';
    consentConfirmed: boolean;
  }): Promise<{ report: ProgressIntelligenceReport; notice: string | null }> => {
    const b = bridge();
    if (b) return b.runAnalysis(request);
    return httpJson('/api/intelligence/analyze', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  },

  saveApiKey: async (apiKey: string): Promise<AIKeyStatus> => {
    const b = bridge();
    if (b) return b.saveApiKey(apiKey);
    return httpJson<AIKeyStatus>('/api/settings/ai-key', {
      method: 'POST',
      body: JSON.stringify({ apiKey }),
    });
  },

  clearApiKey: async (): Promise<AIKeyStatus> => {
    const b = bridge();
    if (b) return b.clearApiKey();
    return httpJson<AIKeyStatus>('/api/settings/ai-key', { method: 'DELETE' });
  },

  createBackup: async (): Promise<BackupInfo[]> => {
    const b = bridge();
    if (b) return b.createBackup();
    return httpJson<BackupInfo[]>('/api/backups', { method: 'POST' });
  },

  restoreBackupFile: async (filename: string): Promise<WorkspaceSnapshot> => {
    const b = bridge();
    if (b) return b.restoreBackupFile(filename);
    return httpJson<WorkspaceSnapshot>('/api/backups/restore', {
      method: 'POST',
      body: JSON.stringify({ filename }),
    });
  },

  restoreBackupPayload: async (payload: unknown): Promise<WorkspaceSnapshot> => {
    const b = bridge();
    if (b) return b.restoreBackupPayload(payload);
    return httpJson<WorkspaceSnapshot>('/api/backups/restore', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  exportJson: async (): Promise<{ ok: boolean; message: string }> => {
    const b = bridge();
    if (b) {
      const res = await b.exportJsonFile();
      if (res.cancelled) return { ok: false, message: 'Export cancelled.' };
      return { ok: res.ok, message: res.path ? `Exported to ${res.path}` : 'JSON export saved.' };
    }
    const a = document.createElement('a');
    a.href = '/api/export/json';
    a.download = `daymark-export.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return { ok: true, message: 'JSON export download started.' };
  },

  exportCsv: async (): Promise<{ ok: boolean; message: string }> => {
    const b = bridge();
    if (b) {
      const res = await b.exportCsvFile();
      if (res.cancelled) return { ok: false, message: 'Export cancelled.' };
      return { ok: res.ok, message: res.path ? `Exported to ${res.path}` : 'CSV export saved.' };
    }
    const a = document.createElement('a');
    a.href = '/api/export/csv';
    a.download = `daymark-tasks.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return { ok: true, message: 'CSV export download started.' };
  },

  clearAllData: async (): Promise<WorkspaceSnapshot> => {
    const b = bridge();
    if (b) return b.clearAllData();
    return httpJson<WorkspaceSnapshot>('/api/data/clear', { method: 'POST' });
  },

  onNavigateFromNotification: (cb: (view: string, reminderType: string) => void) => {
    const b = bridge();
    if (b) return b.onNavigateFromNotification(cb);
    return () => {};
  },
};
