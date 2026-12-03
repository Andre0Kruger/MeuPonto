import { useEffect, useState } from 'react';
import { BottomNav, type BottomNavTabId } from './components/BottomNav';
import { HeaderBar } from './components/HeaderBar';
import { OfflineBanner } from './components/OfflineBanner';
import { AppDataProvider, useAppData } from './hooks/useAppData';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AdjustmentsPage } from './pages/AdjustmentsPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { PunchPage } from './pages/PunchPage';
import { ReportsPage } from './pages/ReportsPage';
import { TasksPage } from './pages/TasksPage';

type ActiveScreen = BottomNavTabId | 'profile';

function AppShell() {
  const { sessionUser, authLoading, currentProfile, isSyncing } = useAppData();
  const isOnline = useOnlineStatus();
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('punch');

  useEffect(() => {
    setActiveScreen('punch');
  }, [sessionUser?.email]);

  return (
    <div className="flex min-h-dvh w-full flex-col bg-slate-50 text-slate-900">
      <OfflineBanner isOnline={isOnline} />

      {authLoading ? (
        <div className="flex flex-1 items-center justify-center px-4">
          <p className="text-sm font-medium text-slate-600">
            Carregando MeuPonto...
          </p>
        </div>
      ) : !sessionUser || !currentProfile ? (
        <LoginPage />
      ) : (
        <>
          <HeaderBar
            displayName={currentProfile.displayName}
            role={currentProfile.role}
            isSyncing={isSyncing}
            isProfileActive={activeScreen === 'profile'}
            onProfileClick={() =>
              setActiveScreen((prev) =>
                prev === 'profile' ? 'punch' : 'profile',
              )
            }
            onTitleClick={() => setActiveScreen('punch')}
          />

          <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 pb-24">
            {activeScreen === 'punch' && <PunchPage />}
            {activeScreen === 'tasks' && <TasksPage />}
            {activeScreen === 'reports' && <ReportsPage />}
            {activeScreen === 'adjustments' && <AdjustmentsPage />}
            {activeScreen === 'profile' && (
              <ProfilePage onBack={() => setActiveScreen('punch')} />
            )}
          </main>

          <BottomNav
            activeTab={activeScreen === 'profile' ? null : activeScreen}
            onSelectTab={(tab) => setActiveScreen(tab)}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppDataProvider>
      <AppShell />
    </AppDataProvider>
  );
}
