import { z } from 'zod';

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format');
const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:MM 24-hour format');

export const prioritySchema = z.enum(['low', 'medium', 'high', 'urgent']);
export const taskStatusSchema = z.enum(['pending', 'in_progress', 'completed', 'deferred', 'cancelled']);
export const goalHorizonSchema = z.enum(['daily', 'weekly', 'monthly', 'long_term']);
export const goalStatusSchema = z.enum(['active', 'completed', 'paused', 'archived']);
export const recurrenceSchema = z.enum(['none', 'daily', 'weekdays', 'weekly', 'monthly']);

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(200),
  description: z.string().max(4000).default(''),
  scheduledDate: localDateSchema,
  dueDate: localDateSchema.nullable().optional().default(null),
  priority: prioritySchema.default('medium'),
  category: z.string().trim().min(1).max(60).default('General'),
  status: taskStatusSchema.default('pending'),
  goalId: z.string().trim().min(1).nullable().optional().default(null),
  recurrence: recurrenceSchema.default('none'),
  unfinishedReason: z.string().max(1000).nullable().optional().default(null),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  scheduledDate: localDateSchema.optional(),
  dueDate: localDateSchema.nullable().optional(),
  priority: prioritySchema.optional(),
  category: z.string().trim().min(1).max(60).optional(),
  status: taskStatusSchema.optional(),
  sortOrder: z.number().int().min(0).max(100000).optional(),
  goalId: z.string().trim().min(1).nullable().optional(),
  recurrence: recurrenceSchema.optional(),
  unfinishedReason: z.string().max(1000).nullable().optional(),
  note: z.string().max(500).optional(),
});

export const reorderTasksSchema = z.object({
  date: localDateSchema,
  orderedIds: z.array(z.string().min(1)).min(1),
});

export const createGoalSchema = z.object({
  title: z.string().trim().min(1, 'Goal title is required').max(200),
  description: z.string().max(4000).default(''),
  horizon: goalHorizonSchema.default('weekly'),
  category: z.string().trim().min(1).max(60).default('General'),
  priority: prioritySchema.default('medium'),
  status: goalStatusSchema.default('active'),
  targetDate: localDateSchema.nullable().optional().default(null),
  progressManual: z.number().int().min(0).max(100).nullable().optional().default(null),
});

export const updateGoalSchema = createGoalSchema.partial();

export const upsertPlanSchema = z.object({
  date: localDateSchema,
  focusStatement: z.string().max(500).default(''),
  notes: z.string().max(4000).default(''),
});

export const createCheckInSchema = z.object({
  date: localDateSchema,
  completedTaskIds: z.array(z.string()).default([]),
  unfinishedTaskIds: z.array(z.string()).default([]),
  newlyCompletedText: z.string().max(3000).default(''),
  obstacles: z.string().max(3000).default(''),
  unexpectedActivities: z.string().max(3000).default(''),
  notes: z.string().max(4000).default(''),
  unfinishedExplanations: z.record(z.string(), z.string().max(1000)).default({}),
});

export const updateSettingsSchema = z.object({
  theme: z.enum(['dark', 'light']).optional(),
  displayName: z.string().trim().max(80).optional(),
  onboardingCompleted: z.boolean().optional(),
  defaultCategories: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  aiConsentGranted: z.boolean().optional(),
  reminders: z
    .object({
      planningEnabled: z.boolean().optional(),
      planningTime: hhmmSchema.optional(),
      checkinEnabled: z.boolean().optional(),
      checkinTime: hhmmSchema.optional(),
      launchAtStartup: z.boolean().optional(),
    })
    .optional(),
  lastReminderDelivery: z.record(z.string(), z.string()).optional(),
  dismissedReminders: z.record(z.string(), z.string()).optional(),
  snoozedReminders: z
    .record(z.string(), z.object({ date: localDateSchema, until: z.string() }))
    .optional(),
});

export const analyzeRequestSchema = z.object({
  dateStart: localDateSchema,
  dateEnd: localDateSchema,
  mode: z.enum(['auto', 'gemini', 'offline']).default('auto'),
  consentConfirmed: z.boolean().default(false),
});

export const saveApiKeySchema = z.object({
  apiKey: z.string().trim().min(10, 'API key looks too short').max(256),
});

export const restoreBackupSchema = z.object({
  tasks: z.array(z.any()),
  goals: z.array(z.any()),
  plans: z.array(z.any()),
  checkIns: z.array(z.any()),
  reports: z.array(z.any()).optional().default([]),
  settings: z.record(z.string(), z.any()).optional(),
});
