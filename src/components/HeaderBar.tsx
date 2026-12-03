import { Clock, RefreshCw, User } from 'lucide-react';
import type { UserRole } from '../domain/types';

interface HeaderBarProps {
  displayName: string;
  role: UserRole;
  isSyncing?: boolean;
  isProfileActive?: boolean;
  onProfileClick: () => void;
  onTitleClick?: () => void;
  className?: string;
}

export function HeaderBar({
  displayName,
  role,
  isSyncing = false,
  isProfileActive = false,
  onProfileClick,
  onTitleClick,
  className = '',
}: HeaderBarProps) {
  const roleLabel = role === 'admin' ? 'Admin' : 'Membro';

  return (
    <header
      className={`sticky top-0 z-20 border-b backdrop-blur-sm ${className}`}
      style={{
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        borderColor: 'var(--mp-border)',
      }}
    >
      <div className="mx-auto flex h-16 max-w-lg items-center justify-between gap-2 px-4">
        <button
          type="button"
          onClick={onTitleClick}
          className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl px-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
            style={{ backgroundColor: 'var(--mp-primary)' }}
          >
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-base font-bold tracking-tight text-slate-900">
              MeuPonto
            </span>
            {isSyncing && (
              <span className="flex items-center gap-1 text-[11px] font-medium text-teal-700">
                <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                Sincronizando
              </span>
            )}
          </span>
        </button>

        <button
          type="button"
          data-testid="nav-profile"
          onClick={onProfileClick}
          aria-pressed={isProfileActive}
          className={`flex min-h-[44px] max-w-[60%] min-w-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ${
            isProfileActive
              ? 'border-teal-600 bg-teal-50 text-teal-900'
              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
          }`}
        >
          <User className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          <span className="truncate">{displayName}</span>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
              role === 'admin'
                ? 'bg-teal-700 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            {roleLabel}
          </span>
        </button>
      </div>
    </header>
  );
}
