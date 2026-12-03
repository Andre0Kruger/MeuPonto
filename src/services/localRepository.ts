import {
  UNAUTHORIZED_EMAIL_ERROR,
  getDefaultProfile,
  isAuthorizedEmail,
  normalizeEmail,
  validateDisplayName,
} from '../domain/auth';
import { validateAdjustmentInput } from '../domain/entryValidation';
import {
  findDuplicateTask,
  normalizeTaskName,
  sanitizeTaskDisplayName,
  validateTaskName,
} from '../domain/taskNormalization';
import type {
  TaskItem,
  TaskSnapshot,
  TimeEntry,
  UserProfile,
} from '../domain/types';
import type { AppRepository, SessionUser } from './contracts';
import {
  STORAGE_KEYS,
  notifyLocalTopic,
  readJsonStorage,
  subscribeLocalTopic,
  writeJsonStorage,
} from './localStorageKeys';

function generateLocalId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function deduplicateTaskSnapshots(tasks: TaskSnapshot[]): TaskSnapshot[] {
  const seen = new Set<string>();
  const unique: TaskSnapshot[] = [];

  for (const task of tasks) {
    if (!task.id || seen.has(task.id)) {
      continue;
    }
    seen.add(task.id);
    unique.push({ id: task.id, name: task.name });
  }

  return unique;
}

function readSnapshot() {
  const profiles = readJsonStorage<UserProfile[]>(STORAGE_KEYS.profiles, []);
  const tasks = readJsonStorage<TaskItem[]>(STORAGE_KEYS.tasks, []).sort(
    (a, b) => a.name.localeCompare(b.name, 'pt-BR'),
  );
  const entries = readJsonStorage<TimeEntry[]>(STORAGE_KEYS.entries, []).sort(
    (a, b) => b.startAt - a.startAt,
  );

  return { profiles, tasks, entries };
}

export class LocalRepository implements AppRepository {
  subscribeAll(
    onUpdate: (data: {
      profiles: UserProfile[];
      tasks: TaskItem[];
      entries: TimeEntry[];
    }) => void,
  ): () => void {
    onUpdate(readSnapshot());

    return subscribeLocalTopic(
      'data',
      [STORAGE_KEYS.profiles, STORAGE_KEYS.tasks, STORAGE_KEYS.entries],
      () => {
        onUpdate(readSnapshot());
      },
    );
  }

