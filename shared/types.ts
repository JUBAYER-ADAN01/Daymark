export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'deferred' | 'cancelled';
export type GoalHorizon = 'daily' | 'weekly' | 'monthly' | 'long_term';
export type GoalStatus = 'active' | 'completed' | 'paused' | 'archived';
export type RecurrenceFrequency = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
export type ThemeMode = 'dark' | 'light';
export type ReminderType = 'planning' | 'checkin';

export interface Goal {
  id: string;
  title: string;
  description: string;
  horizon: GoalHorizon;
  category: string;
  priority: Priority;
  status: GoalStatus;
  targetDate: string | null;
  progressManual: number | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TaskHistoryEntry {
  id: string;
  taskId: string;
  eventType:
    | 'created'
    | 'updated'
    | 'completed'
    | 'reopened'
    | 'status_changed'
    | 'moved_day'
    | 'unfinished_note';
  fromValue: string | null;
  toValue: string | null;
  note: string | null;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  scheduledDate: string; // YYYY-MM-DD in local device time
  dueDate: string | null;
  priority: Priority;
  category: string;
  status: TaskStatus;
  sortOrder: number;
  goalId: string | null;
  recurrence: RecurrenceFrequency;
  recurrenceSourceId: string | null;
  unfinishedReason: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  history?: TaskHistoryEntry[];
}

export interface DailyPlan {
  date: string; // YYYY-MM-DD
  focusStatement: string;
  notes: string;
  updatedAt: string;
}

export interface CheckIn {
  id: string;
  date: string; // YYYY-MM-DD
  recordedAt: string; // ISO timestamp
  completedTaskIds: string[];
  unfinishedTaskIds: string[];
  newlyCompletedText: string;
  obstacles: string;
  unexpectedActivities: string;
  notes: string;
  unfinishedExplanations: Record<string, string>; // taskId -> explanation
}

export interface ReminderSettings {
  planningEnabled: boolean;
  planningTime: string; // HH:MM (default 06:00)
  checkinEnabled: boolean;
  checkinTime: string; // HH:MM (default 11:00)
  launchAtStartup: boolean;
}

export interface ReminderState {
  type: ReminderType;
  date: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM
  status: 'pending' | 'delivered' | 'snoozed' | 'dismissed' | 'acknowledged';
  snoozedUntil: string | null;
  isMissed: boolean;
  title: string;
  message: string;
}

export interface AppSettings {
  theme: ThemeMode;
  displayName: string;
  onboardingCompleted: boolean;
  defaultCategories: string[];
  reminders: ReminderSettings;
  aiConsentGranted: boolean;
  lastReminderDelivery: Partial<Record<ReminderType, string>>; // date YYYY-MM-DD
  dismissedReminders: Partial<Record<ReminderType, string>>; // date YYYY-MM-DD
  snoozedReminders: Partial<Record<ReminderType, { date: string; until: string }>>;
}

export interface AIKeyStatus {
  configured: boolean;
  source: 'none' | 'env' | 'local';
  maskedSuffix: string | null;
  storageMechanism: string;
}

export interface ProgressIntelligenceReport {
  id: string;
  createdAt: string;
  dateStart: string;
  dateEnd: string;
  mode: 'gemini' | 'offline';
  model: string | null;
  actualDataSummary: {
    daysWithRecords: number;
    totalEligibleTasks: number;
    completedTasks: number;
    unfinishedTasks: number;
    averageDailyCompletion: number | null;
    checkInCount: number;
    topCategories: Array<{ category: string; completed: number; total: number }>;
    recordedObstacles: string[];
    unfinishedReasons: string[];
  };
  reflection: string;
  wentWell: string[];
  leftUnfinished: string[];
  recurringObstacles: string[];
  patternsAcrossDays: string[];
  improvementSuggestions: string[];
  monthlySummary: string | null;
  tomorrowPriorities: string[];
  disclaimer: string;
}

export interface DailyMetric {
  date: string;
  plannedEligible: number; // excludes cancelled
  completed: number;
  remaining: number;
  deferred: number;
  cancelled: number;
  completionRate: number | null; // null when zero eligible tasks
  hasData: boolean;
  checkInCount: number;
  focusStatement: string;
}

export interface MonthlyMetrics {
  month: string; // YYYY-MM
  previousMonth: string; // YYYY-MM
  days: DailyMetric[];
  daysTracked: number;
  daysInMonth: number;
  totalPlanned: number;
  totalCompleted: number;
  totalUnfinished: number;
  averageDailyCompletion: number | null;
  consistencyRate: number | null; // % of tracked days >= 70% completion
  currentStreak: number;
  bestDay: { date: string; completed: number; total: number; rate: number } | null;
  unfinishedTrend: Array<{ date: string; label: string; unfinished: number; completed: number; planned: number }>;
  comparison: {
    hasPreviousData: boolean;
    prevCompleted: number;
    prevPlanned: number;
    prevAverage: number | null;
    completedDelta: number | null;
    averageDelta: number | null;
  };
}

export interface Milestone {
  id: string;
  title: string;
  description: string;
  thresholdLabel: string;
  achieved: boolean;
  currentValue: number;
  targetValue: number;
}

export interface OverallMetrics {
  dateStart: string | null;
  dateEnd: string | null;
  lifetimeCompleted: number;
  lifetimeEligible: number;
  lifetimeCompletionRate: number | null;
  daysTracked: number;
  dailyAverageCompleted: number | null;
  monthlyAverageCompleted: number | null;
  longestStreak: number;
  currentStreak: number;
  totalGoals: number;
  completedGoals: number;
  goalHistory: Array<{
    id: string;
    title: string;
    horizon: GoalHorizon;
    category: string;
    status: GoalStatus;
    linkedTasksTotal: number;
    linkedTasksCompleted: number;
    completedAt: string | null;
    targetDate: string | null;
  }>;
  categoryBreakdown: Array<{
    category: string;
    total: number;
    completed: number;
    unfinished: number;
    rate: number | null;
  }>;
  historicalSeries: Array<{
    period: string;
    label: string;
    completed: number;
    planned: number;
    rate: number | null;
  }>;
  milestones: Milestone[];
}

export interface WorkspaceSnapshot {
  today: string;
  tasks: Task[];
  goals: Goal[];
  plans: DailyPlan[];
  checkIns: CheckIn[];
  reports: ProgressIntelligenceReport[];
  settings: AppSettings;
  aiKeyStatus: AIKeyStatus;
  platformInfo: PlatformInfo;
  backups: BackupInfo[];
}

export interface PlatformInfo {
  runtime: 'electron' | 'web-preview';
  os: string;
  timezone: string;
  notificationsSupported: boolean;
  backgroundNotificationsSupported: boolean;
  backgroundNotificationsExplanation: string;
  launchAtStartupSupported: boolean;
  databasePath: string;
}

export interface BackupInfo {
  filename: string;
  createdAt: string;
  sizeBytes: number;
}

export type NavSection =
  | 'overview'
  | 'today'
  | 'goals'
  | 'calendar'
  | 'monthly'
  | 'overall'
  | 'intelligence'
  | 'settings';
