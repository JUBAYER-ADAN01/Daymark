import { useCallback, useEffect, useState } from 'react';
import { addLocalDays } from '../shared/dates';
import type {
  Goal,
  NavSection,
  ReminderState,
  ReminderType,
  Task,
  WorkspaceSnapshot,
} from '../shared/types';
import { api, type CreateGoalInput, type CreateTaskInput, type UpdateGoalInput, type UpdateTaskInput } from './api/client';
import { ConfirmDialog } from './components/ConfirmDialog';
import { GoalModal } from './components/GoalModal';
import { OnboardingModal } from './components/OnboardingModal';
import { ReminderBanner } from './components/ReminderBanner';
import { Sidebar } from './components/Sidebar';
import { TaskModal } from './components/TaskModal';
import { ToastStack, type ToastItem } from './components/ToastStack';
import { TopBar } from './components/TopBar';
import { CalendarView } from './views/CalendarView';
import { GoalsView } from './views/GoalsView';
import { IntelligenceView } from './views/IntelligenceView';
import { MonthlyView } from './views/MonthlyView';
import { OverallView } from './views/OverallView';
import { OverviewView } from './views/OverviewView';
import { SettingsView } from './views/SettingsView';
import { TodayView } from './views/TodayView';

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dueReminders, setDueReminders] = useState<ReminderState[]>([]);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskModalDate, setTaskModalDate] = useState<string>('');
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

  const [pendingDeleteTask, setPendingDeleteTask] = useState<Task | null>(null);
  const [pendingDeleteGoal, setPendingDeleteGoal] = useState<Goal | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const skipOnboarding =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'neutral') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const snap = await api.getWorkspace();
      setWorkspace(snap);
      setSelectedDate((prev) => prev || snap.today);
      setLoadError(null);
      return snap;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load local database.');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshReminders = useCallback(async () => {
    try {
      const due = await api.getDueReminders();
      setDueReminders(due);
    } catch {
      // Ignore transient reminder poll failure
    }
  }, []);

  useEffect(() => {
    refreshWorkspace().then(() => refreshReminders());
    const interval = setInterval(refreshReminders, 30_000);
    return () => clearInterval(interval);
  }, [refreshWorkspace, refreshReminders]);

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const theme = workspace?.settings.theme ?? 'dark';
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [workspace?.settings.theme]);

  // Electron notification click navigation
  useEffect(() => {
    return api.onNavigateFromNotification((view) => {
      if (view === 'today') setActiveNav('today');
    });
  }, []);

  // Keyboard shortcuts: Cmd/Ctrl+K quick add, 1..8 switch views? Keep restrained: Cmd/Ctrl+K & Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (workspace) {
          setEditingTask(null);
          setTaskModalDate(selectedDate || workspace.today);
          setTaskModalOpen(true);
        }
      } else if (e.key === 'Escape') {
        setTaskModalOpen(false);
        setGoalModalOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspace, selectedDate]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas text-ink">
        <div className="text-center">
          <p className="font-serif text-xl text-ink">DAYMARK</p>
          <p className="mt-2 text-xs text-subtle">Opening local SQLite workspace...</p>
        </div>
      </div>
    );
  }

  if (loadError || !workspace) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas p-6 text-ink">
        <div className="max-w-md rounded-2xl border border-line bg-surface p-7 text-center">
          <h1 className="font-serif text-xl text-ink">Could not open workspace</h1>
          <p className="mt-2 text-sm text-muted">{loadError ?? 'Database unavailable.'}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              refreshWorkspace();
            }}
            className="mt-5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const todayEligible = workspace.tasks.filter(
    (t) => t.scheduledDate === workspace.today && t.status !== 'cancelled'
  );
  const todayCompleted = todayEligible.filter((t) => t.status === 'completed').length;

  const openQuickAdd = (date?: string) => {
    setEditingTask(null);
    setTaskModalDate(date ?? (selectedDate || workspace.today));
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (payload: {
    id?: string;
    create?: CreateTaskInput;
    update?: UpdateTaskInput;
  }) => {
    if (payload.id && payload.update) {
      const res = await api.updateTask(payload.id, payload.update);
      if (res.spawnedNextTask) {
        pushToast(`Next recurring task scheduled for ${res.spawnedNextTask.scheduledDate}.`, 'ok');
      } else {
        pushToast('Task updated.', 'ok');
      }
    } else if (payload.create) {
      await api.createTask(payload.create);
      pushToast('Task added.', 'ok');
    }
    await refreshWorkspace();
  };

  const handleQuickCreateTask = async (title: string, date: string) => {
    await api.createTask({
      title,
      scheduledDate: date,
      category: workspace.settings.defaultCategories[0] ?? 'General',
      priority: 'medium',
      status: 'pending',
    });
    pushToast('Task added.', 'ok');
    await refreshWorkspace();
  };

  const handleToggleTaskComplete = async (task: Task) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    const res = await api.updateTask(task.id, { status: nextStatus });
    if (res.spawnedNextTask) {
      pushToast(`Completed. Next recurrence created for ${res.spawnedNextTask.scheduledDate}.`, 'ok');
    }
    await refreshWorkspace();
  };

  const handleMoveTaskTomorrow = async (task: Task) => {
    const nextDate = addLocalDays(task.scheduledDate, 1);
    await api.updateTask(task.id, {
      scheduledDate: nextDate,
      note: `Moved from ${task.scheduledDate} to ${nextDate}`,
    });
    pushToast(`Moved to ${nextDate} (history preserved).`, 'ok');
    await refreshWorkspace();
  };

  const handleReorderTasks = async (date: string, orderedIds: string[]) => {
    await api.reorderTasks(date, orderedIds);
    await refreshWorkspace();
  };

  const handleSaveGoal = async (payload: {
    id?: string;
    create?: CreateGoalInput;
    update?: UpdateGoalInput;
  }) => {
    if (payload.id && payload.update) {
      await api.updateGoal(payload.id, payload.update);
      pushToast('Goal updated.', 'ok');
    } else if (payload.create) {
      await api.createGoal(payload.create);
      pushToast('Goal created.', 'ok');
    }
    await refreshWorkspace();
  };

  const handleToggleGoalComplete = async (goal: Goal) => {
    const nextStatus = goal.status === 'completed' ? 'active' : 'completed';
    await api.updateGoal(goal.id, { status: nextStatus });
    await refreshWorkspace();
  };

  const handleSavePlan = async (date: string, focusStatement: string, notes: string) => {
    await api.upsertPlan({ date, focusStatement, notes });
    pushToast('Daily focus saved.', 'ok');
    await refreshWorkspace();
  };

  const handleCreateCheckIn = async (payload: Parameters<typeof api.createCheckIn>[0]) => {
    await api.createCheckIn(payload);
    pushToast('Check-in saved. Earlier entries preserved.', 'ok');
    await refreshWorkspace();
  };

  const handleUpdateSettings = async (patch: Parameters<typeof api.updateSettings>[0]) => {
    await api.updateSettings(patch);
    await refreshWorkspace();
    await refreshReminders();
    pushToast('Settings saved.', 'ok');
  };

  const handleToggleTheme = async () => {
    const next = workspace.settings.theme === 'dark' ? 'light' : 'dark';
    await api.updateSettings({ theme: next });
    await refreshWorkspace();
  };

  const handleDismissReminder = async (type: ReminderType) => {
    await api.dismissReminder(type, workspace.today);
    await refreshReminders();
    await refreshWorkspace();
  };

  const handleSnoozeReminder = async (type: ReminderType) => {
    await api.snoozeReminder(type, workspace.today, 15);
    pushToast('Reminder snoozed for 15 minutes.', 'neutral');
    await refreshReminders();
    await refreshWorkspace();
  };

  const handleOpenReminderTarget = async (type: ReminderType) => {
    setSelectedDate(workspace.today);
    setActiveNav('today');
    await api.dismissReminder(type, workspace.today);
    await refreshReminders();
  };

  const handleOnboardingComplete = async (config: {
    displayName: string;
    theme: 'dark' | 'light';
    planningTime: string;
    checkinTime: string;
    planningEnabled: boolean;
    checkinEnabled: boolean;
  }) => {
    await api.updateSettings({
      displayName: config.displayName,
      theme: config.theme,
      onboardingCompleted: true,
      reminders: {
        ...workspace.settings.reminders,
        planningTime: config.planningTime,
        checkinTime: config.checkinTime,
        planningEnabled: config.planningEnabled,
        checkinEnabled: config.checkinEnabled,
      },
    });
    await refreshWorkspace();
    await refreshReminders();
  };

  return (
    <div className="flex h-full overflow-hidden bg-canvas text-ink">
      <Sidebar
        active={activeNav}
        onSelect={setActiveNav}
        theme={workspace.settings.theme}
        onToggleTheme={handleToggleTheme}
        todayCompleted={todayCompleted}
        todayTotal={todayEligible.length}
        dueReminderCount={dueReminders.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          active={activeNav}
          today={workspace.today}
          dueReminders={dueReminders}
          onQuickAdd={() => openQuickAdd(activeNav === 'today' ? selectedDate : workspace.today)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenReminderTarget={handleOpenReminderTarget}
          onDismissReminder={handleDismissReminder}
          onSnoozeReminder={handleSnoozeReminder}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-7 sm:py-7">
          <div className="mx-auto max-w-[1240px]">
            <ReminderBanner
              reminders={dueReminders}
              onOpen={handleOpenReminderTarget}
              onSnooze={handleSnoozeReminder}
              onDismiss={handleDismissReminder}
            />

            {activeNav === 'overview' && (
              <OverviewView
                today={workspace.today}
                displayName={workspace.settings.displayName}
                tasks={workspace.tasks}
                goals={workspace.goals}
                plans={workspace.plans}
                checkIns={workspace.checkIns}
                onToggleTaskComplete={handleToggleTaskComplete}
                onEditTask={(t) => {
                  setEditingTask(t);
                  setTaskModalDate(t.scheduledDate);
                  setTaskModalOpen(true);
                }}
                onQuickAdd={() => openQuickAdd(workspace.today)}
                onNavigate={setActiveNav}
              />
            )}

            {activeNav === 'today' && (
              <TodayView
                selectedDate={selectedDate || workspace.today}
                today={workspace.today}
                tasks={workspace.tasks}
                goals={workspace.goals}
                plans={workspace.plans}
                checkIns={workspace.checkIns}
                onChangeDate={setSelectedDate}
                onSavePlan={handleSavePlan}
                onQuickCreateTask={handleQuickCreateTask}
                onOpenNewTask={(date) => openQuickAdd(date)}
                onEditTask={(t) => {
                  setEditingTask(t);
                  setTaskModalDate(t.scheduledDate);
                  setTaskModalOpen(true);
                }}
                onToggleComplete={handleToggleTaskComplete}
                onMoveTaskTomorrow={handleMoveTaskTomorrow}
                onReorderTasks={handleReorderTasks}
                onDeleteTask={setPendingDeleteTask}
                onCreateCheckIn={handleCreateCheckIn}
              />
            )}

            {activeNav === 'goals' && (
              <GoalsView
                goals={workspace.goals}
                tasks={workspace.tasks}
                onNewGoal={() => {
                  setEditingGoal(null);
                  setGoalModalOpen(true);
                }}
                onEditGoal={(g) => {
                  setEditingGoal(g);
                  setGoalModalOpen(true);
                }}
                onToggleGoalComplete={handleToggleGoalComplete}
                onDeleteGoal={setPendingDeleteGoal}
                onNewTask={() => openQuickAdd(workspace.today)}
                onEditTask={(t) => {
                  setEditingTask(t);
                  setTaskModalDate(t.scheduledDate);
                  setTaskModalOpen(true);
                }}
                onToggleTaskComplete={handleToggleTaskComplete}
                onMoveTaskTomorrow={handleMoveTaskTomorrow}
                onDeleteTask={setPendingDeleteTask}
              />
            )}

            {activeNav === 'calendar' && (
              <CalendarView
                today={workspace.today}
                tasks={workspace.tasks}
                plans={workspace.plans}
                checkIns={workspace.checkIns}
                onOpenDayInToday={(date) => {
                  setSelectedDate(date);
                  setActiveNav('today');
                }}
                onAddTaskForDate={(date) => openQuickAdd(date)}
              />
            )}

            {activeNav === 'monthly' && (
              <MonthlyView
                today={workspace.today}
                tasks={workspace.tasks}
                plans={workspace.plans}
                checkIns={workspace.checkIns}
                onOpenDay={(date) => {
                  setSelectedDate(date);
                  setActiveNav('today');
                }}
              />
            )}

            {activeNav === 'overall' && (
              <OverallView
                today={workspace.today}
                tasks={workspace.tasks}
                goals={workspace.goals}
                plans={workspace.plans}
                checkIns={workspace.checkIns}
                onOpenToday={() => setActiveNav('today')}
              />
            )}

            {activeNav === 'intelligence' && (
              <IntelligenceView
                today={workspace.today}
                tasks={workspace.tasks}
                plans={workspace.plans}
                checkIns={workspace.checkIns}
                reports={workspace.reports}
                aiKeyStatus={workspace.aiKeyStatus}
                onRunAnalysis={async (request) => {
                  const res = await api.runAnalysis(request);
                  await refreshWorkspace();
                  return res;
                }}
                onGoToSettings={() => setActiveNav('settings')}
              />
            )}

            {activeNav === 'settings' && (
              <SettingsView
                settings={workspace.settings}
                aiKeyStatus={workspace.aiKeyStatus}
                platformInfo={workspace.platformInfo}
                backups={workspace.backups}
                onUpdateSettings={handleUpdateSettings}
                onTestNotification={api.sendTestNotification}
                onSaveApiKey={async (key) => {
                  await api.saveApiKey(key);
                  await refreshWorkspace();
                  pushToast('Gemini API key saved locally (encrypted).', 'ok');
                }}
                onClearApiKey={async () => {
                  await api.clearApiKey();
                  await refreshWorkspace();
                  pushToast('Local Gemini API key removed.', 'neutral');
                }}
                onCreateBackup={async () => {
                  await api.createBackup();
                  await refreshWorkspace();
                  pushToast('Manual backup created.', 'ok');
                }}
                onRestoreBackupFile={async (filename) => {
                  await api.restoreBackupFile(filename);
                  await refreshWorkspace();
                  pushToast('Backup restored.', 'ok');
                }}
                onRestoreBackupUpload={async (payload) => {
                  await api.restoreBackupPayload(payload);
                  await refreshWorkspace();
                  pushToast('Workspace restored from JSON file.', 'ok');
                }}
                onExportJson={async () => {
                  const res = await api.exportJson();
                  pushToast(res.message, res.ok ? 'ok' : 'neutral');
                }}
                onExportCsv={async () => {
                  const res = await api.exportCsv();
                  pushToast(res.message, res.ok ? 'ok' : 'neutral');
                }}
                onClearAllData={async () => {
                  await api.clearAllData();
                  await refreshWorkspace();
                  pushToast('Workspace cleared. A safety backup was saved.', 'neutral');
                }}
              />
            )}
          </div>
        </main>
      </div>

      <TaskModal
        open={taskModalOpen}
        defaultDate={taskModalDate || workspace.today}
        categories={workspace.settings.defaultCategories}
        goals={workspace.goals}
        editingTask={editingTask}
        onSave={handleSaveTask}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
      />

      <GoalModal
        open={goalModalOpen}
        categories={workspace.settings.defaultCategories}
        editingGoal={editingGoal}
        onSave={handleSaveGoal}
        onClose={() => {
          setGoalModalOpen(false);
          setEditingGoal(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteTask)}
        title="Delete this task?"
        description={`"${pendingDeleteTask?.title ?? ''}" and its task history will be removed. To keep historical records while excluding it from completion %, set status to Cancelled instead.`}
        confirmLabel="Delete task"
        danger
        onConfirm={async () => {
          if (pendingDeleteTask) {
            await api.deleteTask(pendingDeleteTask.id);
            pushToast('Task deleted.', 'neutral');
            await refreshWorkspace();
          }
          setPendingDeleteTask(null);
        }}
        onCancel={() => setPendingDeleteTask(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteGoal)}
        title="Delete this goal?"
        description={`"${pendingDeleteGoal?.title ?? ''}" will be removed. Linked daily tasks will be kept intact with no linked goal.`}
        confirmLabel="Delete goal"
        danger
        onConfirm={async () => {
          if (pendingDeleteGoal) {
            await api.deleteGoal(pendingDeleteGoal.id);
            pushToast('Goal deleted.', 'neutral');
            await refreshWorkspace();
          }
          setPendingDeleteGoal(null);
        }}
        onCancel={() => setPendingDeleteGoal(null)}
      />

      <OnboardingModal
        open={!workspace.settings.onboardingCompleted && !skipOnboarding}
        initialTheme={workspace.settings.theme}
        initialPlanningTime={workspace.settings.reminders.planningTime}
        initialCheckinTime={workspace.settings.reminders.checkinTime}
        onComplete={handleOnboardingComplete}
      />

      <ToastStack
        items={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
