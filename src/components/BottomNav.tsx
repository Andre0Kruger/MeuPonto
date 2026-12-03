import {
  BarChart3,
  Clock,
  ListTodo,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';

export type BottomNavTabId = 'punch' | 'tasks' | 'reports' | 'adjustments';

export interface BottomNavItem {
  id: BottomNavTabId;
  label: string;
  testId: string;
  icon: LucideIcon;
}

const DEFAULT_NAV_ITEMS: BottomNavItem[] = [
  {
    id: 'punch',
    label: 'Ponto',
    testId: 'nav-tab-punch',
    icon: Clock,
  },
  {
    id: 'tasks',
    label: 'Tarefas',
    testId: 'nav-tab-tasks',
    icon: ListTodo,
  },
  {
    id: 'reports',
    label: 'Relatórios',
    testId: 'nav-tab-reports',
    icon: BarChart3,
  },
  {
    id: 'adjustments',
    label: 'Ajustes',
    testId: 'nav-tab-adjustments',
    icon: SlidersHorizontal,
  },
];

interface BottomNavProps {
  activeTab: BottomNavTabId | null;
  onSelectTab: (tab: BottomNavTabId) => void;
  items?: BottomNavItem[];
  className?: string;
}

export function BottomNav({
  activeTab,
  onSelectTab,
  items = DEFAULT_NAV_ITEMS,
  className = '',
}: BottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className={`fixed inset-x-0 bottom-0 z-30 border-t bg-white/95 backdrop-blur-sm ${className}`}
      style={{ borderColor: 'var(--mp-border)' }}
    >
      <div
        className="mx-auto grid max-w-lg gap-1 px-2 py-1.5"
        style={{
          gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={item.testId}
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                isActive
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 ${
                  isActive ? 'text-teal-700' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
