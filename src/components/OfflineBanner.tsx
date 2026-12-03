import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface OfflineBannerProps {
  isOnline?: boolean;
  className?: string;
}

export function OfflineBanner({
  isOnline: controlledOnline,
  className = '',
}: OfflineBannerProps) {
  const detectedOnline = useOnlineStatus();
  const isOnline = controlledOnline ?? detectedOnline;

  if (isOnline) {
    return null;
  }

  return (
    <div
      data-testid="offline-banner"
      role="status"
      aria-live="polite"
      className={`w-full border-b px-4 py-2 text-xs font-medium ${className}`}
      style={{
        backgroundColor: 'var(--mp-warning-bg)',
        color: 'var(--mp-warning-text)',
        borderColor: 'var(--mp-warning-border)',
      }}
    >
      <div className="mx-auto flex max-w-lg items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0">
          Sem conexão — alterações serão sincronizadas ao voltar
        </span>
      </div>
    </div>
  );
}
