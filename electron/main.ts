import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  Notification,
  safeStorage,
  Tray,
  nativeImage,
} from 'electron';
import { formatLocalDate } from '../shared/dates';
import { computeSnoozeUntil } from '../shared/scheduler-logic';
import type { PlatformInfo, ReminderType, WorkspaceSnapshot } from '../shared/types';
import {
  analyzeRequestSchema,
  createCheckInSchema,
  createGoalSchema,
  createTaskSchema,
  reorderTasksSchema,
  restoreBackupSchema,
  saveApiKeySchema,
  updateGoalSchema,
  updateSettingsSchema,
  updateTaskSchema,
  upsertPlanSchema,
} from '../shared/validation';
import { DesktopReminderScheduler } from './scheduler';
import { createLocalAesCipher, ProgressIntelligenceService, type SecretCipher } from './services/ai';
import { DaymarkDatabase } from './services/database';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let db: DaymarkDatabase;
let aiService: ProgressIntelligenceService;
let scheduler: DesktopReminderScheduler;

function createElectronCipher(dataDir: string): SecretCipher {
  if (safeStorage.isEncryptionAvailable()) {
    return {
      mechanismName: 'OS keychain encryption (Electron safeStorage / DPAPI)',
      encrypt(plain: string): string {
        return `ss:${safeStorage.encryptString(plain).toString('base64')}`;
      },
      decrypt(ciphertext: string): string {
        if (!ciphertext.startsWith('ss:')) {
          throw new Error('Incompatible cipher prefix');
        }
        const buf = Buffer.from(ciphertext.slice(3), 'base64');
        return safeStorage.decryptString(buf);
      },
    };
  }
  return createLocalAesCipher(dataDir);
}

function getPlatformInfo(): PlatformInfo {
  const platform = process.platform;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  const startupSupported = platform === 'win32' || platform === 'darwin';
  return {
    runtime: 'electron',
    os: `${platform} (${os.release()})`,
    timezone: tz,
    notificationsSupported: Notification.isSupported(),
    backgroundNotificationsSupported: true,
    backgroundNotificationsExplanation:
      'While DAYMARK is open or minimized, 6:00 AM and 11:00 AM reminders fire automatically in local device time. If you close DAYMARK or your computer is asleep/powered off at reminder time, the OS cannot deliver a notification from the app; missed reminders will appear automatically the next time DAYMARK opens.',
    launchAtStartupSupported: startupSupported,
    databasePath: db.dbPath,
  };
}

function buildSnapshot(): WorkspaceSnapshot {
  return {
    today: formatLocalDate(),
    tasks: db.listTasks(),
    goals: db.listGoals(),
    plans: db.listPlans(),
    checkIns: db.listCheckIns(),
    reports: db.listReports(),
    settings: db.getSettings(),
    aiKeyStatus: aiService.getKeyStatus(),
    platformInfo: getPlatformInfo(),
    backups: db.listBackups(),
  };
}

function focusWindowAndNavigate(type: ReminderType): void {
  if (!mainWindow) {
    createWindow();
  }
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    const targetView = type === 'planning' ? 'today' : 'today';
    mainWindow.webContents.send('daymark:notificationClick', targetView, type);
  }
}

