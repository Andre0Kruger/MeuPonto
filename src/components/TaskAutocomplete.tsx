import { Plus, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  filterActiveTasks,
  findDuplicateTask,
  sanitizeTaskDisplayName,
} from '../domain/taskNormalization';
import type { TaskItem, TaskSnapshot } from '../domain/types';

interface TaskAutocompleteProps {
  tasks: TaskItem[];
  selectedTasks: TaskSnapshot[];
  onChange: (nextSelected: TaskSnapshot[]) => void;
  onCreateTask: (name: string) => Promise<TaskItem>;
  onReactivateTask?: (taskId: string) => Promise<TaskItem>;
  testIdPrefix?: string;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function TaskAutocomplete({
  tasks,
  selectedTasks,
  onChange,
  onCreateTask,
  onReactivateTask,
  testIdPrefix = 'task-picker',
  label = 'Tarefas do ponto',
  placeholder = 'Pesquisar ou criar tarefa...',
  disabled = false,
  className = '',
}: TaskAutocompleteProps) {
  const [query, setQuery] = useState<string>('');
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedIds = useMemo(
    () => selectedTasks.map((item) => item.id),
    [selectedTasks],
  );
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredActiveTasks = useMemo(
    () => filterActiveTasks(tasks, query, selectedIds),
    [tasks, query, selectedIds],
  );

  const cleanedQuery = sanitizeTaskDisplayName(query);
  const exactDuplicate = useMemo(
    () => (cleanedQuery ? findDuplicateTask(tasks, cleanedQuery) : undefined),
    [tasks, cleanedQuery],
  );

  const canCreateInline = cleanedQuery.length > 0 && !exactDuplicate;
  const matchedInactiveTask =
    cleanedQuery.length > 0 && exactDuplicate && !exactDuplicate.active
      ? exactDuplicate
      : undefined;
  const matchedAlreadySelectedActive =
    cleanedQuery.length > 0 &&
    exactDuplicate &&
    exactDuplicate.active &&
    selectedIdSet.has(exactDuplicate.id)
      ? exactDuplicate
      : undefined;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleOutsidePointer = (event: MouseEvent | PointerEvent) => {
      const target = event.target;
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointer);
    document.addEventListener('mousedown', handleOutsidePointer);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      document.removeEventListener('mousedown', handleOutsidePointer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectTask = (task: TaskItem) => {
    if (disabled || selectedIdSet.has(task.id)) {
      return;
    }
    onChange([...selectedTasks, { id: task.id, name: task.name }]);
    setQuery('');
    setErrorMessage(null);
    setIsOpen(false);
  };

  const handleRemoveChip = (taskId: string) => {
    if (disabled) {
      return;
    }
    onChange(selectedTasks.filter((item) => item.id !== taskId));
    setErrorMessage(null);
  };

  const handleCreateAndSelect = async () => {
    if (disabled || isMutating || !canCreateInline) {
      return;
    }
    setIsMutating(true);
    setErrorMessage(null);
    try {
      const created = await onCreateTask(cleanedQuery);
      if (!selectedIdSet.has(created.id)) {
        onChange([...selectedTasks, { id: created.id, name: created.name }]);
      }
      setQuery('');
      setIsOpen(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível criar a tarefa.',
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleReactivateAndSelect = async (task: TaskItem) => {
    if (disabled || isMutating || !onReactivateTask) {
      return;
    }
    setIsMutating(true);
    setErrorMessage(null);
    try {
      const reactivated = await onReactivateTask(task.id);
      if (!selectedIdSet.has(reactivated.id)) {
        onChange([
          ...selectedTasks,
          { id: reactivated.id, name: reactivated.name },
        ]);
      }
      setQuery('');
      setIsOpen(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível reativar a tarefa.',
      );
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {label && (
        <label
          htmlFor={`${testIdPrefix}-input`}
          className="mb-1.5 block text-sm font-semibold text-slate-800"
        >
          {label}
        </label>
      )}

      {selectedTasks.length > 0 && (
        <div
          data-testid={`${testIdPrefix}-chips`}
          className="mb-2.5 flex flex-wrap gap-2"
        >
          {selectedTasks.map((task) => (
            <span
              key={task.id}
              data-testid={`${testIdPrefix}-chip`}
              data-task-name={task.name}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 py-1 pr-1.5 pl-3 text-sm font-medium text-teal-900"
            >
              <span className="truncate">{task.name}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleRemoveChip(task.id)}
                aria-label={`Remover ${task.name}`}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-teal-700 transition-colors hover:bg-teal-200/70 disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={`${testIdPrefix}-input`}
          data-testid={`${testIdPrefix}-input`}
          type="text"
          value={query}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          aria-expanded={isOpen}
          aria-controls={`${testIdPrefix}-dropdown`}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
            setErrorMessage(null);
          }}
          className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none disabled:bg-slate-100"
        />
      </div>

      {errorMessage && (
        <p
          data-testid={`${testIdPrefix}-error`}
          role="alert"
          className="mt-1.5 text-xs font-medium text-red-600"
        >
          {errorMessage}
        </p>
      )}

      {isOpen && !disabled && (
        <div
          id={`${testIdPrefix}-dropdown`}
          data-testid={`${testIdPrefix}-dropdown`}
          role="listbox"
          className="absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
        >
          {filteredActiveTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              data-testid={`${testIdPrefix}-option`}
              data-task-name={task.name}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handleSelectTask(task)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-800 transition-colors hover:bg-teal-50 hover:text-teal-900"
            >
              <span className="truncate">{task.name}</span>
            </button>
          ))}

          {canCreateInline && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-create-option`}
              disabled={isMutating}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void handleCreateAndSelect()}
              className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-teal-700 transition-colors hover:bg-teal-50 disabled:opacity-60"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                + Criar e selecionar &quot;{cleanedQuery}&quot;
              </span>
            </button>
          )}

          {matchedInactiveTask && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
              <p className="font-medium">
                A tarefa &quot;{matchedInactiveTask.name}&quot; já existe como
                inativa.
              </p>
              {onReactivateTask && (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-reactivate-option`}
                  disabled={isMutating}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void handleReactivateAndSelect(matchedInactiveTask)}
                  className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Reativar e selecionar &quot;{matchedInactiveTask.name}&quot;</span>
                </button>
              )}
            </div>
          )}

          {matchedAlreadySelectedActive && (
            <p className="px-3 py-2 text-xs font-medium text-slate-500">
              &quot;{matchedAlreadySelectedActive.name}&quot; já foi selecionada.
            </p>
          )}

          {filteredActiveTasks.length === 0 &&
            !canCreateInline &&
            !matchedInactiveTask &&
            !matchedAlreadySelectedActive && (
              <p className="px-3 py-2.5 text-xs text-slate-500">
                Nenhuma tarefa ativa encontrada. Digite para criar uma nova.
              </p>
            )}
        </div>
      )}
    </div>
  );
}
