import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { getDefaultProfile, normalizeEmail } from '../domain/auth';
import type {
  TaskItem,
  TaskSnapshot,
  TimeEntry,
  UserProfile,
} from '../domain/types';
import {
  appRepository,
  authAdapter,
  isLocalMockMode,
  type SessionUser,
} from '../services';

interface AppDataContextValue {
  sessionUser: SessionUser | null;
  authLoading: boolean;
  dataReady: boolean;
  isSyncing: boolean;
  syncError: string | null;
  isLocalMockMode: boolean;
  profiles: UserProfile[];
  tasks: TaskItem[];
  entries: TimeEntry[];
  currentProfile: UserProfile | null;
  activeOpenEntry: TimeEntry | null;
  clearSyncError: () => void;
  signInWithGoogle: (mockEmail?: string) => Promise<SessionUser>;
  signInWithEmail: (email: string, password: string) => Promise<SessionUser>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<UserProfile>;
  createTask: (name: string) => Promise<TaskItem>;
  renameTask: (taskId: string, newName: string) => Promise<TaskItem>;
  setTaskActive: (taskId: string, active: boolean) => Promise<TaskItem>;
  deleteTask: (taskId: string) => Promise<void>;
  startPunch: (tasks: TaskSnapshot[]) => Promise<TimeEntry>;
  stopPunch: (entryId: string) => Promise<TimeEntry>;
  adjustTimeEntry: (input: {
    entryId: string;
    startAt: number;
    endAt: number;
    tasks: TaskSnapshot[];
    justification: string;
  }) => Promise<TimeEntry>;
  createForgottenTimeEntry: (input: {
    targetUserEmail: string;
    startAt: number;
    endAt: number;
    tasks: TaskSnapshot[];
    justification: string;
  }) => Promise<TimeEntry>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [dataReady, setDataReady] = useState<boolean>(false);
  const [pendingOps, setPendingOps] = useState<number>(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);

  const startingPunchRef = useRef<boolean>(false);

  const runWithSync = useCallback(
    async <T,>(action: () => Promise<T>, fallbackError: string): Promise<T> => {
      setPendingOps((count) => count + 1);
      setSyncError(null);
      try {
        return await action();
      } catch (error) {
        const message = extractErrorMessage(error, fallbackError);
        setSyncError(message);
        throw error;
      } finally {
        setPendingOps((count) => Math.max(0, count - 1));
      }
    },
    [],
  );

  useEffect(() => {
    const unsubscribe = authAdapter.onAuthStateChanged((user) => {
      setSessionUser(user);
      setAuthLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!sessionUser) {
      setProfiles([]);
      setTasks([]);
      setEntries([]);
      setDataReady(false);
      return;
    }

    let cancelled = false;

    void appRepository.ensureProfile(sessionUser).catch((error) => {
      if (!cancelled) {
        setSyncError(
          extractErrorMessage(error, 'Erro ao carregar perfil do usuário.'),
        );
      }
    });

    const unsubscribeRepo = appRepository.subscribeAll((snapshot) => {
      if (cancelled) {
        return;
      }
      setProfiles(snapshot.profiles);
      setTasks(snapshot.tasks);
      setEntries(snapshot.entries);
      setDataReady(true);
    });

    return () => {
      cancelled = true;
      unsubscribeRepo();
    };
  }, [sessionUser]);

  const currentProfile = useMemo<UserProfile | null>(() => {
    if (!sessionUser) {
      return null;
    }
    const normalizedEmail = normalizeEmail(sessionUser.email);
    const found = profiles.find(
      (profile) => normalizeEmail(profile.email) === normalizedEmail,
    );
    return found ?? getDefaultProfile(normalizedEmail, sessionUser.uid);
  }, [profiles, sessionUser]);

  const activeOpenEntry = useMemo<TimeEntry | null>(() => {
    if (!sessionUser) {
      return null;
    }
    const normalizedEmail = normalizeEmail(sessionUser.email);
    return (
      entries.find(
        (entry) =>
          normalizeEmail(entry.userEmail) === normalizedEmail &&
          entry.status === 'open',
      ) ?? null
    );
  }, [entries, sessionUser]);

  const clearSyncError = useCallback(() => {
    setSyncError(null);
  }, []);

  const signInWithGoogle = useCallback(
    async (mockEmail?: string) =>
      runWithSync(
        () => authAdapter.signInWithGoogle(mockEmail),
        'Falha ao entrar com Google.',
      ),
    [runWithSync],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) =>
      runWithSync(
        () => authAdapter.signInWithEmail(email, password),
        'Falha ao entrar com email e senha.',
      ),
    [runWithSync],
  );

