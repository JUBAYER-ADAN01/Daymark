import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { formatLocalDate, getNextRecurrenceDate } from '../../shared/dates';
import type {
  AppSettings,
  BackupInfo,
  CheckIn,
  DailyPlan,
  Goal,
  ProgressIntelligenceReport,
  RecurrenceFrequency,
  Task,
  TaskHistoryEntry,
  TaskStatus,
} from '../../shared/types';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  displayName: '',
  onboardingCompleted: false,
  defaultCategories: ['Deep Work', 'Health', 'Learning', 'Admin', 'Personal'],
  reminders: {
    planningEnabled: true,
    planningTime: '06:00',
    checkinEnabled: true,
    checkinTime: '11:00',
    launchAtStartup: false,
  },
  aiConsentGranted: false,
  lastReminderDelivery: {},
  dismissedReminders: {},
  snoozedReminders: {},
};

const MIGRATIONS: Array<{ version: number; name: string; sql: string }> = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS goals (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        horizon TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'General',
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'active',
        target_date TEXT,
        progress_manual INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        scheduled_date TEXT NOT NULL,
        due_date TEXT,
        priority TEXT NOT NULL DEFAULT 'medium',
        category TEXT NOT NULL DEFAULT 'General',
        status TEXT NOT NULL DEFAULT 'pending',
        sort_order INTEGER NOT NULL DEFAULT 0,
        goal_id TEXT,
        recurrence TEXT NOT NULL DEFAULT 'none',
        recurrence_source_id TEXT,
        unfinished_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE SET NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_scheduled_date ON tasks(scheduled_date);
      CREATE INDEX IF NOT EXISTS idx_tasks_goal_id ON tasks(goal_id);

      CREATE TABLE IF NOT EXISTS task_history (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        from_value TEXT,
        to_value TEXT,
        note TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_task_history_task_id ON task_history(task_id);

      CREATE TABLE IF NOT EXISTS daily_plans (
        date TEXT PRIMARY KEY,
        focus_statement TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS check_ins (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        completed_task_ids TEXT NOT NULL DEFAULT '[]',
        unfinished_task_ids TEXT NOT NULL DEFAULT '[]',
        newly_completed_text TEXT NOT NULL DEFAULT '',
        obstacles TEXT NOT NULL DEFAULT '',
        unexpected_activities TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        unfinished_explanations TEXT NOT NULL DEFAULT '{}'
      );

      CREATE INDEX IF NOT EXISTS idx_check_ins_date ON check_ins(date);

      CREATE TABLE IF NOT EXISTS ai_reports (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        date_start TEXT NOT NULL,
        date_end TEXT NOT NULL,
        mode TEXT NOT NULL,
        model TEXT,
        payload TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    name: 'secure_local_secrets',
    sql: `
      CREATE TABLE IF NOT EXISTS local_secrets (
        name TEXT PRIMARY KEY,
        ciphertext TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
];

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class DaymarkDatabase {
  public readonly dbPath: string;
  public readonly backupDir: string;
  private db: DatabaseSync;

  constructor(dataDir: string, dbFilename: string = 'daymark.db') {
    fs.mkdirSync(dataDir, { recursive: true });
    this.dbPath = path.join(dataDir, dbFilename);
    this.backupDir = path.join(dataDir, 'backups');
    fs.mkdirSync(this.backupDir, { recursive: true });

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.runMigrations();
    this.ensureDailyBackup();
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db.prepare('SELECT version FROM schema_migrations').all();
    const applied = new Set(appliedRows.map((r) => Number(r.version)));

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue;
      this.db.exec('BEGIN IMMEDIATE;');
      try {
        this.db.exec(migration.sql);
        this.db
          .prepare('INSERT OR REPLACE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')
          .run(migration.version, migration.name, new Date().toISOString());
        this.db.exec('COMMIT;');
      } catch (err) {
        this.db.exec('ROLLBACK;');
        throw err;
      }
    }
  }

  public close(): void {
    this.db.close();
  }

  // ---- Backups ----

  public ensureDailyBackup(): void {
    try {
      const today = formatLocalDate();
      const target = path.join(this.backupDir, `daymark-auto-${today}.json`);
      if (!fs.existsSync(target)) {
        const snapshot = this.exportAllData();
        // Only write automatic backup when file is missing; avoids overwriting earlier backup
        fs.writeFileSync(target, JSON.stringify(snapshot, null, 2), 'utf8');
        this.pruneOldBackups(14);
      }
    } catch {
      // Automatic backup failure should not block app launch
    }
  }

  public createManualBackup(): BackupInfo {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `daymark-backup-${stamp}.json`;
    const target = path.join(this.backupDir, filename);
    const content = JSON.stringify(this.exportAllData(), null, 2);
    fs.writeFileSync(target, content, 'utf8');
    const stat = fs.statSync(target);
    this.pruneOldBackups(25);
    return {
      filename,
      createdAt: stat.mtime.toISOString(),
      sizeBytes: stat.size,
    };
  }

  public listBackups(): BackupInfo[] {
    if (!fs.existsSync(this.backupDir)) return [];
    const files = fs
      .readdirSync(this.backupDir)
      .filter((f) => f.endsWith('.json') && /^daymark-(auto|backup)-/.test(f));

    return files
      .map((filename) => {
        const full = path.join(this.backupDir, filename);
        const stat = fs.statSync(full);
        return {
          filename,
          createdAt: stat.mtime.toISOString(),
          sizeBytes: stat.size,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public readBackup(filename: string): Record<string, unknown> {
    const safeName = path.basename(filename);
    const resolved = path.resolve(this.backupDir, safeName);
    if (!resolved.startsWith(this.backupDir + path.sep)) {
      throw new Error('Invalid backup filename');
    }
    const raw = fs.readFileSync(resolved, 'utf8');
    return JSON.parse(raw) as Record<string, unknown>;
  }

  private pruneOldBackups(keep: number): void {
    const list = this.listBackups();
    for (const item of list.slice(keep)) {
      try {
        const resolved = path.resolve(this.backupDir, path.basename(item.filename));
        if (resolved.startsWith(this.backupDir + path.sep)) {
          fs.unlinkSync(resolved);
        }
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  // ---- Mappers ----

  private mapGoal(row: Record<string, unknown>): Goal {
    return {
      id: String(row.id),
      title: String(row.title),
      description: String(row.description ?? ''),
      horizon: row.horizon as Goal['horizon'],
      category: String(row.category ?? 'General'),
      priority: row.priority as Goal['priority'],
      status: row.status as Goal['status'],
      targetDate: row.target_date ? String(row.target_date) : null,
      progressManual:
        row.progress_manual !== null && row.progress_manual !== undefined
          ? Number(row.progress_manual)
          : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
    };
  }

  private mapHistory(row: Record<string, unknown>): TaskHistoryEntry {
    return {
      id: String(row.id),
      taskId: String(row.task_id),
      eventType: row.event_type as TaskHistoryEntry['eventType'],
      fromValue: row.from_value !== null && row.from_value !== undefined ? String(row.from_value) : null,
      toValue: row.to_value !== null && row.to_value !== undefined ? String(row.to_value) : null,
      note: row.note !== null && row.note !== undefined ? String(row.note) : null,
      createdAt: String(row.created_at),
    };
  }

  private mapTask(row: Record<string, unknown>, history: TaskHistoryEntry[] = []): Task {
    return {
      id: String(row.id),
      title: String(row.title),
      description: String(row.description ?? ''),
      scheduledDate: String(row.scheduled_date),
      dueDate: row.due_date ? String(row.due_date) : null,
      priority: row.priority as Task['priority'],
      category: String(row.category ?? 'General'),
      status: row.status as Task['status'],
      sortOrder: Number(row.sort_order ?? 0),
      goalId: row.goal_id ? String(row.goal_id) : null,
      recurrence: (row.recurrence as RecurrenceFrequency) ?? 'none',
      recurrenceSourceId: row.recurrence_source_id ? String(row.recurrence_source_id) : null,
      unfinishedReason: row.unfinished_reason ? String(row.unfinished_reason) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
      history,
    };
  }

  private mapPlan(row: Record<string, unknown>): DailyPlan {
    return {
      date: String(row.date),
      focusStatement: String(row.focus_statement ?? ''),
      notes: String(row.notes ?? ''),
      updatedAt: String(row.updated_at),
    };
  }

  private mapCheckIn(row: Record<string, unknown>): CheckIn {
    return {
      id: String(row.id),
      date: String(row.date),
      recordedAt: String(row.recorded_at),
      completedTaskIds: safeJsonParse<string[]>(row.completed_task_ids, []),
      unfinishedTaskIds: safeJsonParse<string[]>(row.unfinished_task_ids, []),
      newlyCompletedText: String(row.newly_completed_text ?? ''),
      obstacles: String(row.obstacles ?? ''),
      unexpectedActivities: String(row.unexpected_activities ?? ''),
      notes: String(row.notes ?? ''),
      unfinishedExplanations: safeJsonParse<Record<string, string>>(
        row.unfinished_explanations,
        {}
      ),
    };
  }

  private addHistory(
    taskId: string,
    eventType: TaskHistoryEntry['eventType'],
    fromValue: string | null,
    toValue: string | null,
    note: string | null = null
  ): void {
    this.db
      .prepare(
        `INSERT INTO task_history (id, task_id, event_type, from_value, to_value, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(crypto.randomUUID(), taskId, eventType, fromValue, toValue, note, new Date().toISOString());
  }

  // ---- Reads ----

  public listGoals(): Goal[] {
    const rows = this.db
      .prepare('SELECT * FROM goals ORDER BY status ASC, created_at DESC')
      .all();
    return rows.map((r) => this.mapGoal(r));
  }

  public listTasks(): Task[] {
    const rows = this.db
      .prepare('SELECT * FROM tasks ORDER BY scheduled_date DESC, sort_order ASC, created_at ASC')
      .all();
    const historyRows = this.db
      .prepare('SELECT * FROM task_history ORDER BY created_at DESC')
      .all();

    const byTask = new Map<string, TaskHistoryEntry[]>();
    for (const hr of historyRows) {
      const entry = this.mapHistory(hr);
      const list = byTask.get(entry.taskId) ?? [];
      list.push(entry);
      byTask.set(entry.taskId, list);
    }

    return rows.map((r) => this.mapTask(r, byTask.get(String(r.id)) ?? []));
  }

  public getTask(id: string): Task | null {
    const row = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
    if (!row) return null;
    const hist = this.db
      .prepare('SELECT * FROM task_history WHERE task_id = ? ORDER BY created_at DESC')
      .all(id)
      .map((r) => this.mapHistory(r));
    return this.mapTask(row, hist);
  }

  public listPlans(): DailyPlan[] {
    const rows = this.db.prepare('SELECT * FROM daily_plans ORDER BY date DESC').all();
    return rows.map((r) => this.mapPlan(r));
  }

  public listCheckIns(): CheckIn[] {
    const rows = this.db
      .prepare('SELECT * FROM check_ins ORDER BY date DESC, recorded_at ASC')
      .all();
    return rows.map((r) => this.mapCheckIn(r));
  }

  public listReports(): ProgressIntelligenceReport[] {
    const rows = this.db
      .prepare('SELECT payload FROM ai_reports ORDER BY created_at DESC LIMIT 50')
      .all();
    const reports: ProgressIntelligenceReport[] = [];
    for (const r of rows) {
      const parsed = safeJsonParse<ProgressIntelligenceReport | null>(r.payload, null);
      if (parsed) reports.push(parsed);
    }
    return reports;
  }

  public getSettings(): AppSettings {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('app_settings');
    if (!row) return structuredClone(DEFAULT_SETTINGS);
    const parsed = safeJsonParse<Partial<AppSettings>>(row.value, {});
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      reminders: {
        ...DEFAULT_SETTINGS.reminders,
        ...(parsed.reminders ?? {}),
      },
      lastReminderDelivery: { ...(parsed.lastReminderDelivery ?? {}) },
      dismissedReminders: { ...(parsed.dismissedReminders ?? {}) },
      snoozedReminders: { ...(parsed.snoozedReminders ?? {}) },
    };
  }

  // ---- Writes: Goals ----

  public createGoal(input: Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'completedAt'>): Goal {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const completedAt = input.status === 'completed' ? now : null;
    this.db
      .prepare(
        `INSERT INTO goals (id, title, description, horizon, category, priority, status, target_date, progress_manual, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.title,
        input.description,
        input.horizon,
        input.category,
        input.priority,
        input.status,
        input.targetDate,
        input.progressManual,
        now,
        now,
        completedAt
      );
    const row = this.db.prepare('SELECT * FROM goals WHERE id = ?').get(id)!;
    return this.mapGoal(row);
  }

  public updateGoal(
    id: string,
    patch: Partial<Omit<Goal, 'id' | 'createdAt' | 'updatedAt' | 'completedAt'>>
  ): Goal | null {
    const existing = this.db.prepare('SELECT * FROM goals WHERE id = ?').get(id);
    if (!existing) return null;
    const current = this.mapGoal(existing);
    const now = new Date().toISOString();
    const nextStatus = patch.status ?? current.status;
    let completedAt = current.completedAt;
    if (nextStatus === 'completed' && current.status !== 'completed') {
      completedAt = now;
    } else if (nextStatus !== 'completed') {
      completedAt = null;
    }

    this.db
      .prepare(
        `UPDATE goals
         SET title = ?, description = ?, horizon = ?, category = ?, priority = ?, status = ?, target_date = ?, progress_manual = ?, updated_at = ?, completed_at = ?
         WHERE id = ?`
      )
      .run(
        patch.title ?? current.title,
        patch.description ?? current.description,
        patch.horizon ?? current.horizon,
        patch.category ?? current.category,
        patch.priority ?? current.priority,
        nextStatus,
        patch.targetDate !== undefined ? patch.targetDate : current.targetDate,
        patch.progressManual !== undefined ? patch.progressManual : current.progressManual,
        now,
        completedAt,
        id
      );

    const row = this.db.prepare('SELECT * FROM goals WHERE id = ?').get(id)!;
    return this.mapGoal(row);
  }

  public deleteGoal(id: string): boolean {
    const res = this.db.prepare('DELETE FROM goals WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  // ---- Writes: Tasks ----

  public createTask(
    input: Omit<Task, 'id' | 'sortOrder' | 'recurrenceSourceId' | 'createdAt' | 'updatedAt' | 'completedAt' | 'history'>,
    recurrenceSourceId: string | null = null
  ): Task {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const maxOrderRow = this.db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM tasks WHERE scheduled_date = ?')
      .get(input.scheduledDate);
    const sortOrder = Number(maxOrderRow?.max_order ?? -1) + 1;
    const completedAt = input.status === 'completed' ? now : null;
    const validGoalId =
      input.goalId && this.db.prepare('SELECT id FROM goals WHERE id = ?').get(input.goalId)
        ? input.goalId
        : null;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO tasks (id, title, description, scheduled_date, due_date, priority, category, status, sort_order, goal_id, recurrence, recurrence_source_id, unfinished_reason, created_at, updated_at, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.title,
          input.description,
          input.scheduledDate,
          input.dueDate,
          input.priority,
          input.category,
          input.status,
          sortOrder,
          validGoalId,
          input.recurrence,
          recurrenceSourceId,
          input.unfinishedReason,
          now,
          now,
          completedAt
        );
      this.addHistory(
        id,
        'created',
        null,
        input.scheduledDate,
        recurrenceSourceId ? 'Generated from recurring task' : 'Task created'
      );
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return this.getTask(id)!;
  }

  public updateTask(
    id: string,
    patch: {
      title?: string;
      description?: string;
      scheduledDate?: string;
      dueDate?: string | null;
      priority?: Task['priority'];
      category?: string;
      status?: TaskStatus;
      sortOrder?: number;
      goalId?: string | null;
      recurrence?: RecurrenceFrequency;
      unfinishedReason?: string | null;
      note?: string;
    }
  ): { task: Task; spawnedNextTask: Task | null } | null {
    const existing = this.getTask(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextStatus = patch.status ?? existing.status;
    const nextDate = patch.scheduledDate ?? existing.scheduledDate;
    const nextRecurrence = patch.recurrence ?? existing.recurrence;
    const nextGoalId =
      patch.goalId === undefined
        ? existing.goalId
        : patch.goalId && this.db.prepare('SELECT id FROM goals WHERE id = ?').get(patch.goalId)
          ? patch.goalId
          : null;

    let completedAt = existing.completedAt;
    if (nextStatus === 'completed' && existing.status !== 'completed') {
      completedAt = now;
    } else if (nextStatus !== 'completed') {
      completedAt = null;
    }

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `UPDATE tasks
           SET title = ?, description = ?, scheduled_date = ?, due_date = ?, priority = ?, category = ?, status = ?, sort_order = ?, goal_id = ?, recurrence = ?, unfinished_reason = ?, updated_at = ?, completed_at = ?
           WHERE id = ?`
        )
        .run(
          patch.title ?? existing.title,
          patch.description ?? existing.description,
          nextDate,
          patch.dueDate !== undefined ? patch.dueDate : existing.dueDate,
          patch.priority ?? existing.priority,
          patch.category ?? existing.category,
          nextStatus,
          patch.sortOrder ?? existing.sortOrder,
          nextGoalId,
          nextRecurrence,
          patch.unfinishedReason !== undefined ? patch.unfinishedReason : existing.unfinishedReason,
          now,
          completedAt,
          id
        );

      if (patch.scheduledDate && patch.scheduledDate !== existing.scheduledDate) {
        this.addHistory(
          id,
          'moved_day',
          existing.scheduledDate,
          patch.scheduledDate,
          patch.note ?? `Moved from ${existing.scheduledDate} to ${patch.scheduledDate}`
        );
      }

      if (patch.status && patch.status !== existing.status) {
        if (patch.status === 'completed') {
          this.addHistory(id, 'completed', existing.status, 'completed', patch.note ?? null);
        } else if (existing.status === 'completed') {
          this.addHistory(id, 'reopened', 'completed', patch.status, patch.note ?? null);
        } else {
          this.addHistory(id, 'status_changed', existing.status, patch.status, patch.note ?? null);
        }
      }

      if (
        patch.unfinishedReason !== undefined &&
        patch.unfinishedReason !== existing.unfinishedReason &&
        patch.unfinishedReason
      ) {
        this.addHistory(
          id,
          'unfinished_note',
          existing.unfinishedReason,
          patch.unfinishedReason,
          null
        );
      }

      if (
        (patch.title && patch.title !== existing.title) ||
        (patch.priority && patch.priority !== existing.priority)
      ) {
        this.addHistory(id, 'updated', null, patch.title ?? existing.title, patch.note ?? null);
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    // Spawn the next recurring instance when completing a recurring task (idempotently)
    let spawnedNextTask: Task | null = null;
    if (
      nextStatus === 'completed' &&
      existing.status !== 'completed' &&
      nextRecurrence !== 'none'
    ) {
      const nextOccurrenceDate = getNextRecurrenceDate(nextDate, nextRecurrence);
      if (nextOccurrenceDate) {
        const sourceId = existing.recurrenceSourceId ?? existing.id;
        const dup = this.db
          .prepare(
            `SELECT id FROM tasks
             WHERE (recurrence_source_id = ? OR id = ?)
               AND scheduled_date = ?
               AND status != 'cancelled'`
          )
          .get(sourceId, sourceId, nextOccurrenceDate);

        if (!dup) {
          spawnedNextTask = this.createTask(
            {
              title: patch.title ?? existing.title,
              description: patch.description ?? existing.description,
              scheduledDate: nextOccurrenceDate,
              dueDate: null,
              priority: patch.priority ?? existing.priority,
              category: patch.category ?? existing.category,
              status: 'pending',
              goalId: nextGoalId,
              recurrence: nextRecurrence,
              unfinishedReason: null,
            },
            sourceId
          );
        }
      }
    }

    return {
      task: this.getTask(id)!,
      spawnedNextTask,
    };
  }

  public reorderTasks(date: string, orderedIds: string[]): void {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      'UPDATE tasks SET sort_order = ?, updated_at = ? WHERE id = ? AND scheduled_date = ?'
    );
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      orderedIds.forEach((id, index) => {
        stmt.run(index, now, id, date);
      });
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  public deleteTask(id: string): boolean {
    const res = this.db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  // ---- Writes: Daily Plan & Check-Ins ----

  public upsertPlan(date: string, focusStatement: string, notes: string): DailyPlan {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO daily_plans (date, focus_statement, notes, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET
           focus_statement = excluded.focus_statement,
           notes = excluded.notes,
           updated_at = excluded.updated_at`
      )
      .run(date, focusStatement, notes, now);
    const row = this.db.prepare('SELECT * FROM daily_plans WHERE date = ?').get(date)!;
    return this.mapPlan(row);
  }

  public createCheckIn(input: Omit<CheckIn, 'id' | 'recordedAt'>): CheckIn {
    const id = crypto.randomUUID();
    const recordedAt = new Date().toISOString();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO check_ins (id, date, recorded_at, completed_task_ids, unfinished_task_ids, newly_completed_text, obstacles, unexpected_activities, notes, unfinished_explanations)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.date,
          recordedAt,
          JSON.stringify(input.completedTaskIds),
          JSON.stringify(input.unfinishedTaskIds),
          input.newlyCompletedText,
          input.obstacles,
          input.unexpectedActivities,
          input.notes,
          JSON.stringify(input.unfinishedExplanations)
        );

      // Persist explicit unfinished explanations onto the corresponding task records
      // Note: NEVER automatically mark a task completed merely because check-in text mentions it
      for (const [taskId, reason] of Object.entries(input.unfinishedExplanations)) {
        const trimmed = reason.trim();
        if (!trimmed) continue;
        const exists = this.db.prepare('SELECT unfinished_reason FROM tasks WHERE id = ?').get(taskId);
        if (exists) {
          this.db
            .prepare('UPDATE tasks SET unfinished_reason = ?, updated_at = ? WHERE id = ?')
            .run(trimmed, recordedAt, taskId);
          this.addHistory(
            taskId,
            'unfinished_note',
            exists.unfinished_reason ? String(exists.unfinished_reason) : null,
            trimmed,
            'Recorded during check-in'
          );
        }
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    const row = this.db.prepare('SELECT * FROM check_ins WHERE id = ?').get(id)!;
    return this.mapCheckIn(row);
  }

  public deleteCheckIn(id: string): boolean {
    const res = this.db.prepare('DELETE FROM check_ins WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  // ---- Writes: AI Reports & Settings ----

  public saveReport(report: ProgressIntelligenceReport): ProgressIntelligenceReport {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO ai_reports (id, created_at, date_start, date_end, mode, model, payload)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        report.id,
        report.createdAt,
        report.dateStart,
        report.dateEnd,
        report.mode,
        report.model,
        JSON.stringify(report)
      );
    return report;
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const merged: AppSettings = {
      ...current,
      ...patch,
      reminders: {
        ...current.reminders,
        ...(patch.reminders ?? {}),
      },
      lastReminderDelivery: {
        ...current.lastReminderDelivery,
        ...(patch.lastReminderDelivery ?? {}),
      },
      dismissedReminders: {
        ...current.dismissedReminders,
        ...(patch.dismissedReminders ?? {}),
      },
      snoozedReminders: {
        ...current.snoozedReminders,
        ...(patch.snoozedReminders ?? {}),
      },
    };
    this.db
      .prepare(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run('app_settings', JSON.stringify(merged));
    return merged;
  }

  // ---- Local encrypted secrets (never exported in backups/JSON/CSV) ----

  public setLocalSecret(name: string, ciphertext: string): void {
    this.db
      .prepare(
        `INSERT INTO local_secrets (name, ciphertext, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(name) DO UPDATE SET ciphertext = excluded.ciphertext, updated_at = excluded.updated_at`
      )
      .run(name, ciphertext, new Date().toISOString());
  }

  public getLocalSecret(name: string): string | null {
    const row = this.db
      .prepare('SELECT ciphertext FROM local_secrets WHERE name = ?')
      .get(name);
    return row ? String(row.ciphertext) : null;
  }

  public deleteLocalSecret(name: string): void {
    this.db.prepare('DELETE FROM local_secrets WHERE name = ?').run(name);
  }

  // ---- Export / Restore / Clear ----

  public exportAllData() {
    // Deliberately excludes local_secrets so API keys are NEVER exported
    return {
      app: 'DAYMARK',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      tasks: this.listTasks(),
      goals: this.listGoals(),
      plans: this.listPlans(),
      checkIns: this.listCheckIns(),
      reports: this.listReports(),
      settings: this.getSettings(),
    };
  }

  public exportTasksCsv(): string {
    const escape = (val: unknown): string => {
      const s = val === null || val === undefined ? '' : String(val);
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const headers = [
      'id',
      'title',
      'scheduledDate',
      'dueDate',
      'priority',
      'category',
      'status',
      'recurrence',
      'goalId',
      'unfinishedReason',
      'completedAt',
      'createdAt',
    ];
    const rows = this.listTasks().map((t) =>
      [
        t.id,
        t.title,
        t.scheduledDate,
        t.dueDate,
        t.priority,
        t.category,
        t.status,
        t.recurrence,
        t.goalId,
        t.unfinishedReason,
        t.completedAt,
        t.createdAt,
      ]
        .map(escape)
        .join(',')
    );
    return [headers.join(','), ...rows].join('\n');
  }

  public restoreFromBackup(payload: {
    tasks: Array<Partial<Task>>;
    goals: Array<Partial<Goal>>;
    plans: Array<Partial<DailyPlan>>;
    checkIns: Array<Partial<CheckIn>>;
    reports?: Array<ProgressIntelligenceReport>;
    settings?: Partial<AppSettings>;
  }): void {
    this.createManualBackup();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.exec('DELETE FROM task_history;');
      this.db.exec('DELETE FROM tasks;');
      this.db.exec('DELETE FROM goals;');
      this.db.exec('DELETE FROM daily_plans;');
      this.db.exec('DELETE FROM check_ins;');
      this.db.exec('DELETE FROM ai_reports;');

      const insertGoal = this.db.prepare(
        `INSERT INTO goals (id, title, description, horizon, category, priority, status, target_date, progress_manual, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const goalIds = new Set<string>();
      for (const g of payload.goals ?? []) {
        if (!g?.id || !g?.title) continue;
        const now = new Date().toISOString();
        insertGoal.run(
          String(g.id),
          String(g.title),
          String(g.description ?? ''),
          String(g.horizon ?? 'weekly'),
          String(g.category ?? 'General'),
          String(g.priority ?? 'medium'),
          String(g.status ?? 'active'),
          g.targetDate ?? null,
          g.progressManual ?? null,
          g.createdAt ?? now,
          g.updatedAt ?? now,
          g.completedAt ?? null
        );
        goalIds.add(String(g.id));
      }

      const insertTask = this.db.prepare(
        `INSERT INTO tasks (id, title, description, scheduled_date, due_date, priority, category, status, sort_order, goal_id, recurrence, recurrence_source_id, unfinished_reason, created_at, updated_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insertHist = this.db.prepare(
        `INSERT INTO task_history (id, task_id, event_type, from_value, to_value, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const t of payload.tasks ?? []) {
        if (!t?.id || !t?.title || !t?.scheduledDate) continue;
        const now = new Date().toISOString();
        const safeGoal = t.goalId && goalIds.has(t.goalId) ? t.goalId : null;
        insertTask.run(
          String(t.id),
          String(t.title),
          String(t.description ?? ''),
          String(t.scheduledDate),
          t.dueDate ?? null,
          String(t.priority ?? 'medium'),
          String(t.category ?? 'General'),
          String(t.status ?? 'pending'),
          Number(t.sortOrder ?? 0),
          safeGoal,
          String(t.recurrence ?? 'none'),
          t.recurrenceSourceId ?? null,
          t.unfinishedReason ?? null,
          t.createdAt ?? now,
          t.updatedAt ?? now,
          t.completedAt ?? null
        );
        if (Array.isArray(t.history)) {
          for (const h of t.history) {
            if (!h?.id || !h?.eventType) continue;
            insertHist.run(
              String(h.id),
              String(t.id),
              String(h.eventType),
              h.fromValue ?? null,
              h.toValue ?? null,
              h.note ?? null,
              h.createdAt ?? now
            );
          }
        }
      }

      const insertPlan = this.db.prepare(
        `INSERT INTO daily_plans (date, focus_statement, notes, updated_at) VALUES (?, ?, ?, ?)`
      );
      for (const p of payload.plans ?? []) {
        if (!p?.date) continue;
        insertPlan.run(
          String(p.date),
          String(p.focusStatement ?? ''),
          String(p.notes ?? ''),
          p.updatedAt ?? new Date().toISOString()
        );
      }

      const insertCheckIn = this.db.prepare(
        `INSERT INTO check_ins (id, date, recorded_at, completed_task_ids, unfinished_task_ids, newly_completed_text, obstacles, unexpected_activities, notes, unfinished_explanations)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const c of payload.checkIns ?? []) {
        if (!c?.id || !c?.date) continue;
        insertCheckIn.run(
          String(c.id),
          String(c.date),
          c.recordedAt ?? new Date().toISOString(),
          JSON.stringify(c.completedTaskIds ?? []),
          JSON.stringify(c.unfinishedTaskIds ?? []),
          String(c.newlyCompletedText ?? ''),
          String(c.obstacles ?? ''),
          String(c.unexpectedActivities ?? ''),
          String(c.notes ?? ''),
          JSON.stringify(c.unfinishedExplanations ?? {})
        );
      }

      const insertReport = this.db.prepare(
        `INSERT INTO ai_reports (id, created_at, date_start, date_end, mode, model, payload)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const r of payload.reports ?? []) {
        if (!r?.id) continue;
        insertReport.run(
          r.id,
          r.createdAt ?? new Date().toISOString(),
          r.dateStart ?? '',
          r.dateEnd ?? '',
          r.mode ?? 'offline',
          r.model ?? null,
          JSON.stringify(r)
        );
      }

      if (payload.settings) {
        const merged: AppSettings = {
          ...DEFAULT_SETTINGS,
          ...payload.settings,
          reminders: {
            ...DEFAULT_SETTINGS.reminders,
            ...(payload.settings.reminders ?? {}),
          },
        };
        this.db
          .prepare(
            `INSERT INTO settings (key, value) VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value`
          )
          .run('app_settings', JSON.stringify(merged));
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  public clearAllData(): void {
    this.createManualBackup();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db.exec('DELETE FROM task_history;');
      this.db.exec('DELETE FROM tasks;');
      this.db.exec('DELETE FROM goals;');
      this.db.exec('DELETE FROM daily_plans;');
      this.db.exec('DELETE FROM check_ins;');
      this.db.exec('DELETE FROM ai_reports;');
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }
}
