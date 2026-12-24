import { contextBridge, ipcRenderer } from 'electron';

export interface DaymarkDesktopAPI {
  getWorkspace: () => Promise<unknown>;
  createTask: (input: unknown) => Promise<unknown>;
  updateTask: (id: string, patch: unknown) => Promise<unknown>;
  reorderTasks: (date: string, orderedIds: string[]) => Promise<unknown>;
  deleteTask: (id: string) => Promise<unknown>;
  createGoal: (input: unknown) => Promise<unknown>;
  updateGoal: (id: string, patch: unknown) => Promise<unknown>;
  deleteGoal: (id: string) => Promise<unknown>;
  upsertPlan: (input: unknown) => Promise<unknown>;
  createCheckIn: (input: unknown) => Promise<unknown>;
  deleteCheckIn: (id: string) => Promise<unknown>;
  updateSettings: (patch: unknown) => Promise<unknown>;
  getDueReminders: () => Promise<unknown>;
  dismissReminder: (type: 'planning' | 'checkin', date: string) => Promise<unknown>;
  snoozeReminder: (type: 'planning' | 'checkin', date: string, minutes?: number) => Promise<unknown>;
  sendTestNotification: () => Promise<{ ok: boolean; message: string }>;
  runAnalysis: (request: unknown) => Promise<unknown>;
  saveApiKey: (apiKey: string) => Promise<unknown>;
  clearApiKey: () => Promise<unknown>;
  createBackup: () => Promise<unknown>;
  restoreBackupFile: (filename: string) => Promise<unknown>;
  restoreBackupPayload: (payload: unknown) => Promise<unknown>;
  exportJsonFile: () => Promise<{ ok: boolean; path?: string; cancelled?: boolean }>;
  exportCsvFile: () => Promise<{ ok: boolean; path?: string; cancelled?: boolean }>;
  clearAllData: () => Promise<unknown>;
  onNavigateFromNotification: (cb: (view: string, reminderType: string) => void) => () => void;
}

const api: DaymarkDesktopAPI = {
  getWorkspace: () => ipcRenderer.invoke('daymark:getWorkspace'),
  createTask: (input) => ipcRenderer.invoke('daymark:createTask', input),
  updateTask: (id, patch) => ipcRenderer.invoke('daymark:updateTask', { id, patch }),
  reorderTasks: (date, orderedIds) => ipcRenderer.invoke('daymark:reorderTasks', { date, orderedIds }),
  deleteTask: (id) => ipcRenderer.invoke('daymark:deleteTask', id),
  createGoal: (input) => ipcRenderer.invoke('daymark:createGoal', input),
  updateGoal: (id, patch) => ipcRenderer.invoke('daymark:updateGoal', { id, patch }),
  deleteGoal: (id) => ipcRenderer.invoke('daymark:deleteGoal', id),
  upsertPlan: (input) => ipcRenderer.invoke('daymark:upsertPlan', input),
  createCheckIn: (input) => ipcRenderer.invoke('daymark:createCheckIn', input),
  deleteCheckIn: (id) => ipcRenderer.invoke('daymark:deleteCheckIn', id),
  updateSettings: (patch) => ipcRenderer.invoke('daymark:updateSettings', patch),
  getDueReminders: () => ipcRenderer.invoke('daymark:getDueReminders'),
  dismissReminder: (type, date) => ipcRenderer.invoke('daymark:dismissReminder', { type, date }),
  snoozeReminder: (type, date, minutes = 15) =>
    ipcRenderer.invoke('daymark:snoozeReminder', { type, date, minutes }),
  sendTestNotification: () => ipcRenderer.invoke('daymark:sendTestNotification'),
  runAnalysis: (request) => ipcRenderer.invoke('daymark:runAnalysis', request),
  saveApiKey: (apiKey) => ipcRenderer.invoke('daymark:saveApiKey', { apiKey }),
  clearApiKey: () => ipcRenderer.invoke('daymark:clearApiKey'),
  createBackup: () => ipcRenderer.invoke('daymark:createBackup'),
  restoreBackupFile: (filename) => ipcRenderer.invoke('daymark:restoreBackupFile', filename),
  restoreBackupPayload: (payload) => ipcRenderer.invoke('daymark:restoreBackupPayload', payload),
  exportJsonFile: () => ipcRenderer.invoke('daymark:exportJsonFile'),
  exportCsvFile: () => ipcRenderer.invoke('daymark:exportCsvFile'),
  clearAllData: () => ipcRenderer.invoke('daymark:clearAllData'),
  onNavigateFromNotification: (cb) => {
    const handler = (_event: unknown, view: string, reminderType: string) => cb(view, reminderType);
    ipcRenderer.on('daymark:notificationClick', handler);
    return () => ipcRenderer.removeListener('daymark:notificationClick', handler);
  },
};

contextBridge.exposeInMainWorld('daymarkDesktop', api);
