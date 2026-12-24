import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  LayoutDashboard,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { NavSection, ThemeMode } from '../../shared/types';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  todayCompleted: number;
  todayTotal: number;
  dueReminderCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'today', label: 'Today', icon: CheckSquare },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'monthly', label: 'Monthly Insights', icon: BarChart3 },
  { id: 'overall', label: 'Overall Progress', icon: TrendingUp },
  { id: 'intelligence', label: 'Progress Intelligence', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  active,
  onSelect,
  theme,
  onToggleTheme,
  todayCompleted,
  todayTotal,
  dueReminderCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-[252px] shrink-0 flex-col border-r border-line bg-surface transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-line px-5">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-ink"
            aria-hidden="true"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3 12.5H13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M4.5 10.5A3.5 3.5 0 0 1 11.5 10.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M8 3.2V4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </div>
          <span className="font-serif text-lg font-semibold tracking-tight text-ink whitespace-nowrap">
            DAYMARK
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-accent-soft text-accent'
                        : 'text-muted hover:bg-surface-hover hover:text-ink'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'today' && todayTotal > 0 && (
                      <span className="font-mono text-[11px] tabular-nums text-subtle">
                        {todayCompleted}/{todayTotal}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-line px-4 py-3.5">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-surface-hover hover:text-ink whitespace-nowrap"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            <span className="flex items-center gap-2.5">
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              ) : (
                <Moon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              )}
              <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
            </span>
          </button>
          <p className="mt-2 px-3 text-[11px] text-subtle">
            Local SQLite · Works offline
          </p>
        </div>
      </aside>
    </>
  );
}