function createWindow(): void {
  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'DAYMARK',
    backgroundColor: '#0C0D10',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  if (isDev) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL!);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createVisibleTrayIcon(): ReturnType<typeof nativeImage.createFromBitmap> {
  // Build a crisp 16x16 raw BGRA bitmap (dark slate square with warm amber diamond)
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dist = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      const isCornerCut =
        (x === 0 || x === size - 1) && (y === 0 || y === size - 1);
      if (isCornerCut) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      } else if (dist <= 4.0) {
        // Warm amber (#E0A458 -> BGRA)
        buf[idx] = 0x58;
        buf[idx + 1] = 0xa4;
        buf[idx + 2] = 0xe0;
        buf[idx + 3] = 0xff;
      } else {
        // Deep charcoal (#14161B -> BGRA)
        buf[idx] = 0x1b;
        buf[idx + 1] = 0x16;
        buf[idx + 2] = 0x14;
        buf[idx + 3] = 0xff;
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function createTray(): void {
  try {
    const icon = createVisibleTrayIcon();
    tray = new Tray(icon);
    tray.setToolTip('DAYMARK — Daily Planning & Progress');
    const menu = Menu.buildFromTemplate([
      {
        label: 'Open DAYMARK',
        click: () => {
          if (!mainWindow) createWindow();
          mainWindow?.show();
          mainWindow?.focus();
        },
      },
      {
        label: 'Open Today Plan',
        click: () => focusWindowAndNavigate('planning'),
      },
      {
        label: 'Open Check-In',
        click: () => focusWindowAndNavigate('checkin'),
      },
      { type: 'separator' },
      {
        label: 'Quit DAYMARK',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on('double-click', () => {
      mainWindow?.show();
      mainWindow?.focus();
    });
  } catch {
    tray = null;
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('daymark:getWorkspace', () => buildSnapshot());

  ipcMain.handle('daymark:createTask', (_e, raw) => {
    const parsed = createTaskSchema.parse(raw);
    return db.createTask(parsed);
  });

  ipcMain.handle('daymark:updateTask', (_e, payload: { id: string; patch: unknown }) => {
    const parsed = updateTaskSchema.parse(payload.patch);
    return db.updateTask(String(payload.id), parsed);
  });

  ipcMain.handle('daymark:reorderTasks', (_e, raw) => {
    const parsed = reorderTasksSchema.parse(raw);
    db.reorderTasks(parsed.date, parsed.orderedIds);
    return { ok: true };
  });

  ipcMain.handle('daymark:deleteTask', (_e, id: string) => {
    return { ok: db.deleteTask(String(id)) };
  });

  ipcMain.handle('daymark:createGoal', (_e, raw) => {
    const parsed = createGoalSchema.parse(raw);
    return db.createGoal(parsed);
  });

  ipcMain.handle('daymark:updateGoal', (_e, payload: { id: string; patch: unknown }) => {
    const parsed = updateGoalSchema.parse(payload.patch);
    return db.updateGoal(String(payload.id), parsed);
  });

  ipcMain.handle('daymark:deleteGoal', (_e, id: string) => {
    return { ok: db.deleteGoal(String(id)) };
  });

  ipcMain.handle('daymark:upsertPlan', (_e, raw) => {
    const parsed = upsertPlanSchema.parse(raw);
    return db.upsertPlan(parsed.date, parsed.focusStatement, parsed.notes);
  });

  ipcMain.handle('daymark:createCheckIn', (_e, raw) => {
    const parsed = createCheckInSchema.parse(raw);
    return db.createCheckIn(parsed);
  });

  ipcMain.handle('daymark:deleteCheckIn', (_e, id: string) => {
    return { ok: db.deleteCheckIn(String(id)) };
  });

  ipcMain.handle('daymark:updateSettings', (_e, raw) => {
    const parsed = updateSettingsSchema.parse(raw);
    const updated = db.updateSettings(parsed as Parameters<DaymarkDatabase['updateSettings']>[0]);
    if (parsed.reminders) {
      scheduler.reschedule();
      if (
        typeof parsed.reminders.launchAtStartup === 'boolean' &&
        (process.platform === 'win32' || process.platform === 'darwin')
      ) {
        try {
          app.setLoginItemSettings({ openAtLogin: parsed.reminders.launchAtStartup });
        } catch {
          // Ignore unsupported OS policy error
        }
      }
    }
    return updated;
  });

  ipcMain.handle('daymark:getDueReminders', () => scheduler.getDueReminders());

  ipcMain.handle(
    'daymark:dismissReminder',
    (_e, payload: { type: ReminderType; date: string }) => {
      const curr = db.getSettings();
      const updated = db.updateSettings({
        dismissedReminders: { ...curr.dismissedReminders, [payload.type]: payload.date },
        lastReminderDelivery: { ...curr.lastReminderDelivery, [payload.type]: payload.date },
      });
      return updated;
    }
  );

  ipcMain.handle(
    'daymark:snoozeReminder',
    (_e, payload: { type: ReminderType; date: string; minutes?: number }) => {
      const curr = db.getSettings();
      const until = computeSnoozeUntil(new Date(), payload.minutes ?? 15);
      const updated = db.updateSettings({
        snoozedReminders: {
          ...curr.snoozedReminders,
          [payload.type]: { date: payload.date, until },
        },
        lastReminderDelivery: { ...curr.lastReminderDelivery, [payload.type]: payload.date },
      });
      return updated;
    }
  );

  ipcMain.handle('daymark:sendTestNotification', () => scheduler.sendTest());

  ipcMain.handle('daymark:runAnalysis', async (_e, raw) => {
    const parsed = analyzeRequestSchema.parse(raw);
    return aiService.analyze(parsed);
  });

  ipcMain.handle('daymark:saveApiKey', (_e, raw) => {
    const parsed = saveApiKeySchema.parse(raw);
    return aiService.saveLocalKey(parsed.apiKey);
  });

  ipcMain.handle('daymark:clearApiKey', () => aiService.clearLocalKey());

  ipcMain.handle('daymark:createBackup', () => {
    db.createManualBackup();
    return db.listBackups();
  });

  ipcMain.handle('daymark:restoreBackupFile', (_e, filename: string) => {
    const raw = db.readBackup(String(filename));
    const parsed = restoreBackupSchema.parse(raw);
    db.restoreFromBackup(parsed);
    return buildSnapshot();
  });

  ipcMain.handle('daymark:restoreBackupPayload', (_e, raw) => {
    const parsed = restoreBackupSchema.parse(raw);
    db.restoreFromBackup(parsed);
    return buildSnapshot();
  });

  ipcMain.handle('daymark:exportJsonFile', async () => {
    const res = await dialog.showSaveDialog({
      title: 'Export DAYMARK Data (JSON)',
      defaultPath: `daymark-export-${formatLocalDate()}.json`,
      filters: [{ name: 'JSON Files', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, cancelled: true };
    fs.writeFileSync(res.filePath, JSON.stringify(db.exportAllData(), null, 2), 'utf8');
    return { ok: true, path: res.filePath };
  });

  ipcMain.handle('daymark:exportCsvFile', async () => {
    const res = await dialog.showSaveDialog({
      title: 'Export DAYMARK Tasks (CSV)',
      defaultPath: `daymark-tasks-${formatLocalDate()}.csv`,
      filters: [{ name: 'CSV Files', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, cancelled: true };
    fs.writeFileSync(res.filePath, db.exportTasksCsv(), 'utf8');
    return { ok: true, path: res.filePath };
  });

  ipcMain.handle('daymark:clearAllData', () => {
    db.clearAllData();
    return buildSnapshot();
  });
}

app.setAppUserModelId('com.daymark.desktop');

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    const dataDir = path.join(app.getPath('userData'), 'data');
    db = new DaymarkDatabase(dataDir);
    aiService = new ProgressIntelligenceService(db, createElectronCipher(dataDir));
    scheduler = new DesktopReminderScheduler(db, focusWindowAndNavigate);

    registerIpcHandlers();
    createTray();
    createWindow();
    scheduler.start();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    scheduler?.stop();
    tray?.destroy();
    tray = null;
    db?.close();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow?.show();
    }
  });
}
