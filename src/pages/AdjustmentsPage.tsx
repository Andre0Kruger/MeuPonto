import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  History,
  Pencil,
  PlusCircle,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { TaskAutocomplete } from '../components/TaskAutocomplete';
import {
  AUTHORIZED_EMAILS,
  getDefaultProfile,
  normalizeEmail,
} from '../domain/auth';
import { validateAdjustmentInput } from '../domain/entryValidation';
import { formatDuration } from '../domain/timeCalculations';
import type { TaskSnapshot, TimeEntry } from '../domain/types';
import { useAppData } from '../hooks/useAppData';

type AdjustmentsSubTab = 'edit' | 'forgot' | 'justifications';

function toLocalDateTimeInputValue(timestampMs: number): string {
  const date = new Date(timestampMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function parseLocalDateTimeInputValue(value: string): number {
  const trimmed = value.trim();
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) {
    return Number.NaN;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  const seconds = match[6] ? Number(match[6]) : 0;

  const date = new Date(year, month - 1, day, hours, minutes, seconds, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hours ||
    date.getMinutes() !== minutes
  ) {
    return Number.NaN;
  }

  return date.getTime();
}

function formatDateTimePtBr(timestampMs: number): string {
  return new Date(timestampMs).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdjustmentsPage() {
  const {
    sessionUser,
    profiles,
    tasks,
    entries,
    createTask,
    setTaskActive,
    adjustTimeEntry,
    createForgottenTimeEntry,
  } = useAppData();

  const [subTab, setSubTab] = useState<AdjustmentsSubTab>('edit');

  // Estado da sub-aba Ajustar Ponto
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editStart, setEditStart] = useState<string>('');
  const [editEnd, setEditEnd] = useState<string>('');
  const [editTasks, setEditTasks] = useState<TaskSnapshot[]>([]);
  const [editJustification, setEditJustification] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false);

  // Estado da sub-aba Ponto Esquecido
  const [forgotPersonEmail, setForgotPersonEmail] = useState<string>(() =>
    sessionUser ? normalizeEmail(sessionUser.email) : AUTHORIZED_EMAILS[0],
  );
  const [forgotStart, setForgotStart] = useState<string>('');
  const [forgotEnd, setForgotEnd] = useState<string>('');
  const [forgotTasks, setForgotTasks] = useState<TaskSnapshot[]>([]);
  const [forgotJustification, setForgotJustification] = useState<string>('');
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);
  const [isSavingForgot, setIsSavingForgot] = useState<boolean>(false);

  // Estado da sub-aba Justificativas
  const [justificationsFilter, setJustificationsFilter] =
    useState<string>('all');

  useEffect(() => {
    if (sessionUser?.email) {
      setForgotPersonEmail(normalizeEmail(sessionUser.email));
    }
  }, [sessionUser?.email]);

  const profileNameByEmail = useMemo(() => {
    const map = new Map<string, string>();
    for (const email of AUTHORIZED_EMAILS) {
      map.set(email, getDefaultProfile(email).displayName);
    }
    for (const profile of profiles) {
      const normalized = normalizeEmail(profile.email);
      if (profile.displayName) {
        map.set(normalized, profile.displayName);
      }
    }
    return map;
  }, [profiles]);

  const taskNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const task of tasks) {
      map.set(task.id, task.name);
    }
    return map;
  }, [tasks]);

  const resolveProfileName = (email: string): string => {
    const normalized = normalizeEmail(email);
    return (
      profileNameByEmail.get(normalized) ??
      getDefaultProfile(normalized).displayName
    );
  };

  const resolveEntryTasks = (entry: TimeEntry): TaskSnapshot[] => {
    if (entry.taskSnapshots.length > 0) {
      return entry.taskSnapshots.map((snap) => ({
        id: snap.id,
        name: taskNameById.get(snap.id) ?? snap.name,
      }));
    }
    return entry.taskIds.map((taskId) => ({
      id: taskId,
      name: taskNameById.get(taskId) ?? 'Tarefa',
    }));
  };

  const sortedEntriesForEdit = useMemo(() => {
    return [...entries].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'open' ? -1 : 1;
      }
      return b.startAt - a.startAt;
    });
  }, [entries]);

  const editingEntry = useMemo(
    () => entries.find((entry) => entry.id === editingEntryId) ?? null,
    [entries, editingEntryId],
  );

  const justifiedEntries = useMemo(() => {
    return entries
      .filter((entry) => entry.hasAdjustment)
      .filter((entry) => {
        if (justificationsFilter === 'all') {
          return true;
        }
        return normalizeEmail(entry.userEmail) === justificationsFilter;
      })
      .sort((a, b) => {
        const refB = b.adjustedAt ?? b.startAt;
        const refA = a.adjustedAt ?? a.startAt;
        return refB - refA;
      });
  }, [entries, justificationsFilter]);

  const openEditor = (entry: TimeEntry) => {
    setEditingEntryId(entry.id);
    setEditStart(toLocalDateTimeInputValue(entry.startAt));
    setEditEnd(
      entry.endAt !== null ? toLocalDateTimeInputValue(entry.endAt) : '',
    );
    setEditTasks(resolveEntryTasks(entry));
    setEditJustification(entry.justification ?? '');
    setEditError(null);
    setEditSuccess(null);
  };

  const closeEditor = () => {
    setEditingEntryId(null);
    setEditError(null);
  };

  const handleSubmitEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingEntry || isSavingEdit) {
      return;
    }

    setEditError(null);
    setEditSuccess(null);

    const startAt = parseLocalDateTimeInputValue(editStart);
    const endAt = parseLocalDateTimeInputValue(editEnd);

    const validation = validateAdjustmentInput({
      startAt,
      endAt,
      taskIds: editTasks.map((task) => task.id),
      justification: editJustification,
      userEmail: editingEntry.userEmail,
      existingEntries: entries,
      editingEntryId: editingEntry.id,
    });

    if (!validation.valid) {
      setEditError(validation.error ?? 'Verifique os campos do ajuste.');
      return;
    }

    setIsSavingEdit(true);
    try {
      await adjustTimeEntry({
        entryId: editingEntry.id,
        startAt,
        endAt,
        tasks: editTasks,
        justification: editJustification,
      });
      setEditingEntryId(null);
      setEditSuccess('Ajuste salvo com sucesso.');
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o ajuste.',
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleSubmitForgot = async (event: FormEvent) => {
    event.preventDefault();
    if (isSavingForgot) {
      return;
    }

    setForgotError(null);
    setForgotSuccess(null);

    const startAt = parseLocalDateTimeInputValue(forgotStart);
    const endAt = parseLocalDateTimeInputValue(forgotEnd);

    const validation = validateAdjustmentInput({
      startAt,
      endAt,
      taskIds: forgotTasks.map((task) => task.id),
      justification: forgotJustification,
      userEmail: forgotPersonEmail,
      existingEntries: entries,
    });

    if (!validation.valid) {
      setForgotError(
        validation.error ?? 'Verifique os campos do ponto esquecido.',
      );
      return;
    }

    setIsSavingForgot(true);
    try {
      await createForgottenTimeEntry({
        targetUserEmail: forgotPersonEmail,
        startAt,
        endAt,
        tasks: forgotTasks,
        justification: forgotJustification,
      });
      setForgotStart('');
      setForgotEnd('');
      setForgotTasks([]);
      setForgotJustification('');
      setForgotSuccess('Ponto esquecido lançado com sucesso.');
    } catch (error) {
      setForgotError(
        error instanceof Error
          ? error.message
          : 'Não foi possível lançar o ponto esquecido.',
      );
    } finally {
      setIsSavingForgot(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h1 className="text-lg font-bold text-slate-900">
            Ajustes e Justificativas
          </h1>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            data-testid="adj-subtab-edit"
            onClick={() => {
              setSubTab('edit');
              setEditSuccess(null);
            }}
            aria-pressed={subTab === 'edit'}
            className={`flex min-h-[48px] items-center justify-center rounded-xl px-1.5 py-1.5 text-center text-xs leading-tight font-semibold transition-colors ${
              subTab === 'edit'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ajustar Ponto
          </button>

          <button
            type="button"
            data-testid="adj-subtab-forgot"
            onClick={() => {
              setSubTab('forgot');
              setForgotSuccess(null);
            }}
            aria-pressed={subTab === 'forgot'}
            className={`flex min-h-[48px] items-center justify-center rounded-xl px-1.5 py-1.5 text-center text-xs leading-tight font-semibold transition-colors ${
              subTab === 'forgot'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Ponto Esquecido
          </button>

          <button
            type="button"
            data-testid="adj-subtab-justifications"
            onClick={() => setSubTab('justifications')}
            aria-pressed={subTab === 'justifications'}
            className={`flex min-h-[48px] items-center justify-center rounded-xl px-1.5 py-1.5 text-center text-xs leading-tight font-semibold transition-colors ${
              subTab === 'justifications'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Justificativas
          </button>
        </div>
      </section>

      {subTab === 'edit' && (
        <div className="space-y-4">
          {editSuccess && (
            <p
              data-testid="adj-edit-success"
              role="status"
              className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{editSuccess}</span>
            </p>
          )}

          {editingEntry && (
            <section className="rounded-2xl border-2 border-teal-600 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Editando ponto de {resolveProfileName(editingEntry.userEmail)}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {editingEntry.status === 'open'
                      ? 'Ponto em aberto — informe o término e uma justificativa para encerrá-lo.'
                      : 'Informe os novos horários, tarefas e a justificativa do ajuste.'}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    editingEntry.status === 'open'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {editingEntry.status === 'open' ? 'Em aberto' : 'Fechado'}
                </span>
              </div>

              <form onSubmit={handleSubmitEdit} noValidate className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3">
                  <div className="min-w-0">
                    <label
                      htmlFor="adj-edit-start-input"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Início
                    </label>
                    <input
                      id="adj-edit-start-input"
                      data-testid="adj-edit-start-input"
                      type="datetime-local"
                      value={editStart}
                      disabled={isSavingEdit}
                      onChange={(event) => {
                        setEditStart(event.target.value);
                        setEditError(null);
                      }}
                      className="min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                    />
                  </div>

                  <div className="min-w-0">
                    <label
                      htmlFor="adj-edit-end-input"
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Término
                    </label>
                    <input
                      id="adj-edit-end-input"
                      data-testid="adj-edit-end-input"
                      type="datetime-local"
                      value={editEnd}
                      disabled={isSavingEdit}
                      onChange={(event) => {
                        setEditEnd(event.target.value);
                        setEditError(null);
                      }}
                      className="min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                    />
                  </div>
                </div>

                <TaskAutocomplete
                  testIdPrefix="edit-task-picker"
                  tasks={tasks}
                  selectedTasks={editTasks}
                  disabled={isSavingEdit}
                  onChange={(next) => {
                    setEditTasks(next);
                    setEditError(null);
                  }}
                  onCreateTask={createTask}
                  onReactivateTask={(taskId) => setTaskActive(taskId, true)}
                  label="Tarefas do ponto"
                  placeholder="Pesquisar ou adicionar tarefa..."
                />

                <div>
                  <label
                    htmlFor="adj-edit-justification-input"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Justificativa obrigatória
                  </label>
                  <textarea
                    id="adj-edit-justification-input"
                    data-testid="adj-edit-justification-input"
                    rows={3}
                    value={editJustification}
                    disabled={isSavingEdit}
                    onChange={(event) => {
                      setEditJustification(event.target.value);
                      setEditError(null);
                    }}
                    placeholder="Explique o motivo do ajuste (mínimo 3 caracteres)..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                  />
                </div>

                {editError && (
                  <p
                    data-testid="adj-edit-error"
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{editError}</span>
                  </p>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="submit"
                    data-testid="adj-edit-submit-btn"
                    disabled={isSavingEdit}
                    className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
                  >
                    <span>
                      {isSavingEdit
                        ? 'Salvando...'
                        : editingEntry.status === 'open'
                          ? 'Encerrar e salvar ajuste'
                          : 'Salvar ajuste'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="adj-edit-cancel-btn"
                    disabled={isSavingEdit}
                    onClick={closeEditor}
                    className="flex min-h-[46px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-slate-800">
              Pontos registrados
            </h2>

            {sortedEntriesForEdit.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                Nenhum ponto registrado ainda. Use &quot;Ponto Esquecido&quot; ou
                bata um ponto na aba Ponto.
              </div>
            ) : (
              <ul className="space-y-2.5">
                {sortedEntriesForEdit.map((entry) => {
                  const isOpen = entry.status === 'open';
                  const entryTasks = resolveEntryTasks(entry);
                  const isBeingEdited = editingEntryId === entry.id;

                  return (
                    <li
                      key={entry.id}
                      data-testid="adj-entry-row"
                      data-entry-status={entry.status}
                      className={`rounded-2xl border p-3.5 shadow-xs ${
                        isOpen
                          ? 'border-amber-300 bg-amber-50/70'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900">
                              {resolveProfileName(entry.userEmail)}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                isOpen
                                  ? 'bg-amber-200 text-amber-950'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {isOpen ? 'Ponto em aberto' : 'Fechado'}
                            </span>
                            {entry.hasAdjustment && (
                              <span className="inline-flex items-center rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-teal-200">
                                {entry.adjustmentType === 'manual_forgotten'
                                  ? 'Esquecido'
                                  : 'Ajustado'}
                              </span>
                            )}
                          </div>

                          <p className="mt-1 break-words text-sm font-medium text-slate-800">
                            {entryTasks.map((task) => task.name).join(', ')}
                          </p>

                          <p className="mt-1 text-xs text-slate-600">
                            {formatDateTimePtBr(entry.startAt)}
                            {entry.endAt !== null
                              ? ` até ${formatDateTimePtBr(entry.endAt)}`
                              : ' — sem horário de fim'}
                          </p>

                          {!isOpen && (
                            <p className="mt-0.5 text-xs font-semibold text-teal-800">
                              Duração: {formatDuration(entry.durationSeconds ?? 0)}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          data-testid="adj-entry-edit-btn"
                          onClick={() => openEditor(entry)}
                          className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors ${
                            isBeingEdited
                              ? 'bg-teal-700 text-white'
                              : isOpen
                                ? 'bg-amber-600 text-white hover:bg-amber-700'
                                : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{isOpen ? 'Fechar / Ajustar' : 'Ajustar'}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {subTab === 'forgot' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Lançar ponto esquecido
              </h2>
              <p className="text-xs text-slate-500">
                Registre um ponto fechado retroativo para você ou outra pessoa da
                casa.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitForgot} noValidate className="space-y-3.5">
            <div>
              <label
                htmlFor="adj-forgot-person-select"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Pessoa do ponto
              </label>
              <select
                id="adj-forgot-person-select"
                data-testid="adj-forgot-person-select"
                value={forgotPersonEmail}
                disabled={isSavingForgot}
                onChange={(event) => {
                  setForgotPersonEmail(event.target.value);
                  setForgotError(null);
                }}
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
              >
                {AUTHORIZED_EMAILS.map((email) => (
                  <option key={email} value={email}>
                    {resolveProfileName(email)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="adj-forgot-start-input"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Data e hora de início
                </label>
                <input
                  id="adj-forgot-start-input"
                  data-testid="adj-forgot-start-input"
                  type="datetime-local"
                  value={forgotStart}
                  disabled={isSavingForgot}
                  onChange={(event) => {
                    setForgotStart(event.target.value);
                    setForgotError(null);
                  }}
                  className="min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="adj-forgot-end-input"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Data e hora de término
                </label>
                <input
                  id="adj-forgot-end-input"
                  data-testid="adj-forgot-end-input"
                  type="datetime-local"
                  value={forgotEnd}
                  disabled={isSavingForgot}
                  onChange={(event) => {
                    setForgotEnd(event.target.value);
                    setForgotError(null);
                  }}
                  className="min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>
            </div>

            <TaskAutocomplete
              testIdPrefix="forgot-task-picker"
              tasks={tasks}
              selectedTasks={forgotTasks}
              disabled={isSavingForgot}
              onChange={(next) => {
                setForgotTasks(next);
                setForgotError(null);
              }}
              onCreateTask={createTask}
              onReactivateTask={(taskId) => setTaskActive(taskId, true)}
              label="Tarefas realizadas"
              placeholder="Pesquisar ou criar tarefa..."
            />

            <div>
              <label
                htmlFor="adj-forgot-justification-input"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Justificativa obrigatória
              </label>
              <textarea
                id="adj-forgot-justification-input"
                data-testid="adj-forgot-justification-input"
                rows={3}
                value={forgotJustification}
                disabled={isSavingForgot}
                onChange={(event) => {
                  setForgotJustification(event.target.value);
                  setForgotError(null);
                }}
                placeholder="Ex.: Esqueci o celular no quarto enquanto cozinhava"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
              />
            </div>

            {forgotError && (
              <p
                data-testid="adj-forgot-error"
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{forgotError}</span>
              </p>
            )}

            {forgotSuccess && (
              <p
                data-testid="adj-forgot-success"
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{forgotSuccess}</span>
              </p>
            )}

            <button
              type="submit"
              data-testid="adj-forgot-submit-btn"
              disabled={isSavingForgot}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              <span>
                {isSavingForgot ? 'Lançando...' : 'Lançar ponto esquecido'}
              </span>
            </button>
          </form>
        </section>
      )}

      {subTab === 'justifications' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              data-testid="justifications-filter-all"
              onClick={() => setJustificationsFilter('all')}
              aria-pressed={justificationsFilter === 'all'}
              className={`min-h-[44px] min-w-[88px] max-w-full flex-1 truncate rounded-xl px-2 text-xs font-semibold transition-colors ${
                justificationsFilter === 'all'
                  ? 'bg-white text-teal-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todos
            </button>

            {AUTHORIZED_EMAILS.map((email) => (
              <button
                key={email}
                type="button"
                data-testid="justifications-filter-user"
                data-user-email={email}
                onClick={() => setJustificationsFilter(email)}
                aria-pressed={justificationsFilter === email}
                className={`min-h-[44px] min-w-[88px] max-w-full flex-1 truncate rounded-xl px-2 text-xs font-semibold transition-colors ${
                  justificationsFilter === email
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {resolveProfileName(email)}
              </button>
            ))}
          </div>

          <div data-testid="adj-justifications-list" className="space-y-3">
            {justifiedEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
                <ClipboardList
                  className="mx-auto mb-2 h-6 w-6 text-slate-400"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-700">
                  Nenhum ponto justificado encontrado.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Apenas pontos editados ou lançados manualmente aparecem aqui.
                  Pontos batidos normalmente não entram nesta lista.
                </p>
              </div>
            ) : (
              justifiedEntries.map((entry) => {
                const entryType = entry.adjustmentType ?? 'edited';
                const isForgotten = entryType === 'manual_forgotten';
                const entryTasks = resolveEntryTasks(entry);
                const ownerName = resolveProfileName(entry.userEmail);
                const adjusterName = entry.adjustedByEmail
                  ? resolveProfileName(entry.adjustedByEmail)
                  : null;

                return (
                  <article
                    key={entry.id}
                    data-testid="justification-card"
                    data-adjustment-type={entryType}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 break-words text-base font-bold text-slate-900">
                        {ownerName}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          isForgotten
                            ? 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200'
                            : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200'
                        }`}
                      >
                        {isForgotten ? 'Ponto esquecido' : 'Ponto ajustado'}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {entryTasks.map((task) => (
                        <span
                          key={task.id}
                          className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-900"
                        >
                          {task.name}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <p className="font-semibold text-slate-800">
                        Horário final: {formatDateTimePtBr(entry.startAt)}
                        {entry.endAt !== null
                          ? ` – ${formatDateTimePtBr(entry.endAt)}`
                          : ''}
                        {' · '}
                        <span className="text-teal-800">
                          {formatDuration(entry.durationSeconds ?? 0)}
                        </span>
                      </p>

                      {entry.originalStartAt !== null && (
                        <p className="flex items-start gap-1 text-slate-500">
                          <History
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Original:{' '}
                            {formatDateTimePtBr(entry.originalStartAt)}
                            {entry.originalEndAt !== null
                              ? ` – ${formatDateTimePtBr(entry.originalEndAt)}`
                              : ' (estava em aberto)'}
                          </span>
                        </p>
                      )}

                      {adjusterName && (
                        <p className="flex items-start gap-1 text-slate-500">
                          <UserCheck
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Registrado por {adjusterName}
                            {entry.adjustedAt
                              ? ` em ${formatDateTimePtBr(entry.adjustedAt)}`
                              : ''}
                          </span>
                        </p>
                      )}
                    </div>

                    {entry.justification && (
                      <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Justificativa
                        </p>
                        <p className="mt-0.5 break-words text-sm text-slate-800">
                          {entry.justification}
                        </p>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
