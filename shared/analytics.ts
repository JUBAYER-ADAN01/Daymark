import { addLocalDays, getDaysInMonth, getShortDate, shiftMonth } from './dates';
import type {
  CheckIn,
  DailyMetric,
  DailyPlan,
  Goal,
  Milestone,
  MonthlyMetrics,
  OverallMetrics,
  ProgressIntelligenceReport,
  Task,
} from './types';

/**
 * Pure deterministic analytics calculations.
 * Every single metric traces strictly to stored Task, Goal, DailyPlan, and CheckIn records.
 * Cancelled tasks are excluded from eligible totals. Zero-task days yield completionRate = null
 * (never counted as 0% productivity).
 */

export function isEligibleTask(task: Task): boolean {
  return task.status !== 'cancelled';
}

export function calculateCompletionRate(completed: number, eligibleTotal: number): number | null {
  if (eligibleTotal <= 0) return null;
  return Math.round((completed / eligibleTotal) * 100);
}

export function computeDailyMetric(
  date: string,
  tasks: Task[],
  checkIns: CheckIn[],
  plans: DailyPlan[]
): DailyMetric {
  const dayTasks = tasks.filter((t) => t.scheduledDate === date);
  const eligible = dayTasks.filter(isEligibleTask);
  const completed = eligible.filter((t) => t.status === 'completed').length;
  const deferred = eligible.filter((t) => t.status === 'deferred').length;
  const cancelled = dayTasks.filter((t) => t.status === 'cancelled').length;
  const remaining = eligible.length - completed;
  const dayCheckIns = checkIns.filter((c) => c.date === date);
  const plan = plans.find((p) => p.date === date);

  return {
    date,
    plannedEligible: eligible.length,
    completed,
    remaining,
    deferred,
    cancelled,
    completionRate: calculateCompletionRate(completed, eligible.length),
    hasData: eligible.length > 0 || dayCheckIns.length > 0 || Boolean(plan?.focusStatement?.trim()),
    checkInCount: dayCheckIns.length,
    focusStatement: plan?.focusStatement ?? '',
  };
}

export function computeCurrentStreak(dailyMetrics: DailyMetric[], upToDate: string): number {
  const eligibleByDate = new Map(
    dailyMetrics.filter((d) => d.plannedEligible > 0).map((d) => [d.date, d])
  );

  let streak = 0;
  let cursor = upToDate;

  // If today has no tasks yet or isn't finished yet, allow checking starting from yesterday
  const todayMetric = eligibleByDate.get(cursor);
  if (!todayMetric || todayMetric.completed === 0) {
    cursor = addLocalDays(cursor, -1);
  }

  for (let i = 0; i < 3650; i++) {
    const metric = eligibleByDate.get(cursor);
    if (!metric || metric.completed === 0) break;
    streak += 1;
    cursor = addLocalDays(cursor, -1);
  }
  return streak;
}

export function computeLongestStreak(dailyMetrics: DailyMetric[]): number {
  const activeDates = dailyMetrics
    .filter((d) => d.plannedEligible > 0 && d.completed > 0)
    .map((d) => d.date)
    .sort();

  if (activeDates.length === 0) return 0;

  let best = 1;
  let current = 1;
  for (let i = 1; i < activeDates.length; i++) {
    if (addLocalDays(activeDates[i - 1], 1) === activeDates[i]) {
      current += 1;
      if (current > best) best = current;
    } else if (activeDates[i] !== activeDates[i - 1]) {
      current = 1;
    }
  }
  return best;
}

