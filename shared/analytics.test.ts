import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildOfflineIntelligenceReport,
  calculateCompletionRate,
  computeDailyMetric,
  computeMonthlyMetrics,
  computeOverallMetrics,
} from './analytics';
import {
  addLocalDays,
  formatLocalDate,
  getNextRecurrenceDate,
  shiftMonth,
} from './dates';
import {
  computeNextTrigger,
  computeSnoozeUntil,
  evaluateDueReminders,
} from './scheduler-logic';
import { DaymarkDatabase } from '../electron/services/database';
import type { Task } from './types';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: 'Sample task',
    description: '',
    scheduledDate: '2026-06-10',
    dueDate: null,
    priority: 'medium',
    category: 'Deep Work',
    status: 'pending',
    sortOrder: 0,
    goalId: null,
    recurrence: 'none',
    recurrenceSourceId: null,
    unfinishedReason: null,
    createdAt: '2026-06-10T06:00:00.000Z',
    updatedAt: '2026-06-10T06:00:00.000Z',
    completedAt: null,
    ...overrides,
  };
}

test('calculateCompletionRate handles zero-task days gracefully', () => {
  assert.equal(calculateCompletionRate(0, 0), null);
  assert.equal(calculateCompletionRate(0, 4), 0);
  assert.equal(calculateCompletionRate(3, 4), 75);
  assert.equal(calculateCompletionRate(2, 3), 67);
});

test('daily metrics exclude cancelled tasks from eligible totals', () => {
  const tasks: Task[] = [
    makeTask({ id: '1', status: 'completed' }),
    makeTask({ id: '2', status: 'pending' }),
    makeTask({ id: '3', status: 'cancelled' }),
  ];
  const metric = computeDailyMetric('2026-06-10', tasks, [], []);
  assert.equal(metric.plannedEligible, 2);
  assert.equal(metric.completed, 1);
  assert.equal(metric.remaining, 1);
  assert.equal(metric.cancelled, 1);
  assert.equal(metric.completionRate, 50);
});

test('monthly metrics ignore missing days instead of counting them as zero', () => {
  const tasks: Task[] = [
    makeTask({ id: '1', scheduledDate: '2026-06-02', status: 'completed' }),
    makeTask({ id: '2', scheduledDate: '2026-06-02', status: 'completed' }),
    makeTask({ id: '3', scheduledDate: '2026-06-05', status: 'completed' }),
    makeTask({ id: '4', scheduledDate: '2026-06-05', status: 'pending' }),
  ];
  const monthly = computeMonthlyMetrics('2026-06', tasks, [], [], '2026-06-10');
  assert.equal(monthly.daysTracked, 2);
  assert.equal(monthly.totalPlanned, 4);
  assert.equal(monthly.totalCompleted, 3);
  assert.equal(monthly.averageDailyCompletion, 75); // avg(100%, 50%)
  assert.equal(monthly.comparison.hasPreviousData, false);
  assert.equal(monthly.bestDay?.date, '2026-06-02');
});

