import { Check, Pencil, Plus, Power, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { findDuplicateTask, validateTaskName } from '../domain/taskNormalization';
import type { TaskItem } from '../domain/types';
import { useAppData } from '../hooks/useAppData';

type TaskFilter = 'all' | 'active' | 'inactive';

export function TasksPage() {
  const { tasks, entries, createTask, renameTask, setTaskActive, deleteTask } =
    useAppData();

  const [filter, setFilter] = useState<TaskFilter>('all');
  const [newTaskName, setNewTaskName] = useState<string>('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState<boolean>(false);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<string>('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isRenaming, setIsRenaming] = useState<boolean>(false);

  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const [deleteCandidate, setDeleteCandidate] = useState<TaskItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const usageCountByTaskId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      for (const taskId of entry.taskIds) {
        counts.set(taskId, (counts.get(taskId) ?? 0) + 1);
      }
    }
    return counts;
  }, [entries]);

  const filteredTasks = useMemo(() => {
    if (filter === 'active') {
      return tasks.filter((task) => task.active);
    }
    if (filter === 'inactive') {
      return tasks.filter((task) => !task.active);
    }
    return tasks;
  }, [filter, tasks]);

  useEffect(() => {
    if (!deleteCandidate) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isDeleting) {
        setDeleteCandidate(null);
        setDeleteError(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [deleteCandidate, isDeleting]);

  const handleCreateTask = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError(null);

    const validation = validateTaskName(newTaskName);
    if (!validation.valid) {
      setCreateError(validation.error ?? 'Informe o nome da tarefa.');
      return;
    }

    setIsCreating(true);
    try {
      await createTask(newTaskName);
      setNewTaskName('');
    } catch (error) {
      setCreateError(
        error instanceof Error
          ? error.message
          : 'Não foi possível criar a tarefa.',
      );
    } finally {
      setIsCreating(false);
    }
  };

  const startRename = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setEditingName(task.name);
    setRenameError(null);
  };

  const cancelRename = () => {
    setEditingTaskId(null);
    setEditingName('');
    setRenameError(null);
  };

  const handleSaveRename = async (task: TaskItem) => {
    setRenameError(null);

    const validation = validateTaskName(editingName);
    if (!validation.valid) {
      setRenameError(validation.error ?? 'Informe um nome válido.');
      return;
    }

    const duplicate = findDuplicateTask(tasks, editingName, task.id);
    if (duplicate) {
      setRenameError(`Já existe uma tarefa chamada "${duplicate.name}".`);
      return;
    }

    setIsRenaming(true);
    try {
      await renameTask(task.id, editingName);
      cancelRename();
    } catch (error) {
      setRenameError(
        error instanceof Error
          ? error.message
          : 'Não foi possível renomear a tarefa.',
      );
    } finally {
      setIsRenaming(false);
    }
  };

  const handleToggleActive = async (task: TaskItem) => {
    if (togglingTaskId) {
      return;
    }
    setTogglingTaskId(task.id);
    setToggleError(null);
    try {
      await setTaskActive(task.id, !task.active);
    } catch (error) {
      setToggleError(
        error instanceof Error
          ? error.message
          : 'Não foi possível atualizar o status da tarefa.',
      );
    } finally {
      setTogglingTaskId(null);
    }
  };

  const openDeleteDialog = (task: TaskItem) => {
    setDeleteCandidate(task);
    setDeleteError(null);
  };

  const closeDeleteDialog = () => {
    if (isDeleting) {
      return;
    }
    setDeleteCandidate(null);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteCandidate || isDeleting) {
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteTask(deleteCandidate.id);
      setDeleteCandidate(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : 'Não foi possível excluir a tarefa.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleInactivateFromDialog = async () => {
    if (!deleteCandidate || isDeleting) {
      return;
    }
    setIsDeleting(true);
    try {
      await setTaskActive(deleteCandidate.id, false);
      setDeleteCandidate(null);
      setDeleteError(null);
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : 'Não foi possível inativar a tarefa.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const candidateUsageCount = deleteCandidate
    ? (usageCountByTaskId.get(deleteCandidate.id) ?? 0)
    : 0;
  const candidateHasHistory = candidateUsageCount > 0;

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <h1 className="mb-3 text-lg font-bold text-slate-900">
          Gerenciar Tarefas
        </h1>

        <form onSubmit={handleCreateTask} noValidate className="flex gap-2">
          <input
            type="text"
            data-testid="tasks-create-input"
            value={newTaskName}
            disabled={isCreating}
            onChange={(event) => {
              setNewTaskName(event.target.value);
              setCreateError(null);
            }}
            placeholder="Nova tarefa (ex.: Lavar louça)"
            className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
          />
          <button
            type="submit"
            data-testid="tasks-create-btn"
            disabled={isCreating}
            className="flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Adicionar</span>
          </button>
        </form>

        {createError && (
          <p
            data-testid="tasks-create-error"
            role="alert"
            className="mt-2 text-xs font-medium text-red-600"
          >
            {createError}
          </p>
        )}
      </section>

      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1">
        <button
          type="button"
          data-testid="tasks-filter-all"
          onClick={() => setFilter('all')}
          className={`min-h-[44px] rounded-xl px-2 text-sm font-semibold transition-colors ${
            filter === 'all'
              ? 'bg-white text-teal-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Todas
        </button>
        <button
          type="button"
          data-testid="tasks-filter-active"
          onClick={() => setFilter('active')}
          className={`min-h-[44px] rounded-xl px-2 text-sm font-semibold transition-colors ${
            filter === 'active'
              ? 'bg-white text-teal-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Ativas
        </button>
        <button
          type="button"
          data-testid="tasks-filter-inactive"
          onClick={() => setFilter('inactive')}
          className={`min-h-[44px] rounded-xl px-2 text-sm font-semibold transition-colors ${
            filter === 'inactive'
              ? 'bg-white text-teal-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Inativas
        </button>
      </div>

      {toggleError && (
        <p
          data-testid="tasks-action-error"
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
        >
          {toggleError}
        </p>
      )}

      {filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Nenhuma tarefa encontrada neste filtro.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filteredTasks.map((task) => {
            const isEditing = editingTaskId === task.id;
            const usageCount = usageCountByTaskId.get(task.id) ?? 0;

            return (
              <li
                key={task.id}
                data-testid="task-row"
                data-task-name={task.name}
                data-task-active={String(task.active)}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      data-testid="task-rename-input"
                      autoFocus
                      value={editingName}
                      disabled={isRenaming}
                      onChange={(event) => {
                        setEditingName(event.target.value);
                        setRenameError(null);
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-teal-500 bg-white px-3 py-2 text-base text-slate-900 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
                    />
                    {renameError && (
                      <p
                        data-testid="task-rename-error"
                        role="alert"
                        className="text-xs font-medium text-red-600"
                      >
                        {renameError}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        data-testid="task-rename-save"
                        disabled={isRenaming}
                        onClick={() => void handleSaveRename(task)}
                        className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Salvar</span>
                      </button>
                      <button
                        type="button"
                        data-testid="task-rename-cancel"
                        disabled={isRenaming}
                        onClick={cancelRename}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Cancelar</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-base font-semibold text-slate-900">
                          {task.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              task.active
                                ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                                : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
                            }`}
                          >
                            {task.active ? 'Ativa' : 'Inativa'}
                          </span>
                          {usageCount > 0 && (
                            <span className="text-xs text-slate-500">
                              {usageCount}{' '}
                              {usageCount === 1
                                ? 'ponto registrado'
                                : 'pontos registrados'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        data-testid="task-rename-btn"
                        onClick={() => startRename(task)}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Renomear</span>
                      </button>

                      <button
                        type="button"
                        data-testid="task-toggle-active-btn"
                        disabled={togglingTaskId === task.id}
                        onClick={() => void handleToggleActive(task)}
                        className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                          task.active
                            ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{task.active ? 'Inativar' : 'Reativar'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="task-delete-btn"
                        onClick={() => openDeleteDialog(task)}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Excluir</span>
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {deleteCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-delete-dialog-title"
          data-testid="task-delete-dialog"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDeleteDialog();
            }
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDeleteDialog();
            }
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h2
              id="task-delete-dialog-title"
              className="text-lg font-bold text-slate-900"
            >
              Excluir tarefa
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-700">
              {deleteCandidate.name}
            </p>

            {candidateHasHistory || deleteError ? (
              <div className="mt-3 space-y-3">
                <p
                  data-testid="task-delete-blocked-msg"
                  className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
                >
                  {deleteError ??
                    'Essa tarefa já tem pontos registrados; use Inativar para tirá-la da lista sem mexer nos relatórios.'}
                </p>

                <div className="flex flex-col gap-2 sm:flex-row-reverse">
                  {deleteCandidate.active && (
                    <button
                      type="button"
                      data-testid="task-delete-inactivate-btn"
                      disabled={isDeleting}
                      onClick={() => void handleInactivateFromDialog()}
                      className="flex min-h-[46px] flex-1 items-center justify-center rounded-xl bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                    >
                      Inativar tarefa
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="task-delete-cancel-btn"
                    disabled={isDeleting}
                    onClick={closeDeleteDialog}
                    className="flex min-h-[46px] flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-4">
                <p className="text-sm text-slate-600">
                  Esta tarefa nunca foi usada em pontos. Deseja excluí-la
                  permanentemente?
                </p>
                <div className="flex flex-col gap-2 sm:flex-row-reverse">
                  <button
                    type="button"
                    data-testid="task-delete-confirm-btn"
                    disabled={isDeleting}
                    onClick={() => void handleConfirmDelete()}
                    className="flex min-h-[46px] flex-1 items-center justify-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    {isDeleting ? 'Excluindo...' : 'Confirmar exclusão'}
                  </button>
                  <button
                    type="button"
                    data-testid="task-delete-cancel-btn"
                    disabled={isDeleting}
                    onClick={closeDeleteDialog}
                    className="flex min-h-[46px] flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