export function computeMonthlyMetrics(
  month: string,
  tasks: Task[],
  checkIns: CheckIn[],
  plans: DailyPlan[],
  today: string
): MonthlyMetrics {
  const daysList = getDaysInMonth(month);
  const days = daysList.map((date) => computeDailyMetric(date, tasks, checkIns, plans));

  const trackedWithTasks = days.filter((d) => d.plannedEligible > 0);
  const totalPlanned = trackedWithTasks.reduce((sum, d) => sum + d.plannedEligible, 0);
  const totalCompleted = trackedWithTasks.reduce((sum, d) => sum + d.completed, 0);
  const totalUnfinished = Math.max(0, totalPlanned - totalCompleted);

  const averageDailyCompletion =
    trackedWithTasks.length > 0
      ? Math.round(
          trackedWithTasks.reduce((sum, d) => sum + (d.completionRate ?? 0), 0) /
            trackedWithTasks.length
        )
      : null;

  const consistentDays = trackedWithTasks.filter((d) => (d.completionRate ?? 0) >= 70).length;
  const consistencyRate =
    trackedWithTasks.length > 0
      ? Math.round((consistentDays / trackedWithTasks.length) * 100)
      : null;

  let bestDay: MonthlyMetrics['bestDay'] = null;
  for (const d of trackedWithTasks) {
    const rate = d.completionRate ?? 0;
    if (
      !bestDay ||
      rate > bestDay.rate ||
      (rate === bestDay.rate && d.completed > bestDay.completed)
    ) {
      bestDay = { date: d.date, completed: d.completed, total: d.plannedEligible, rate };
    }
  }

  const prevMonth = shiftMonth(month, -1);
  const prevDays = getDaysInMonth(prevMonth).map((date) =>
    computeDailyMetric(date, tasks, checkIns, plans)
  );
  const prevTracked = prevDays.filter((d) => d.plannedEligible > 0);
  const prevPlanned = prevTracked.reduce((sum, d) => sum + d.plannedEligible, 0);
  const prevCompleted = prevTracked.reduce((sum, d) => sum + d.completed, 0);
  const prevAverage =
    prevTracked.length > 0
      ? Math.round(
          prevTracked.reduce((sum, d) => sum + (d.completionRate ?? 0), 0) / prevTracked.length
        )
      : null;

  const unfinishedTrend = days
    .filter((d) => d.date <= today || d.plannedEligible > 0)
    .map((d) => ({
      date: d.date,
      label: d.date.slice(8),
      unfinished: d.remaining,
      completed: d.completed,
      planned: d.plannedEligible,
    }));

  // Compute current streak across all tasks (not just this month)
  const allDates = new Set(tasks.map((t) => t.scheduledDate));
  const allMetrics = Array.from(allDates).map((date) =>
    computeDailyMetric(date, tasks, checkIns, plans)
  );

  return {
    month,
    previousMonth: prevMonth,
    days,
    daysTracked: trackedWithTasks.length,
    daysInMonth: daysList.length,
    totalPlanned,
    totalCompleted,
    totalUnfinished,
    averageDailyCompletion,
    consistencyRate,
    currentStreak: computeCurrentStreak(allMetrics, today),
    bestDay,
    unfinishedTrend,
    comparison: {
      hasPreviousData: prevTracked.length > 0,
      prevCompleted,
      prevPlanned,
      prevAverage,
      completedDelta: prevTracked.length > 0 ? totalCompleted - prevCompleted : null,
      averageDelta:
        prevAverage !== null && averageDailyCompletion !== null
          ? averageDailyCompletion - prevAverage
          : null,
    },
  };
}