test('date helpers handle month boundaries and recurrence schedules accurately', () => {
  assert.equal(addLocalDays('2026-03-07', 2), '2026-03-09');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(getNextRecurrenceDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(getNextRecurrenceDate('2026-06-12', 'weekdays'), '2026-06-15'); // Fri -> Mon
  assert.equal(getNextRecurrenceDate('2026-06-10', 'weekly'), '2026-06-17');
  assert.equal(getNextRecurrenceDate('2026-06-10', 'none'), null);
});

test('scheduler evaluates due, missed, dismissed, and snoozed reminders accurately', () => {
  const settings = {
    planningEnabled: true,
    planningTime: '06:00',
    checkinEnabled: true,
    checkinTime: '11:00',
    launchAtStartup: false,
  };

  const at830 = new Date(2026, 5, 10, 8, 30, 0);
  const due = evaluateDueReminders({
    now: at830,
    settings,
    lastDelivered: {},
    dismissed: {},
    snoozed: {},
  });
  assert.equal(due.length, 1);
  assert.equal(due[0].type, 'planning');
  assert.equal(due[0].isMissed, true);

  const dismissedDue = evaluateDueReminders({
    now: at830,
    settings,
    lastDelivered: {},
    dismissed: { planning: '2026-06-10' },
    snoozed: {},
  });
  assert.equal(dismissedDue.length, 0);

  const snoozeFuture = computeSnoozeUntil(at830, 15);
  const snoozedDue = evaluateDueReminders({
    now: at830,
    settings,
    lastDelivered: { planning: '2026-06-10' },
    dismissed: {},
    snoozed: { planning: { date: '2026-06-10', until: snoozeFuture } },
  });
  assert.equal(snoozedDue.length, 0);

  const afterSnooze = new Date(at830.getTime() + 16 * 60 * 1000);
  const resurfacing = evaluateDueReminders({
    now: afterSnooze,
    settings,
    lastDelivered: { planning: '2026-06-10' },
    dismissed: {},
    snoozed: { planning: { date: '2026-06-10', until: snoozeFuture } },
  });
  assert.equal(resurfacing.length, 1);
  assert.equal(resurfacing[0].type, 'planning');

  const nextPlanning = computeNextTrigger(at830, '06:00');
  assert.equal(formatLocalDate(nextPlanning), '2026-06-11');
  assert.equal(nextPlanning.getHours(), 6);
});

test('SQLite database persists tasks, preserves move history, spawns recurrence, and preserves multiple check-ins', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'daymark-test-'));
  const db = new DaymarkDatabase(tmpDir);
  try {
    const goal = db.createGoal({
      title: 'Ship desktop app',
      description: '',
      horizon: 'monthly',
      category: 'Deep Work',
      priority: 'high',
      status: 'active',
      targetDate: '2026-06-30',
      progressManual: null,
    });

    const task = db.createTask({
      title: 'Morning review',
      description: '',
      scheduledDate: '2026-06-10',
      dueDate: null,
      priority: 'high',
      category: 'Deep Work',
      status: 'pending',
      goalId: goal.id,
      recurrence: 'daily',
      unfinishedReason: null,
    });

    // Move task to next day and verify history kept
    const moved = db.updateTask(task.id, { scheduledDate: '2026-06-11' });
    assert.ok(moved);
    assert.ok(moved.task.history?.some((h) => h.eventType === 'moved_day'));

    // Complete recurring task -> spawns next day instance idempotently
    const completed = db.updateTask(task.id, { status: 'completed' });
    assert.ok(completed?.spawnedNextTask);
    assert.equal(completed.spawnedNextTask?.scheduledDate, '2026-06-12');

    // Reopening and re-completing must NOT duplicate the 2026-06-12 task
    db.updateTask(task.id, { status: 'pending' });
    const recompleted = db.updateTask(task.id, { status: 'completed' });
    assert.equal(recompleted?.spawnedNextTask, null);

    // Multiple check-ins preserved
    db.createCheckIn({
      date: '2026-06-11',
      completedTaskIds: [],
      unfinishedTaskIds: [task.id],
      newlyCompletedText: 'First pass complete',
      obstacles: 'Long call',
      unexpectedActivities: '',
      notes: '',
      unfinishedExplanations: { [task.id]: 'Delayed by call' },
    });
    db.createCheckIn({
      date: '2026-06-11',
      completedTaskIds: [task.id],
      unfinishedTaskIds: [],
      newlyCompletedText: 'Finished afternoon push',
      obstacles: 'Long call',
      unexpectedActivities: '',
      notes: 'Good wrap-up',
      unfinishedExplanations: {},
    });
    assert.equal(db.listCheckIns().filter((c) => c.date === '2026-06-11').length, 2);

    // Overall metrics & offline intelligence trace strictly to stored records
    const overall = computeOverallMetrics(
      db.listTasks(),
      db.listGoals(),
      db.listCheckIns(),
      db.listPlans(),
      '2026-06-12'
    );
    assert.equal(overall.lifetimeCompleted, 1);
    assert.equal(overall.totalGoals, 1);

    const offlineReport = buildOfflineIntelligenceReport(
      '2026-06-10',
      '2026-06-12',
      db.listTasks(),
      db.listCheckIns(),
      db.listPlans(),
      'rep-1'
    );
    assert.equal(offlineReport.mode, 'offline');
    assert.equal(offlineReport.actualDataSummary.checkInCount, 2);
    assert.ok(offlineReport.recurringObstacles.some((o) => o.includes('long call')));

    // Local secrets are excluded from backups/exports
    db.setLocalSecret('gemini_api_key', 'aes:test-secret-never-export');
    const exported = db.exportAllData();
    assert.equal(JSON.stringify(exported).includes('test-secret-never-export'), false);

    // Backup & CSV export work
    const csv = db.exportTasksCsv();
    assert.ok(csv.includes('Morning review'));
    const backup = db.createManualBackup();
    assert.ok(backup.sizeBytes > 0);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
