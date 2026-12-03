import type { TaskItem, ValidationResult } from './types';

export function sanitizeTaskDisplayName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function normalizeTaskName(name: string): string {
  return sanitizeTaskDisplayName(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function validateTaskName(name: string): ValidationResult {
  const cleaned = sanitizeTaskDisplayName(name);
  if (cleaned.length === 0) {
    return {
      valid: false,
      error: 'Informe o nome da tarefa.',
    };
  }
  if (cleaned.length > 80) {
    return {
      valid: false,
      error: 'O nome da tarefa deve ter no máximo 80 caracteres.',
    };
  }
  return { valid: true };
}

export function filterActiveTasks(
  tasks: TaskItem[],
  query: string,
  excludeIds: string[] = [],
): TaskItem[] {
  const normalizedQuery = normalizeTaskName(query);
  const excludeSet = new Set(excludeIds);

  return tasks
    .filter((task) => {
      if (!task.active || excludeSet.has(task.id)) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const normalizedTask = task.nameNormalized || normalizeTaskName(task.name);
      return normalizedTask.includes(normalizedQuery);
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function findDuplicateTask(
  tasks: TaskItem[],
  candidateName: string,
  ignoreTaskId?: string,
): TaskItem | undefined {
  const normalizedCandidate = normalizeTaskName(candidateName);
  if (!normalizedCandidate) {
    return undefined;
  }

  return tasks.find((task) => {
    if (ignoreTaskId && task.id === ignoreTaskId) {
      return false;
    }
    const normalizedTask = task.nameNormalized || normalizeTaskName(task.name);
    return normalizedTask === normalizedCandidate;
  });
}