export function computeOverallMetrics(
  tasks: Task[],
  goals: Goal[],
  checkIns: CheckIn[],
  plans: DailyPlan[],
  today: string,
  dateStart: string | null = null,
  dateEnd: string | null = null
): OverallMetrics {
  const filteredTasks = tasks.filter((t) => {
    if (dateStart && t.scheduledDate < dateStart) return false;
    if (dateEnd && t.scheduledDate > dateEnd) return false;
    return true;
  });

  const eligible = filteredTasks.filter(isEligibleTask);
  const completed = eligible.filter((t) => t.status === 'completed').length;

  const dateSet = new Set<string>();
  for (const t of eligible) dateSet.add(t.scheduledDate);
  const sortedDates = Array.from(dateSet).sort();

  const dailyMetrics = sortedDates.map((d) =>
    computeDailyMetric(d, filteredTasks, checkIns, plans)
  );

  const monthSet = new Set(sortedDates.map((d) => d.slice(0, 7)));
  const dailyAverageCompleted =
    sortedDates.length > 0 ? Number((completed / sortedDates.length).toFixed(1)) : null;
  const monthlyAverageCompleted =
    monthSet.size > 0 ? Number((completed / monthSet.size).toFixed(1)) : null;

  const categoryMap = new Map<string, { total: number; completed: number }>();
  for (const t of eligible) {
    const cat = t.category.trim() || 'General';
    const curr = categoryMap.get(cat) ?? { total: 0, completed: 0 };
    curr.total += 1;
    if (t.status === 'completed') curr.completed += 1;
    categoryMap.set(cat, curr);
  }

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, counts]) => ({
      category,
      total: counts.total,
      completed: counts.completed,
      unfinished: counts.total - counts.completed,
      rate: calculateCompletionRate(counts.completed, counts.total),
    }))
    .sort((a, b) => b.total - a.total);

  // Build historical monthly series (or daily series if <= 31 days span)
  const useDaily = sortedDates.length > 0 && monthSet.size <= 1;
  const historicalSeries = useDaily
    ? dailyMetrics.map((d) => ({
        period: d.date,
        label: getShortDate(d.date),
        completed: d.completed,
        planned: d.plannedEligible,
        rate: d.completionRate,
      }))
    : Array.from(monthSet)
        .sort()
        .map((m) => {
          const mTasks = eligible.filter((t) => t.scheduledDate.startsWith(m));
          const mDone = mTasks.filter((t) => t.status === 'completed').length;
          return {
            period: m,
            label: m,
            completed: mDone,
            planned: mTasks.length,
            rate: calculateCompletionRate(mDone, mTasks.length),
          };
        });

  const allTimeEligible = tasks.filter(isEligibleTask);
  const allTimeCompleted = allTimeEligible.filter((t) => t.status === 'completed').length;
  const allTimeDates = Array.from(new Set(allTimeEligible.map((t) => t.scheduledDate))).sort();
  const allTimeDailyMetrics = allTimeDates.map((d) =>
    computeDailyMetric(d, allTimeEligible, checkIns, plans)
  );
  const longestStreak = computeLongestStreak(dailyMetrics);
  const currentStreak = computeCurrentStreak(allTimeDailyMetrics, today);
  const completedGoalsCount = goals.filter((g) => g.status === 'completed').length;
  const checkInDaysCount = new Set(checkIns.map((c) => c.date)).size;

  const milestones: Milestone[] = [
    {
      id: 'first-task',
      title: 'First Step',
      description: 'Complete your first recorded task.',
      thresholdLabel: '1 task',
      achieved: allTimeCompleted >= 1,
      currentValue: allTimeCompleted,
      targetValue: 1,
    },
    {
      id: 'ten-tasks',
      title: 'Steady Momentum',
      description: 'Complete 10 eligible tasks across your workspace.',
      thresholdLabel: '10 tasks',
      achieved: allTimeCompleted >= 10,
      currentValue: allTimeCompleted,
      targetValue: 10,
    },
    {
      id: 'fifty-tasks',
      title: 'Consistent Finisher',
      description: 'Complete 50 eligible tasks backed by saved history.',
      thresholdLabel: '50 tasks',
      achieved: allTimeCompleted >= 50,
      currentValue: allTimeCompleted,
      targetValue: 50,
    },
    {
      id: 'streak-7',
      title: 'Seven-Day Rhythm',
      description: 'Complete at least one task on 7 consecutive days.',
      thresholdLabel: '7-day streak',
      achieved: computeLongestStreak(allTimeDailyMetrics) >= 7,
      currentValue: computeLongestStreak(allTimeDailyMetrics),
      targetValue: 7,
    },
    {
      id: 'checkin-5',
      title: 'Honest Reflector',
      description: 'Record progress check-ins across 5 separate days.',
      thresholdLabel: '5 days',
      achieved: checkInDaysCount >= 5,
      currentValue: checkInDaysCount,
      targetValue: 5,
    },
    {
      id: 'goal-1',
      title: 'Goal Reached',
      description: 'Mark a weekly, monthly, or long-term goal complete.',
      thresholdLabel: '1 goal',
      achieved: completedGoalsCount >= 1,
      currentValue: completedGoalsCount,
      targetValue: 1,
    },
  ];

  const goalHistory = goals.map((g) => {
    const linked = tasks.filter((t) => t.goalId === g.id && isEligibleTask(t));
    return {
      id: g.id,
      title: g.title,
      horizon: g.horizon,
      category: g.category,
      status: g.status,
      linkedTasksTotal: linked.length,
      linkedTasksCompleted: linked.filter((t) => t.status === 'completed').length,
      completedAt: g.completedAt,
      targetDate: g.targetDate,
    };
  });

  return {
    dateStart,
    dateEnd,
    lifetimeCompleted: completed,
    lifetimeEligible: eligible.length,
    lifetimeCompletionRate: calculateCompletionRate(completed, eligible.length),
    daysTracked: sortedDates.length,
    dailyAverageCompleted,
    monthlyAverageCompleted,
    longestStreak,
    currentStreak,
    totalGoals: goals.length,
    completedGoals: completedGoalsCount,
    goalHistory,
    categoryBreakdown,
    historicalSeries,
    milestones,
  };
}

/**
 * Deterministic local offline analyst for Progress Intelligence.
 * Produces structured, honest, non-judgmental analysis strictly from stored records.
 */