  async ensureProfile(user: SessionUser): Promise<UserProfile> {
    const email = normalizeEmail(user.email);
    if (!isAuthorizedEmail(email)) {
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    const profiles = readJsonStorage<UserProfile[]>(STORAGE_KEYS.profiles, []);
    const index = profiles.findIndex(
      (item) => normalizeEmail(item.email) === email,
    );

    if (index >= 0) {
      const existing = profiles[index];
      if (existing.uid !== user.uid) {
        const synced: UserProfile = {
          ...existing,
          email,
          uid: user.uid,
          updatedAt: Date.now(),
        };
        profiles[index] = synced;
        writeJsonStorage(STORAGE_KEYS.profiles, profiles);
        notifyLocalTopic('data');
        return synced;
      }
      return existing;
    }

    const created = getDefaultProfile(email, user.uid, Date.now());
    profiles.push(created);
    writeJsonStorage(STORAGE_KEYS.profiles, profiles);
    notifyLocalTopic('data');
    return created;
  }

  async updateProfileName(
    email: string,
    displayName: string,
  ): Promise<UserProfile> {
    const normalizedEmail = normalizeEmail(email);
    if (!isAuthorizedEmail(normalizedEmail)) {
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    const validation = validateDisplayName(displayName);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const profiles = readJsonStorage<UserProfile[]>(STORAGE_KEYS.profiles, []);
    const index = profiles.findIndex(
      (item) => normalizeEmail(item.email) === normalizedEmail,
    );

    const base =
      index >= 0
        ? profiles[index]
        : getDefaultProfile(normalizedEmail, null);

    const updated: UserProfile = {
      ...base,
      email: normalizedEmail,
      displayName: displayName.trim(),
      updatedAt: Date.now(),
    };

    if (index >= 0) {
      profiles[index] = updated;
    } else {
      profiles.push(updated);
    }

    writeJsonStorage(STORAGE_KEYS.profiles, profiles);
    notifyLocalTopic('data');
    return updated;
  }

  async createTask(name: string, actorEmail: string): Promise<TaskItem> {
    const validation = validateTaskName(name);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const cleanName = sanitizeTaskDisplayName(name);
    const nameNormalized = normalizeTaskName(cleanName);
    const tasks = readJsonStorage<TaskItem[]>(STORAGE_KEYS.tasks, []);

    const duplicate = findDuplicateTask(tasks, cleanName);
    if (duplicate) {
      if (!duplicate.active) {
        throw new Error(
          `Já existe uma tarefa inativa chamada "${duplicate.name}". Reative-a em vez de duplicar.`,
        );
      }
      throw new Error(`A tarefa "${duplicate.name}" já existe.`);
    }

    const now = Date.now();
    const item: TaskItem = {
      id: generateLocalId(),
      name: cleanName,
      nameNormalized,
      active: true,
      createdAt: now,
      updatedAt: now,
      createdByEmail: normalizeEmail(actorEmail),
    };

    tasks.push(item);
    writeJsonStorage(STORAGE_KEYS.tasks, tasks);
    notifyLocalTopic('data');
    return item;
  }

  async renameTask(taskId: string, newName: string): Promise<TaskItem> {
    const validation = validateTaskName(newName);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const cleanName = sanitizeTaskDisplayName(newName);
    const nameNormalized = normalizeTaskName(cleanName);
    const tasks = readJsonStorage<TaskItem[]>(STORAGE_KEYS.tasks, []);
    const index = tasks.findIndex((item) => item.id === taskId);

    if (index < 0) {
      throw new Error('Tarefa não encontrada.');
    }

    const duplicate = findDuplicateTask(tasks, cleanName, taskId);
    if (duplicate) {
      throw new Error(`Já existe uma tarefa chamada "${duplicate.name}".`);
    }

    const updated: TaskItem = {
      ...tasks[index],
      name: cleanName,
      nameNormalized,
      updatedAt: Date.now(),
    };

    tasks[index] = updated;
    writeJsonStorage(STORAGE_KEYS.tasks, tasks);
    notifyLocalTopic('data');
    return updated;
  }

  async setTaskActive(taskId: string, active: boolean): Promise<TaskItem> {
    const tasks = readJsonStorage<TaskItem[]>(STORAGE_KEYS.tasks, []);
    const index = tasks.findIndex((item) => item.id === taskId);

    if (index < 0) {
      throw new Error('Tarefa não encontrada.');
    }

    const updated: TaskItem = {
      ...tasks[index],
      active,
      updatedAt: Date.now(),
    };

    tasks[index] = updated;
    writeJsonStorage(STORAGE_KEYS.tasks, tasks);
    notifyLocalTopic('data');
    return updated;
  }

  async deleteTask(taskId: string): Promise<void> {
    const entries = readJsonStorage<TimeEntry[]>(STORAGE_KEYS.entries, []);
    const hasLinkedEntries = entries.some((entry) =>
      entry.taskIds.includes(taskId),
    );

    if (hasLinkedEntries) {
      throw new Error(
        'Essa tarefa já tem pontos registrados; use Inativar para tirá-la da lista sem mexer nos relatórios.',
      );
    }

    const tasks = readJsonStorage<TaskItem[]>(STORAGE_KEYS.tasks, []);
    const filtered = tasks.filter((task) => task.id !== taskId);
    writeJsonStorage(STORAGE_KEYS.tasks, filtered);
    notifyLocalTopic('data');
  }

  async startTimeEntry(input: {
    userId: string;
    userEmail: string;
    tasks: TaskSnapshot[];
    startAt?: number;
  }): Promise<TimeEntry> {
    const userEmail = normalizeEmail(input.userEmail);
    if (!isAuthorizedEmail(userEmail)) {
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    const uniqueTasks = deduplicateTaskSnapshots(input.tasks);
    if (uniqueTasks.length === 0) {
      throw new Error('Selecione pelo menos uma tarefa para iniciar o ponto.');
    }

    const entries = readJsonStorage<TimeEntry[]>(STORAGE_KEYS.entries, []);
    const hasOpenEntry = entries.some(
      (entry) =>
        normalizeEmail(entry.userEmail) === userEmail &&
        entry.status === 'open',
    );

    if (hasOpenEntry) {
      throw new Error('Já existe um ponto em andamento para este usuário.');
    }

    const now = Date.now();
    const startAt = input.startAt ?? now;
    const entry: TimeEntry = {
      id: generateLocalId(),
      userId: input.userId || userEmail,
      userEmail,
      taskIds: uniqueTasks.map((item) => item.id),
      taskSnapshots: uniqueTasks,
      startAt,
      endAt: null,
      durationSeconds: null,
      status: 'open',
      hasAdjustment: false,
      adjustmentType: null,
      justification: null,
      originalStartAt: null,
      originalEndAt: null,
      adjustedAt: null,
      adjustedByEmail: null,
      createdAt: now,
      updatedAt: now,
    };

    entries.push(entry);
    writeJsonStorage(STORAGE_KEYS.entries, entries);
    notifyLocalTopic('data');
    return entry;
  }

  async stopTimeEntry(entryId: string, endAt?: number): Promise<TimeEntry> {
    const entries = readJsonStorage<TimeEntry[]>(STORAGE_KEYS.entries, []);
    const index = entries.findIndex((item) => item.id === entryId);

    if (index < 0) {
      throw new Error('Ponto não encontrado.');
    }

    const existing = entries[index];
    if (existing.status === 'closed') {
      throw new Error('Este ponto já foi encerrado.');
    }

    const now = Date.now();
    const resolvedEndAt = endAt ?? now;
    const durationSeconds = Math.max(
      1,
      Math.round((resolvedEndAt - existing.startAt) / 1000),
    );

    const updated: TimeEntry = {
      ...existing,
      endAt: resolvedEndAt,
      durationSeconds,
      status: 'closed',
      updatedAt: now,
    };

    entries[index] = updated;
    writeJsonStorage(STORAGE_KEYS.entries, entries);
    notifyLocalTopic('data');
    return updated;
  }

  async adjustTimeEntry(input: {
    entryId: string;
    startAt: number;
    endAt: number;
    tasks: TaskSnapshot[];
    justification: string;
    adjustedByEmail: string;
  }): Promise<TimeEntry> {
    const entries = readJsonStorage<TimeEntry[]>(STORAGE_KEYS.entries, []);
    const index = entries.findIndex((item) => item.id === input.entryId);

    if (index < 0) {
      throw new Error('Ponto não encontrado.');
    }

    const existing = entries[index];
    const uniqueTasks = deduplicateTaskSnapshots(input.tasks);
    const taskIds = uniqueTasks.map((item) => item.id);

    const validation = validateAdjustmentInput({
      startAt: input.startAt,
      endAt: input.endAt,
      taskIds,
      justification: input.justification,
      userEmail: existing.userEmail,
      existingEntries: entries,
      editingEntryId: existing.id,
    });

    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const now = Date.now();
    const durationSeconds = Math.max(
      1,
      Math.round((input.endAt - input.startAt) / 1000),
    );
    const updated: TimeEntry = {
      ...existing,
      startAt: input.startAt,
      endAt: input.endAt,
      durationSeconds,
      taskIds,
      taskSnapshots: uniqueTasks,
      status: 'closed',
      hasAdjustment: true,
      adjustmentType: 'edited',
      justification: input.justification.trim(),
      originalStartAt: existing.hasAdjustment
        ? existing.originalStartAt
        : existing.startAt,
      originalEndAt: existing.hasAdjustment
        ? existing.originalEndAt
        : existing.endAt,
      adjustedAt: now,
      adjustedByEmail: normalizeEmail(input.adjustedByEmail),
      updatedAt: now,
    };

    entries[index] = updated;
    writeJsonStorage(STORAGE_KEYS.entries, entries);
    notifyLocalTopic('data');
    return updated;
  }

  async createForgottenTimeEntry(input: {
    targetUserEmail: string;
    startAt: number;
    endAt: number;
    tasks: TaskSnapshot[];
    justification: string;
    adjustedByEmail: string;
  }): Promise<TimeEntry> {
    const targetEmail = normalizeEmail(input.targetUserEmail);
    if (!isAuthorizedEmail(targetEmail)) {
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    const entries = readJsonStorage<TimeEntry[]>(STORAGE_KEYS.entries, []);
    const profiles = readJsonStorage<UserProfile[]>(STORAGE_KEYS.profiles, []);
    const uniqueTasks = deduplicateTaskSnapshots(input.tasks);
    const taskIds = uniqueTasks.map((item) => item.id);

    const validation = validateAdjustmentInput({
      startAt: input.startAt,
      endAt: input.endAt,
      taskIds,
      justification: input.justification,
      userEmail: targetEmail,
      existingEntries: entries,
    });

    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const profile = profiles.find(
      (item) => normalizeEmail(item.email) === targetEmail,
    );
    const now = Date.now();
    const durationSeconds = Math.max(
      1,
      Math.round((input.endAt - input.startAt) / 1000),
    );

    const entry: TimeEntry = {
      id: generateLocalId(),
      userId: profile?.uid || targetEmail,
      userEmail: targetEmail,
      taskIds,
      taskSnapshots: uniqueTasks,
      startAt: input.startAt,
      endAt: input.endAt,
      durationSeconds,
      status: 'closed',
      hasAdjustment: true,
      adjustmentType: 'manual_forgotten',
      justification: input.justification.trim(),
      originalStartAt: null,
      originalEndAt: null,
      adjustedAt: now,
      adjustedByEmail: normalizeEmail(input.adjustedByEmail),
      createdAt: now,
      updatedAt: now,
    };

    entries.push(entry);
    writeJsonStorage(STORAGE_KEYS.entries, entries);
    notifyLocalTopic('data');
    return entry;
  }
}
