import { describe, expect, it } from 'vitest';
import {
  filterActiveTasks,
  findDuplicateTask,
  normalizeTaskName,
  sanitizeTaskDisplayName,
  validateTaskName,
} from '../../src/domain/taskNormalization';
import type { TaskItem } from '../../src/domain/types';

function createTask(overrides: Partial<TaskItem> & { id: string; name: string }): TaskItem {
  return {
    id: overrides.id,
    name: overrides.name,
    nameNormalized: overrides.nameNormalized ?? normalizeTaskName(overrides.name),
    active: overrides.active ?? true,
    createdAt: overrides.createdAt ?? 1700000000000,
    updatedAt: overrides.updatedAt ?? 1700000000000,
    createdByEmail: overrides.createdByEmail ?? 'admin@example.com',
  };
}

describe('Normalização e Filtro de Tarefas (RF-003, RF-005, CC-006, CC-007)', () => {
  describe('normalizeTaskName e sanitizeTaskDisplayName', () => {
    it('remove acentos, ignora maiúsculas/minúsculas e colapsa espaços múltiplos', () => {
      expect(normalizeTaskName('Lavar louça')).toBe('lavar louca');
      expect(normalizeTaskName('  lavar   LOUÇA  ')).toBe('lavar louca');
      expect(normalizeTaskName('Passar   Pano  no  Chão')).toBe('passar pano no chao');
      expect(normalizeTaskName('Água, Pão & Café')).toBe('agua, pao & cafe');
    });

    it('limpa espaços extras preservando acentuação e capitalização para exibição', () => {
      expect(sanitizeTaskDisplayName('  Lavar   louça  ')).toBe('Lavar louça');
    });
  });

  describe('validateTaskName', () => {
    it('aceita nome válido e rejeita vazio ou somente espaços', () => {
      expect(validateTaskName('Lavar louça').valid).toBe(true);
      expect(validateTaskName('').valid).toBe(false);
      expect(validateTaskName('    ').valid).toBe(false);
    });
  });

  describe('filterActiveTasks (CC-007)', () => {
    const catalog: TaskItem[] = [
      createTask({ id: 't1', name: 'Lavar louça', active: true }),
      createTask({ id: 't2', name: 'Limpar fogão', active: true }),
      createTask({ id: 't3', name: 'Passar pano', active: false }),
    ];

    it('encontra tarefa por substring ignorando acentos e casing ("louca" -> "Lavar louça")', () => {
      const result = filterActiveTasks(catalog, 'louca');
      expect(result.map((t) => t.id)).toEqual(['t1']);
    });

    it('nunca retorna tarefas inativas (active: false), mesmo com query correspondente', () => {
      expect(filterActiveTasks(catalog, 'Passar')).toEqual([]);
      expect(filterActiveTasks(catalog, '').map((t) => t.id)).toEqual(['t1', 't2']);
    });

    it('remove tarefas já selecionadas informadas em excludeIds', () => {
      const result = filterActiveTasks(catalog, '', ['t1']);
      expect(result.map((t) => t.id)).toEqual(['t2']);
    });
  });

  describe('findDuplicateTask (CC-006)', () => {
    const catalog: TaskItem[] = [
      createTask({ id: 't1', name: 'Lavar louça', active: true }),
      createTask({ id: 't2', name: 'Passar pano', active: false }),
    ];

    it('detecta duplicata ativa com espaços extras e casing diferente', () => {
      const match = findDuplicateTask(catalog, '  lavar   LOUÇA  ');
      expect(match?.id).toBe('t1');
    });

    it('detecta duplicata mesmo quando a tarefa existente está inativa', () => {
      const match = findDuplicateTask(catalog, 'PASSAR  PANO');
      expect(match?.id).toBe('t2');
      expect(match?.active).toBe(false);
    });

    it('ignora o próprio id durante renomeação, mas continua bloqueando colisão com outra tarefa', () => {
      expect(findDuplicateTask(catalog, 'LAVAR LOUÇA', 't1')).toBeUndefined();
      expect(findDuplicateTask(catalog, 'Passar pano', 't1')?.id).toBe('t2');
    });

    it('retorna undefined quando não há colisão no catálogo', () => {
      expect(findDuplicateTask(catalog, 'Limpar fogão')).toBeUndefined();
    });
  });
});