export function buildOfflineIntelligenceReport(
  dateStart: string,
  dateEnd: string,
  tasks: Task[],
  checkIns: CheckIn[],
  plans: DailyPlan[],
  id: string
): ProgressIntelligenceReport {
  const rangeTasks = tasks.filter(
    (t) => t.scheduledDate >= dateStart && t.scheduledDate <= dateEnd && isEligibleTask(t)
  );
  const rangeCheckIns = checkIns.filter((c) => c.date >= dateStart && c.date <= dateEnd);
  const rangePlans = plans.filter((p) => p.date >= dateStart && p.date <= dateEnd);

  const completed = rangeTasks.filter((t) => t.status === 'completed');
  const unfinished = rangeTasks.filter((t) => t.status !== 'completed');

  const dateSet = new Set(rangeTasks.map((t) => t.scheduledDate));
  const dailyRates = Array.from(dateSet)
    .map((d) => computeDailyMetric(d, rangeTasks, rangeCheckIns, rangePlans).completionRate)
    .filter((r): r is number => r !== null);

  const averageDailyCompletion =
    dailyRates.length > 0
      ? Math.round(dailyRates.reduce((a, b) => a + b, 0) / dailyRates.length)
      : null;

  const categoryCounts = new Map<string, { completed: number; total: number }>();
  for (const t of rangeTasks) {
    const cat = t.category.trim() || 'General';
    const curr = categoryCounts.get(cat) ?? { completed: 0, total: 0 };
    curr.total += 1;
    if (t.status === 'completed') curr.completed += 1;
    categoryCounts.set(cat, curr);
  }
  const topCategories = Array.from(categoryCounts.entries())
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const recordedObstacles = rangeCheckIns
    .map((c) => c.obstacles.trim())
    .filter(Boolean);

  const unfinishedReasons = [
    ...rangeTasks.map((t) => t.unfinishedReason?.trim() ?? '').filter(Boolean),
    ...rangeCheckIns.flatMap((c) =>
      Object.values(c.unfinishedExplanations || {})
        .map((v) => v.trim())
        .filter(Boolean)
    ),
  ];

  // Extract repeated keywords from obstacles (simple deterministic frequency count)
  const obstacleCounts = new Map<string, number>();
  for (const text of [...recordedObstacles, ...unfinishedReasons]) {
    const norm = text.toLowerCase();
    obstacleCounts.set(norm, (obstacleCounts.get(norm) ?? 0) + 1);
  }
  const recurringObstacles = Array.from(obstacleCounts.entries())
    .filter(([, count]) => count >= 2)
    .map(([text, count]) => `"${text}" appeared ${count} times across your notes.`)
    .slice(0, 4);

  if (recurringObstacles.length === 0 && recordedObstacles.length > 0) {
    recurringObstacles.push(
      `No single obstacle repeated verbatim; ${recordedObstacles.length} distinct friction note${recordedObstacles.length === 1 ? '' : 's'} recorded.`
    );
  }

  const wentWell: string[] = [];
  if (completed.length > 0) {
    wentWell.push(
      `Completed ${completed.length} of ${rangeTasks.length} eligible tasks (${calculateCompletionRate(completed.length, rangeTasks.length)}%).`
    );
  }
  const bestCategory = topCategories
    .filter((c) => c.completed > 0)
    .sort((a, b) => b.completed / b.total - a.completed / a.total)[0];
  if (bestCategory) {
    wentWell.push(
      `Strongest follow-through was in ${bestCategory.category} (${bestCategory.completed}/${bestCategory.total} completed).`
    );
  }
  if (rangeCheckIns.length > 0) {
    wentWell.push(
      `Logged ${rangeCheckIns.length} progress check-in${rangeCheckIns.length === 1 ? '' : 's'} to keep your record accurate.`
    );
  }

  const leftUnfinished = unfinished.slice(0, 6).map((t) => {
    const reason = t.unfinishedReason ? ` — Note: ${t.unfinishedReason}` : '';
    return `${t.title} (${t.scheduledDate}, ${t.priority} priority)${reason}`;
  });

  const patternsAcrossDays: string[] = [];
  if (dateSet.size === 0) {
    patternsAcrossDays.push(
      'Not enough planned tasks in this date range to identify multi-day trends yet.'
    );
  } else if (dateSet.size < 3) {
    patternsAcrossDays.push(
      `Only ${dateSet.size} active day${dateSet.size === 1 ? '' : 's'} recorded in this window; multi-day patterns become clearer after 3+ tracked days.`
    );
  } else {
    const highLoadDays = Array.from(dateSet).filter(
      (d) => rangeTasks.filter((t) => t.scheduledDate === d).length >= 6
    );
    const lightLoadDays = Array.from(dateSet).filter(
      (d) => rangeTasks.filter((t) => t.scheduledDate === d).length <= 3
    );
    if (highLoadDays.length > 0 && lightLoadDays.length > 0) {
      const avgHigh = Math.round(
        highLoadDays.reduce(
          (s, d) => s + (computeDailyMetric(d, rangeTasks, rangeCheckIns, rangePlans).completionRate ?? 0),
          0
        ) / highLoadDays.length
      );
      const avgLight = Math.round(
        lightLoadDays.reduce(
          (s, d) => s + (computeDailyMetric(d, rangeTasks, rangeCheckIns, rangePlans).completionRate ?? 0),
          0
        ) / lightLoadDays.length
      );
      patternsAcrossDays.push(
        `Days with 1–3 tasks averaged ${avgLight}% completion vs. ${avgHigh}% on days with 6+ tasks.`
      );
    }
    patternsAcrossDays.push(
      `Tracked ${dateSet.size} active day${dateSet.size === 1 ? '' : 's'} with an average daily completion rate of ${averageDailyCompletion ?? 0}%.`
    );
  }

  const improvementSuggestions: string[] = [];
  if (unfinished.length > completed.length && rangeTasks.length >= 4) {
    improvementSuggestions.push(
      'Try setting 2–3 essential tasks at 6:00 AM and placing the rest in a backlog until those finish.'
    );
  }
  if (unfinished.some((t) => !t.unfinishedReason)) {
    improvementSuggestions.push(
      'When leaving a task unfinished during the 11:00 AM check-in, jot a brief reason to reveal recurring friction.'
    );
  }
  if (rangeCheckIns.length === 0 && rangeTasks.length > 0) {
    improvementSuggestions.push(
      'Add a midday check-in to record unexpected work and update priorities before the afternoon slips away.'
    );
  }
  if (improvementSuggestions.length === 0 && rangeTasks.length > 0) {
    improvementSuggestions.push(
      'Maintain your current task scope and review linked long-term goals once a week to keep daily tasks aligned.'
    );
  }
  if (rangeTasks.length === 0) {
    improvementSuggestions.push(
      'Start by adding 2–3 realistic tasks for today in the Today view so future reflections have real data to analyze.'
    );
  }

  const tomorrowPriorities = unfinished
    .sort((a, b) => {
      const rank = { urgent: 0, high: 1, medium: 2, low: 3 };
      return rank[a.priority] - rank[b.priority];
    })
    .slice(0, 3)
    .map((t) => `Carry forward "${t.title}" (${t.priority} priority, ${t.category}).`);

  const reflection =
    rangeTasks.length === 0
      ? `No eligible tasks were recorded between ${dateStart} and ${dateEnd}. An empty record simply means nothing was logged—it does not reflect zero effort or zero worth.`
      : `Between ${dateStart} and ${dateEnd}, you completed ${completed.length} of ${rangeTasks.length} eligible tasks across ${dateSet.size} active day${dateSet.size === 1 ? '' : 's'}, with ${rangeCheckIns.length} recorded check-in${rangeCheckIns.length === 1 ? '' : 's'}. These numbers describe workflow volume and follow-through, not personal worth.`;

  const isMultiWeek = dateStart.slice(0, 7) !== dateEnd.slice(0, 7) || dateSet.size >= 14;
  const monthlySummary = isMultiWeek
    ? `Summary for ${dateStart} to ${dateEnd}: ${completed.length} completed, ${unfinished.length} unfinished, average daily rate ${averageDailyCompletion !== null ? `${averageDailyCompletion}%` : 'not available'}.`
    : null;

  return {
    id,
    createdAt: new Date().toISOString(),
    dateStart,
    dateEnd,
    mode: 'offline',
    model: null,
    actualDataSummary: {
      daysWithRecords: dateSet.size,
      totalEligibleTasks: rangeTasks.length,
      completedTasks: completed.length,
      unfinishedTasks: unfinished.length,
      averageDailyCompletion,
      checkInCount: rangeCheckIns.length,
      topCategories,
      recordedObstacles,
      unfinishedReasons,
    },
    reflection,
    wentWell,
    leftUnfinished,
    recurringObstacles,
    patternsAcrossDays,
    improvementSuggestions,
    monthlySummary,
    tomorrowPriorities,
    disclaimer:
      'Generated locally using deterministic rules from your saved SQLite records (offline mode). No data left this device.',
  };
}
