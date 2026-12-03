import { Clock, Play, Square } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TaskAutocomplete } from '../components/TaskAutocomplete';
import { normalizeEmail } from '../domain/auth';
import { formatDuration, formatElapsedTimer } from '../domain/timeCalculations';
import type { TaskSnapshot } from '../domain/types';
import { useAppData } from '../hooks/useAppData';

function formatClockTime(timestampMs: number): string {
  return new Date(timestampMs).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isSameLocalDay(timestampMs: number, referenceMs: number): boolean {
  const a = new Date(timestampMs);
  const b = new Date(referenceMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function PunchPage() {
  const {
    sessionUser,
    tasks,
    entries,
    activeOpenEntry,
    createTask,
    setTaskActive,
    startPunch,
    stopPunch,
  } = useAppData();

  const [selectedTasks, setSelectedTasks] = useState<TaskSnapshot[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const activeStartAt = activeOpenEntry?.startAt;
  const activeEntryId = activeOpenEntry?.id;

  useEffect(() => {
    if (!activeEntryId || activeStartAt === undefined) {
      return;
    }

    const syncNow = () => setNowMs(Date.now());
    syncNow();

    const intervalId = window.setInterval(syncNow, 500);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', syncNow);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', syncNow);
    };
  }, [activeEntryId, activeStartAt]);

  const taskNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const task of tasks) {
      map.set(task.id, task.name);
    }
    return map;
  }, [tasks]);

  const todayClosedEntries = useMemo(() => {
    if (!sessionUser) {
      return [];
    }
    const email = normalizeEmail(sessionUser.email);
    const refNow = Date.now();
    return entries
      .filter(
        (entry) =>
          entry.status === 'closed' &&
          normalizeEmail(entry.userEmail) === email &&
          isSameLocalDay(entry.startAt, refNow),
      )
      .slice(0, 5);
  }, [entries, sessionUser]);

  const handleStartPunch = async () => {
    if (isSubmitting || selectedTasks.length === 0) {
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await startPunch(selectedTasks);
      setSelectedTasks([]);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível iniciar o ponto.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStopPunch = async () => {
    if (isSubmitting || !activeOpenEntry) {
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await stopPunch(activeOpenEntry.id);
      setSelectedTasks([]);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível encerrar o ponto.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {!activeOpenEntry ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <Clock className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h1 className="text-lg font-bold text-slate-900">Bater Ponto</h1>
          </div>

          <p className="mb-4 text-sm text-slate-600">
            Selecione uma ou mais tarefas e toque em Iniciar Ponto.
          </p>

          <TaskAutocomplete
            testIdPrefix="task-picker"
            tasks={tasks}
            selectedTasks={selectedTasks}
            onChange={(next) => {
              setSelectedTasks(next);
              setErrorMessage(null);
            }}
            onCreateTask={createTask}
            onReactivateTask={(taskId) => setTaskActive(taskId, true)}
            label="Quais tarefas você vai fazer agora?"
            placeholder="Digite para buscar ou criar tarefa..."
          />

          {errorMessage && (
            <p
              data-testid="punch-error"
              role="alert"
              className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
            >
              {errorMessage}
            </p>
          )}

          <button
            type="button"
            data-testid="start-punch-btn"
            disabled={selectedTasks.length === 0 || isSubmitting}
            onClick={() => void handleStartPunch()}
            className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-base font-bold text-white shadow-xs transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
            <span>{isSubmitting ? 'Iniciando...' : 'Iniciar Ponto'}</span>
          </button>
        </section>
      ) : (
        <section
          data-testid="active-punch-card"
          className="rounded-2xl border-2 border-teal-600 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-teal-600" />
              Ponto em andamento
            </span>
            <span className="text-xs font-medium text-slate-500">
              Iniciado às {formatClockTime(activeOpenEntry.startAt)}
            </span>
          </div>

          <div className="my-6 text-center">
            <div
              data-testid="active-timer"
              className="font-mono text-4xl font-extrabold tracking-tight text-slate-900 tabular-nums"
            >
              {formatElapsedTimer(activeOpenEntry.startAt, nowMs)}
            </div>
            <p className="mt-1 text-xs font-medium text-slate-500">
              Tempo decorrido em tempo real
            </p>
          </div>

          <div className="mb-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Tarefas selecionadas
            </p>
            <div className="flex flex-wrap gap-2">
              {activeOpenEntry.taskSnapshots.map((snap) => (
                <span
                  key={snap.id}
                  className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-sm font-medium text-teal-900"
                >
                  {taskNameById.get(snap.id) ?? snap.name}
                </span>
              ))}
            </div>
          </div>

          {errorMessage && (
            <p
              data-testid="punch-error"
              role="alert"
              className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700"
            >
              {errorMessage}
            </p>
          )}

          <button
            type="button"
            data-testid="stop-punch-btn"
            disabled={isSubmitting}
            onClick={() => void handleStopPunch()}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-base font-bold text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-60"
          >
            <Square className="h-5 w-5 fill-current" aria-hidden="true" />
            <span>{isSubmitting ? 'Encerrando...' : 'Encerrar Ponto'}</span>
          </button>
        </section>
      )}

      {todayClosedEntries.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <h2 className="mb-3 text-sm font-bold text-slate-800">
            Seus pontos fechados hoje
          </h2>
          <ul className="space-y-2.5">
            {todayClosedEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {entry.taskSnapshots
                      .map((snap) => taskNameById.get(snap.id) ?? snap.name)
                      .join(', ')}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatClockTime(entry.startAt)}
                    {entry.endAt ? ` – ${formatClockTime(entry.endAt)}` : ''}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-teal-800 ring-1 ring-slate-200">
                  {formatDuration(entry.durationSeconds ?? 0)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
