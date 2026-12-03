import { AlertTriangle, BarChart3, Calendar, Clock, ListChecks, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  calculateReport,
  getPeriodRange,
  validateCustomDateRange,
} from '../domain/timeCalculations';
import type { ReportPeriodType } from '../domain/types';
import { useAppData } from '../hooks/useAppData';

type ReportViewMode = 'comparison' | 'by-task';

function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatRangeLabel(startMs: number, endMs: number): string {
  const startText = new Date(startMs).toLocaleDateString('pt-BR');
  const endText = new Date(endMs).toLocaleDateString('pt-BR');
  return startText === endText ? startText : `${startText} a ${endText}`;
}

export function ReportsPage() {
  const { entries, profiles, tasks } = useAppData();

  const [periodType, setPeriodType] = useState<ReportPeriodType>('daily');
  const [viewMode, setViewMode] = useState<ReportViewMode>('comparison');

  const [customStart, setCustomStart] = useState<string>(() => {
    const now = new Date();
    return toLocalDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [customEnd, setCustomEnd] = useState<string>(() =>
    toLocalDateInputValue(new Date()),
  );

  const customValidation = useMemo(() => {
    if (periodType !== 'custom') {
      return { valid: true } as const;
    }
    return validateCustomDateRange(customStart, customEnd);
  }, [periodType, customStart, customEnd]);

  const activeRange = useMemo(() => {
    if (periodType === 'custom' && !customValidation.valid) {
      return null;
    }
    return getPeriodRange(periodType, new Date(), customStart, customEnd);
  }, [periodType, customValidation.valid, customStart, customEnd]);

  const report = useMemo(() => {
    if (!activeRange) {
      return null;
    }
    return calculateReport(entries, profiles, tasks, activeRange);
  }, [entries, profiles, tasks, activeRange]);

  const totalClosedEntries = useMemo(() => {
    if (!report) {
      return 0;
    }
    return report.users.reduce((sum, user) => sum + user.closedEntriesCount, 0);
  }, [report]);

  const isPeriodEmpty =
    report !== null && report.combinedSeconds === 0 && totalClosedEntries === 0;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h1 className="text-lg font-bold text-slate-900">Relatórios</h1>
          </div>
          {activeRange && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formatRangeLabel(activeRange.startMs, activeRange.endMs)}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            data-testid="report-period-daily"
            onClick={() => setPeriodType('daily')}
            aria-pressed={periodType === 'daily'}
            className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold transition-colors ${
              periodType === 'daily'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hoje
          </button>
          <button
            type="button"
            data-testid="report-period-weekly"
            onClick={() => setPeriodType('weekly')}
            aria-pressed={periodType === 'weekly'}
            className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold transition-colors ${
              periodType === 'weekly'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Esta semana
          </button>
          <button
            type="button"
            data-testid="report-period-monthly"
            onClick={() => setPeriodType('monthly')}
            aria-pressed={periodType === 'monthly'}
            className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold transition-colors ${
              periodType === 'monthly'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Este mês
          </button>
          <button
            type="button"
            data-testid="report-period-custom"
            onClick={() => setPeriodType('custom')}
            aria-pressed={periodType === 'custom'}
            className={`min-h-[44px] rounded-xl px-3 text-sm font-semibold transition-colors ${
              periodType === 'custom'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Personalizado
          </button>
        </div>

        {periodType === 'custom' && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="report-custom-start"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Data inicial
                </label>
                <input
                  id="report-custom-start"
                  data-testid="report-custom-start"
                  type="date"
                  value={customStart}
                  onChange={(event) => setCustomStart(event.target.value)}
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="report-custom-end"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Data final
                </label>
                <input
                  id="report-custom-end"
                  data-testid="report-custom-end"
                  type="date"
                  value={customEnd}
                  onChange={(event) => setCustomEnd(event.target.value)}
                  className="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>
            </div>

            {!customValidation.valid && customValidation.error && (
              <p
                data-testid="report-custom-error"
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                {customValidation.error}
              </p>
            )}
          </div>
        )}
      </section>

      {report && report.openEntriesCount > 0 && (
        <div
          data-testid="report-open-warning"
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-950"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <span>
            {report.openEntriesCount === 1
              ? 'Há 1 ponto em andamento no momento. Ele não entra nos totais até ser encerrado.'
              : `Há ${report.openEntriesCount} pontos em andamento no momento. Eles não entram nos totais até serem encerrados.`}
          </span>
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              data-testid="report-mode-comparison"
              onClick={() => setViewMode('comparison')}
              aria-pressed={viewMode === 'comparison'}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                viewMode === 'comparison'
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Comparativo</span>
            </button>

            <button
              type="button"
              data-testid="report-mode-by-task"
              onClick={() => setViewMode('by-task')}
              aria-pressed={viewMode === 'by-task'}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
                viewMode === 'by-task'
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ListChecks className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Por Tarefa</span>
            </button>
          </div>

          {isPeriodEmpty && (
            <div
              data-testid="report-empty-state"
              className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center"
            >
              <Clock
                className="mx-auto mb-2 h-6 w-6 text-slate-400"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold text-slate-700">
                Nenhum ponto fechado neste período.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Quando pontos forem encerrados ou lançados neste intervalo, os
                totais aparecerão aqui.
              </p>
            </div>
          )}

          {viewMode === 'comparison' ? (
            <div className="space-y-3">
              <section className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                      Total combinado da casa
                    </p>
                    <p className="mt-0.5 text-2xl font-extrabold text-teal-950">
                      {report.formattedCombined}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-teal-900 ring-1 ring-teal-200">
                      {totalClosedEntries}{' '}
                      {totalClosedEntries === 1
                        ? 'ponto fechado'
                        : 'pontos fechados'}
                    </span>
                  </div>
                </div>
              </section>

              <div className="space-y-3">
                {report.users.map((user) => {
                  const sharePercent =
                    report.combinedSeconds > 0
                      ? Math.round(
                          (user.totalSeconds / report.combinedSeconds) * 100,
                        )
                      : 0;

                  return (
                    <article
                      key={user.email}
                      data-testid="report-comparison-card"
                      data-user-email={user.email}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <h2
                          data-testid="report-comparison-name"
                          className="min-w-0 truncate text-base font-bold text-slate-900"
                        >
                          {user.displayName}
                        </h2>
                        <span
                          data-testid="report-comparison-total"
                          className="shrink-0 text-xl font-extrabold text-teal-800 tabular-nums"
                        >
                          {user.formattedTotal}
                        </span>
                      </div>

                      <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-teal-600 transition-all"
                          style={{ width: `${sharePercent}%` }}
                        />
                      </div>

                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {user.closedEntriesCount}{' '}
                          {user.closedEntriesCount === 1
                            ? 'ponto fechado'
                            : 'pontos fechados'}
                        </span>
                        <span className="font-semibold text-slate-700 tabular-nums">
                          {sharePercent}% do total
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {report.users.map((user) => (
                <section
                  key={user.email}
                  data-testid="report-by-task-section"
                  data-user-email={user.email}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="mb-3 flex items-baseline justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <h2 className="min-w-0 truncate text-base font-bold text-slate-900">
                      {user.displayName}
                    </h2>
                    <span className="shrink-0 text-sm font-bold text-teal-800 tabular-nums">
                      Total: {user.formattedTotal}
                    </span>
                  </div>

                  {user.tasks.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 px-3 py-3 text-center text-xs font-medium text-slate-500">
                      Nenhuma tarefa registrada neste período.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {user.tasks.map((task) => {
                        const taskPercent =
                          user.totalSeconds > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (task.exactSeconds / user.totalSeconds) * 100,
                                ),
                              )
                            : 0;

                        return (
                          <li
                            key={task.taskId}
                            data-testid="report-by-task-item"
                            data-task-name={task.taskName}
                            className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-800">
                                {task.taskName}
                              </span>
                              <span
                                data-testid="report-by-task-duration"
                                className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-teal-800 ring-1 ring-slate-200 tabular-nums"
                              >
                                {task.formattedDuration}
                              </span>
                            </div>

                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-teal-600"
                                style={{ width: `${taskPercent}%` }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
