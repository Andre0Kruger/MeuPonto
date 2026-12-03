import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TaskItem, TimeEntry, UserProfile } from '../../src/domain/types';
import { LocalRepository } from '../../src/services/localRepository';

const PERSON1_EMAIL = 'admin@example.com';
const PERSON2_EMAIL = 'membro@example.com';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

function snapshotOf(repo: LocalRepository): {
  profiles: UserProfile[];
  tasks: TaskItem[];
  entries: TimeEntry[];
} {
  let latest: {
    profiles: UserProfile[];
    tasks: TaskItem[];
    entries: TimeEntry[];
  } = { profiles: [], tasks: [], entries: [] };

  const unsubscribe = repo.subscribeAll((data) => {
    latest = data;
  });
  unsubscribe();
  return latest;
}

describe('LocalRepository — Regras de Negócio e Persistência Local (CC-010, CC-011, CC-013b, CC-017, CC-018)', () => {
  let originalStorageDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      value: new MemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalStorageDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalStorageDescriptor);
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  });

  it('CC-010: impede criar segundo ponto open para o mesmo usuário (MUST NOT)', async () => {
    const repo = new LocalRepository();
    const task = await repo.createTask('Lavar louça', PERSON1_EMAIL);

    const first = await repo.startTimeEntry({
      userId: 'uid-person1',
      userEmail: PERSON1_EMAIL,
      tasks: [{ id: task.id, name: task.name }],
      startAt: 1_700_000_000_000,
    });

    let secondResult: TimeEntry | null = null;
    try {
      secondResult = await repo.startTimeEntry({
        userId: 'uid-person1',
        userEmail: '  ADMIN@example.com  ',
        tasks: [{ id: task.id, name: task.name }],
        startAt: 1_700_000_060_000,
      });
    } catch {
      // Rejeição explícita também cumpre CC-010
    }

    if (secondResult) {
      expect(secondResult.id).toBe(first.id);
    }

    const { entries } = snapshotOf(repo);
    const openForPerson1 = entries.filter(
      (e) => e.userEmail === PERSON1_EMAIL && e.status === 'open',
    );
    expect(openForPerson1).toHaveLength(1);
    expect(openForPerson1[0]?.id).toBe(first.id);
  });

  it('CC-011: permite pontos open simultâneos para Pessoa 1 e Pessoa 2 sem interferência', async () => {
    const repo = new LocalRepository();
    const task = await repo.createTask('Arrumar cama', PERSON1_EMAIL);

    const person1Entry = await repo.startTimeEntry({
      userId: 'uid-person1',
      userEmail: PERSON1_EMAIL,
      tasks: [{ id: task.id, name: task.name }],
      startAt: 1_700_000_000_000,
    });

    const person2Entry = await repo.startTimeEntry({
      userId: 'uid-person2',
      userEmail: PERSON2_EMAIL,
      tasks: [{ id: task.id, name: task.name }],
      startAt: 1_700_000_030_000,
    });

    expect(person1Entry.id).not.toBe(person2Entry.id);

    const { entries } = snapshotOf(repo);
    const openEntries = entries.filter((e) => e.status === 'open');
    expect(openEntries).toHaveLength(2);
    expect(
      openEntries.find((e) => e.userEmail === PERSON1_EMAIL)?.startAt,
    ).toBe(1_700_000_000_000);
    expect(
      openEntries.find((e) => e.userEmail === PERSON2_EMAIL)?.startAt,
    ).toBe(1_700_000_030_000);
  });

  it('CC-013b: bloqueia deleteTask de tarefa vinculada a ponto e permite excluir tarefa sem uso', async () => {
    const repo = new LocalRepository();
    const usedTask = await repo.createTask('Lavar louça', PERSON1_EMAIL);
    const unusedTask = await repo.createTask('Organizar gaveta', PERSON1_EMAIL);

    const entry = await repo.startTimeEntry({
      userId: 'uid-person1',
      userEmail: PERSON1_EMAIL,
      tasks: [{ id: usedTask.id, name: usedTask.name }],
      startAt: 1_700_000_000_000,
    });
    await repo.stopTimeEntry(entry.id, 1_700_000_300_000);

    await expect(repo.deleteTask(usedTask.id)).rejects.toThrow();

    await repo.deleteTask(unusedTask.id);

    const { tasks } = snapshotOf(repo);
    expect(tasks.some((t) => t.id === usedTask.id)).toBe(true);
    expect(tasks.some((t) => t.id === unusedTask.id)).toBe(false);
  });

  it('preserva originalStartAt e originalEndAt no primeiro ajuste e bloqueia ajuste inválido', async () => {
    const repo = new LocalRepository();
    const task = await repo.createTask('Cozinhar', PERSON1_EMAIL);

    const originalStart = new Date(2026, 10, 10, 18, 0, 0, 0).getTime();
    const originalEnd = new Date(2026, 10, 10, 19, 0, 0, 0).getTime();

    const created = await repo.startTimeEntry({
      userId: 'uid-person1',
      userEmail: PERSON1_EMAIL,
      tasks: [{ id: task.id, name: task.name }],
      startAt: originalStart,
    });
    await repo.stopTimeEntry(created.id, originalEnd);

    const firstNewStart = new Date(2026, 10, 10, 18, 15, 0, 0).getTime();
    const firstNewEnd = new Date(2026, 10, 10, 19, 15, 0, 0).getTime();

    const editedOnce = await repo.adjustTimeEntry({
      entryId: created.id,
      startAt: firstNewStart,
      endAt: firstNewEnd,
      tasks: [{ id: task.id, name: task.name }],
      justification: 'Ajuste de horário real',
      adjustedByEmail: PERSON2_EMAIL,
    });

    expect(editedOnce.status).toBe('closed');
    expect(editedOnce.hasAdjustment).toBe(true);
    expect(editedOnce.adjustmentType).toBe('edited');
    expect(editedOnce.originalStartAt).toBe(originalStart);
    expect(editedOnce.originalEndAt).toBe(originalEnd);
    expect(editedOnce.startAt).toBe(firstNewStart);
    expect(editedOnce.endAt).toBe(firstNewEnd);
    expect(editedOnce.durationSeconds).toBe(3600);
    expect(editedOnce.adjustedByEmail).toBe(PERSON2_EMAIL);

    // Segundo ajuste deve manter o originalStartAt/originalEndAt da primeira edição
    const secondNewEnd = new Date(2026, 10, 10, 19, 30, 0, 0).getTime();
    const editedTwice = await repo.adjustTimeEntry({
      entryId: created.id,
      startAt: firstNewStart,
      endAt: secondNewEnd,
      tasks: [{ id: task.id, name: task.name }],
      justification: 'Refinando término exato',
      adjustedByEmail: PERSON1_EMAIL,
    });

    expect(editedTwice.originalStartAt).toBe(originalStart);
    expect(editedTwice.originalEndAt).toBe(originalEnd);
    expect(editedTwice.durationSeconds).toBe(4500);

    // Tentativa inválida não deve alterar dados anteriores
    await expect(
      repo.adjustTimeEntry({
        entryId: created.id,
        startAt: firstNewStart,
        endAt: secondNewEnd,
        tasks: [{ id: task.id, name: task.name }],
        justification: '  ',
        adjustedByEmail: PERSON1_EMAIL,
      }),
    ).rejects.toThrow();

    const { entries } = snapshotOf(repo);
    const persisted = entries.find((e) => e.id === created.id)!;
    expect(persisted.justification).toBe('Refinando término exato');
    expect(persisted.durationSeconds).toBe(4500);
  });

  it('lança ponto esquecido com hasAdjustment true e valida sobreposição', async () => {
    const repo = new LocalRepository();
    const task = await repo.createTask('Cozinhar', PERSON1_EMAIL);

    const startAt = new Date(2026, 10, 9, 19, 0, 0, 0).getTime();
    const endAt = new Date(2026, 10, 9, 20, 0, 0, 0).getTime();

    const forgotten = await repo.createForgottenTimeEntry({
      targetUserEmail: PERSON2_EMAIL,
      startAt,
      endAt,
      tasks: [{ id: task.id, name: task.name }],
      justification: 'Esqueci o celular no quarto',
      adjustedByEmail: PERSON1_EMAIL,
    });

    expect(forgotten.userEmail).toBe(PERSON2_EMAIL);
    expect(forgotten.status).toBe('closed');
    expect(forgotten.durationSeconds).toBe(3600);
    expect(forgotten.hasAdjustment).toBe(true);
    expect(forgotten.adjustmentType).toBe('manual_forgotten');
    expect(forgotten.adjustedByEmail).toBe(PERSON1_EMAIL);

    // Tentar lançar outro ponto sobreposto para Pessoa 2 deve falhar
    await expect(
      repo.createForgottenTimeEntry({
        targetUserEmail: PERSON2_EMAIL,
        startAt: new Date(2026, 10, 9, 19, 30, 0, 0).getTime(),
        endAt: new Date(2026, 10, 9, 20, 30, 0, 0).getTime(),
        tasks: [{ id: task.id, name: task.name }],
        justification: 'Outro lançamento inválido',
        adjustedByEmail: PERSON2_EMAIL,
      }),
    ).rejects.toThrow();
  });
});
