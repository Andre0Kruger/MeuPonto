import { normalizeEmail } from './auth';
import type { TimeEntry, ValidationResult } from './types';

export interface OverlapCheckInput {
  userEmail: string;
  startAt: number;
  endAt: number;
  existingEntries: TimeEntry[];
  editingEntryId?: string;
}

export interface AdjustmentValidationInput {
  startAt: number;
  endAt: number;
  taskIds: string[];
  justification: string;
  userEmail: string;
  existingEntries: TimeEntry[];
  editingEntryId?: string;
}

export function hasTimeOverlap({
  userEmail,
  startAt,
  endAt,
  existingEntries,
  editingEntryId,
}: OverlapCheckInput): boolean {
  const targetEmail = normalizeEmail(userEmail);

  for (const entry of existingEntries) {
    if (editingEntryId && entry.id === editingEntryId) {
      continue;
    }
    if (entry.status !== 'closed') {
      continue;
    }
    if (normalizeEmail(entry.userEmail) !== targetEmail) {
      continue;
    }

    const existingEnd =
      entry.endAt ??
      (entry.durationSeconds !== null
        ? entry.startAt + entry.durationSeconds * 1000
        : null);

    if (existingEnd === null) {
      continue;
    }

    // Sobreposição estrita permite intervalos com bordas encostadas (ex: 18:00-19:00 e 19:00-20:00).
    if (startAt < existingEnd && endAt > entry.startAt) {
      return true;
    }
  }

  return false;
}

export function validateAdjustmentInput({
  startAt,
  endAt,
  taskIds,
  justification,
  userEmail,
  existingEntries,
  editingEntryId,
}: AdjustmentValidationInput): ValidationResult {
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) {
    return {
      valid: false,
      error: 'Informe horários válidos de início e término.',
    };
  }

  if (endAt <= startAt) {
    return {
      valid: false,
      error: 'O horário de término deve ser maior que o horário de início.',
    };
  }

  if (taskIds.length < 1) {
    return {
      valid: false,
      error: 'Selecione pelo menos uma tarefa.',
    };
  }

  if (justification.trim().length < 3) {
    return {
      valid: false,
      error: 'Informe uma justificativa com pelo menos 3 caracteres.',
    };
  }

  if (
    hasTimeOverlap({
      userEmail,
      startAt,
      endAt,
      existingEntries,
      editingEntryId,
    })
  ) {
    return {
      valid: false,
      error: 'Esse horário se sobrepõe a outro ponto fechado da mesma pessoa.',
    };
  }

  return { valid: true };
}
