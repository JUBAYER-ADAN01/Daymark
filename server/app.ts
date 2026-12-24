import os from 'node:os';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { formatLocalDate } from '../shared/dates';
import { computeSnoozeUntil, evaluateDueReminders } from '../shared/scheduler-logic';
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
import { createLocalAesCipher, ProgressIntelligenceService } from '../electron/services/ai';
import { DaymarkDatabase } from '../electron/services/database';

export function createDaymarkApi(dataDir?: string) {
  const resolvedDir = dataDir ?? path.resolve(process.cwd(), 'data');
  const db = new DaymarkDatabase(resolvedDir);
  const cipher = createLocalAesCipher(resolvedDir);
  const aiService = new ProgressIntelligenceService(db, cipher);

  const getPlatformInfo = (): PlatformInfo => ({
    runtime: 'web-preview',
    os: `${process.platform} (${os.release()})`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local',
    notificationsSupported: true,
    backgroundNotificationsSupported: false,
    backgroundNotificationsExplanation:
      'You are viewing the local preview environment inside a browser. Notifications can fire while this tab is open, and missed reminders surface when you reopen DAYMARK. In the packaged Electron desktop app on Windows/macOS/Linux, native OS notifications run automatically while minimized to the system tray.',
    launchAtStartupSupported: false,
    databasePath: db.dbPath,
  });

  const buildSnapshot = (): WorkspaceSnapshot => ({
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
  });

  const router = express.Router();
  router.use(express.json({ limit: '10mb' }));

  const handleError = (res: Response, err: unknown) => {
    const message = err instanceof Error ? err.message : 'Request failed';
    const isValidation =
      typeof err === 'object' && err !== null && 'name' in err && err.name === 'ZodError';
    res.status(isValidation ? 400 : 500).json({ error: message });
  };

  router.get('/workspace', (_req: Request, res: Response) => {
    try {
      res.json(buildSnapshot());
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tasks', (req: Request, res: Response) => {
    try {
      const parsed = createTaskSchema.parse(req.body);
      res.status(201).json(db.createTask(parsed));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/tasks/:id', (req: Request, res: Response) => {
    try {
      const parsed = updateTaskSchema.parse(req.body);
      const updated = db.updateTask(String(req.params.id), parsed);
      if (!updated) return res.status(404).json({ error: 'Task not found' });
      res.json(updated);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/tasks/reorder', (req: Request, res: Response) => {
    try {
      const parsed = reorderTasksSchema.parse(req.body);
      db.reorderTasks(parsed.date, parsed.orderedIds);
      res.json({ ok: true });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/tasks/:id', (req: Request, res: Response) => {
    try {
      res.json({ ok: db.deleteTask(String(req.params.id)) });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/goals', (req: Request, res: Response) => {
    try {
      const parsed = createGoalSchema.parse(req.body);
      res.status(201).json(db.createGoal(parsed));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/goals/:id', (req: Request, res: Response) => {
    try {
      const parsed = updateGoalSchema.parse(req.body);
      const updated = db.updateGoal(String(req.params.id), parsed);
      if (!updated) return res.status(404).json({ error: 'Goal not found' });
      res.json(updated);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/goals/:id', (req: Request, res: Response) => {
    try {
      res.json({ ok: db.deleteGoal(String(req.params.id)) });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.put('/plans', (req: Request, res: Response) => {
    try {
      const parsed = upsertPlanSchema.parse(req.body);
      res.json(db.upsertPlan(parsed.date, parsed.focusStatement, parsed.notes));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/checkins', (req: Request, res: Response) => {
    try {
      const parsed = createCheckInSchema.parse(req.body);
      res.status(201).json(db.createCheckIn(parsed));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/checkins/:id', (req: Request, res: Response) => {
    try {
      res.json({ ok: db.deleteCheckIn(String(req.params.id)) });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.patch('/settings', (req: Request, res: Response) => {
    try {
      const parsed = updateSettingsSchema.parse(req.body);
      res.json(db.updateSettings(parsed as Parameters<DaymarkDatabase['updateSettings']>[0]));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/reminders/due', (_req: Request, res: Response) => {
    try {
      const settings = db.getSettings();
      const due = evaluateDueReminders({
        now: new Date(),
        settings: settings.reminders,
        lastDelivered: settings.lastReminderDelivery,
        dismissed: settings.dismissedReminders,
        snoozed: settings.snoozedReminders,
      });
      res.json(due);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/reminders/dismiss', (req: Request, res: Response) => {
    try {
      const type = String(req.body?.type) as ReminderType;
      const date = String(req.body?.date);
      if (type !== 'planning' && type !== 'checkin') {
        return res.status(400).json({ error: 'Invalid reminder type' });
      }
      const curr = db.getSettings();
      res.json(
        db.updateSettings({
          dismissedReminders: { ...curr.dismissedReminders, [type]: date },
          lastReminderDelivery: { ...curr.lastReminderDelivery, [type]: date },
        })
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/reminders/snooze', (req: Request, res: Response) => {
    try {
      const type = String(req.body?.type) as ReminderType;
      const date = String(req.body?.date);
      const minutes = Number(req.body?.minutes ?? 15);
      if (type !== 'planning' && type !== 'checkin') {
        return res.status(400).json({ error: 'Invalid reminder type' });
      }
      const curr = db.getSettings();
      const until = computeSnoozeUntil(new Date(), Number.isFinite(minutes) ? minutes : 15);
      res.json(
        db.updateSettings({
          snoozedReminders: { ...curr.snoozedReminders, [type]: { date, until } },
          lastReminderDelivery: { ...curr.lastReminderDelivery, [type]: date },
        })
      );
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/intelligence/analyze', async (req: Request, res: Response) => {
    try {
      const parsed = analyzeRequestSchema.parse(req.body);
      const result = await aiService.analyze(parsed);
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/settings/ai-key', (req: Request, res: Response) => {
    try {
      const parsed = saveApiKeySchema.parse(req.body);
      res.json(aiService.saveLocalKey(parsed.apiKey));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/settings/ai-key', (_req: Request, res: Response) => {
    try {
      res.json(aiService.clearLocalKey());
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/backups', (_req: Request, res: Response) => {
    try {
      db.createManualBackup();
      res.json(db.listBackups());
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/backups/restore', (req: Request, res: Response) => {
    try {
      if (typeof req.body?.filename === 'string') {
        const raw = db.readBackup(req.body.filename);
        const parsed = restoreBackupSchema.parse(raw);
        db.restoreFromBackup(parsed);
        return res.json(buildSnapshot());
      }
      const parsed = restoreBackupSchema.parse(req.body);
      db.restoreFromBackup(parsed);
      res.json(buildSnapshot());
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/export/json', (_req: Request, res: Response) => {
    try {
      const data = db.exportAllData();
      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="daymark-export-${formatLocalDate()}.json"`
      );
      res.send(JSON.stringify(data, null, 2));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/export/csv', (_req: Request, res: Response) => {
    try {
      const csv = db.exportTasksCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="daymark-tasks-${formatLocalDate()}.csv"`
      );
      res.send(csv);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/data/clear', (_req: Request, res: Response) => {
    try {
      db.clearAllData();
      res.json(buildSnapshot());
    } catch (err) {
      handleError(res, err);
    }
  });

  return { router, db };
}