  const updatePassword = useCallback(
    async (newPassword: string) =>
      runWithSync(
        () => authAdapter.updateUserPassword(newPassword),
        'Não foi possível atualizar a senha.',
      ),
    [runWithSync],
  );

  const signOut = useCallback(async () => {
    await runWithSync(() => authAdapter.signOut(), 'Erro ao sair da conta.');
    setProfiles([]);
    setTasks([]);
    setEntries([]);
    setDataReady(false);
  }, [runWithSync]);

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      if (!sessionUser) {
        throw new Error('Sessão expirada.');
      }
      return runWithSync(
        () => appRepository.updateProfileName(sessionUser.email, displayName),
        'Não foi possível salvar o nome.',
      );
    },
    [runWithSync, sessionUser],
  );

  const createTask = useCallback(
    async (name: string) => {
      if (!sessionUser) {
        throw new Error('Sessão expirada.');
      }
      return runWithSync(
        () => appRepository.createTask(name, sessionUser.email),
        'Não foi possível criar a tarefa.',
      );
    },
    [runWithSync, sessionUser],
  );

  const renameTask = useCallback(
    async (taskId: string, newName: string) =>
      runWithSync(
        () => appRepository.renameTask(taskId, newName),
        'Não foi possível renomear a tarefa.',
      ),
    [runWithSync],
  );

  const setTaskActive = useCallback(
    async (taskId: string, active: boolean) =>
      runWithSync(
        () => appRepository.setTaskActive(taskId, active),
        'Não foi possível atualizar o status da tarefa.',
      ),
    [runWithSync],
  );

  const deleteTask = useCallback(
    async (taskId: string) =>
      runWithSync(
        () => appRepository.deleteTask(taskId),
        'Não foi possível excluir a tarefa.',
      ),
    [runWithSync],
  );

  const startPunch = useCallback(
    async (selectedTasks: TaskSnapshot[]) => {
      if (!sessionUser) {
        throw new Error('Sessão expirada.');
      }
      if (activeOpenEntry) {
        return activeOpenEntry;
      }
      if (startingPunchRef.current) {
        throw new Error('Início de ponto já está em processamento.');
      }

      startingPunchRef.current = true;
      try {
        return await runWithSync(
          () =>
            appRepository.startTimeEntry({
              userId: sessionUser.uid,
              userEmail: sessionUser.email,
              tasks: selectedTasks,
            }),
          'Não foi possível iniciar o ponto.',
        );
      } finally {
        startingPunchRef.current = false;
      }
    },
    [activeOpenEntry, runWithSync, sessionUser],
  );

  const stopPunch = useCallback(
    async (entryId: string) =>
      runWithSync(
        () => appRepository.stopTimeEntry(entryId),
        'Não foi possível encerrar o ponto.',
      ),
    [runWithSync],
  );

  const adjustTimeEntry = useCallback(
    async (input: {
      entryId: string;
      startAt: number;
      endAt: number;
      tasks: TaskSnapshot[];
      justification: string;
    }) => {
      if (!sessionUser) {
        throw new Error('Sessão expirada.');
      }
      return runWithSync(
        () =>
          appRepository.adjustTimeEntry({
            ...input,
            adjustedByEmail: sessionUser.email,
          }),
        'Não foi possível salvar o ajuste.',
      );
    },
    [runWithSync, sessionUser],
  );

  const createForgottenTimeEntry = useCallback(
    async (input: {
      targetUserEmail: string;
      startAt: number;
      endAt: number;
      tasks: TaskSnapshot[];
      justification: string;
    }) => {
      if (!sessionUser) {
        throw new Error('Sessão expirada.');
      }
      return runWithSync(
        () =>
          appRepository.createForgottenTimeEntry({
            ...input,
            adjustedByEmail: sessionUser.email,
          }),
        'Não foi possível lançar o ponto esquecido.',
      );
    },
    [runWithSync, sessionUser],
  );

  const value: AppDataContextValue = {
    sessionUser,
    authLoading,
    dataReady,
    isSyncing: pendingOps > 0,
    syncError,
    isLocalMockMode,
    profiles,
    tasks,
    entries,
    currentProfile,
    activeOpenEntry,
    clearSyncError,
    signInWithGoogle,
    signInWithEmail,
    updatePassword,
    signOut,
    updateDisplayName,
    createTask,
    renameTask,
    setTaskActive,
    deleteTask,
    startPunch,
    stopPunch,
    adjustTimeEntry,
    createForgottenTimeEntry,
  };

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData deve ser usado dentro de AppDataProvider.');
  }
  return ctx;
}
