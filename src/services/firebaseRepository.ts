import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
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
import { getFirebaseDb } from './firebaseClient';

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

export class FirebaseRepository implements AppRepository {
  private readonly inFlightStarts = new Set<string>();

  subscribeAll(
    onUpdate: (data: {
      profiles: UserProfile[];
      tasks: TaskItem[];
      entries: TimeEntry[];
    }) => void,
  ): () => void {
    const db = getFirebaseDb();
    let profiles: UserProfile[] = [];
    let tasks: TaskItem[] = [];
    let entries: TimeEntry[] = [];

    const emit = () => {
      onUpdate({
        profiles: [...profiles],
        tasks: [...tasks],
        entries: [...entries],
      });
    };

    const unsubProfiles = onSnapshot(
      collection(db, 'profiles'),
      (snapshot) => {
        profiles = snapshot.docs.map((item) => item.data() as UserProfile);
        emit();
      },
      (error) => {
        console.error('Erro ao assinar perfis no Firestore:', error);
      },
    );

    const unsubTasks = onSnapshot(
      query(collection(db, 'tasks'), orderBy('name', 'asc')),
      (snapshot) => {
        tasks = snapshot.docs.map((item) => ({
          ...(item.data() as TaskItem),
          id: item.id,
        }));
        emit();
      },
      (error) => {
        console.error('Erro ao assinar tarefas no Firestore:', error);
      },
    );

    const unsubEntries = onSnapshot(
      query(collection(db, 'timeEntries'), orderBy('startAt', 'desc')),
      (snapshot) => {
        entries = snapshot.docs.map((item) => ({
          ...(item.data() as TimeEntry),
          id: item.id,
        }));
        emit();
      },
      (error) => {
        console.error('Erro ao assinar pontos no Firestore:', error);
      },
    );

    return () => {
      unsubProfiles();
      unsubTasks();
      unsubEntries();
    };
  }

  async ensureProfile(user: SessionUser): Promise<UserProfile> {
    const email = normalizeEmail(user.email);
    if (!isAuthorizedEmail(email)) {
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    const db = getFirebaseDb();
    const ref = doc(db, 'profiles', email);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      if (existing.uid !== user.uid) {
        const synced: UserProfile = {
          ...existing,
          email,
          uid: user.uid,
          updatedAt: Date.now(),
        };
        await setDoc(ref, synced, { merge: true });
        return synced;
      }
      return existing;
    }

    const created = getDefaultProfile(email, user.uid, Date.now());
    await setDoc(ref, created);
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

    const db = getFirebaseDb();
    const ref = doc(db, 'profiles', normalizedEmail);
    const snap = await getDoc(ref);
    const base = snap.exists()
      ? (snap.data() as UserProfile)
      : getDefaultProfile(normalizedEmail, null);

    const updated: UserProfile = {
      ...base,
      email: normalizedEmail,
      displayName: displayName.trim(),
      updatedAt: Date.now(),
    };

    await setDoc(ref, updated, { merge: true });
    return updated;
  }

  async createTask(name: string, actorEmail: string): Promise<TaskItem> {
    const validation = validateTaskName(name);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const cleanName = sanitizeTaskDisplayName(name);
    const nameNormalized = normalizeTaskName(cleanName);
    const db = getFirebaseDb();

    const existingSnap = await getDocs(collection(db, 'tasks'));
    const existingTasks = existingSnap.docs.map((item) => ({
      ...(item.data() as TaskItem),
      id: item.id,
    }));

    const duplicate = findDuplicateTask(existingTasks, cleanName);
    if (duplicate) {
      if (!duplicate.active) {
        throw new Error(
          `Já existe uma tarefa inativa chamada "${duplicate.name}". Reative-a em vez de duplicar.`,
        );
      }
      throw new Error(`A tarefa "${duplicate.name}" já existe.`);
    }

    const now = Date.now();
    const ref = doc(collection(db, 'tasks'));
    const item: TaskItem = {
      id: ref.id,
      name: cleanName,
      nameNormalized,
      active: true,
      createdAt: now,
      updatedAt: now,
      createdByEmail: normalizeEmail(actorEmail),
    };

    await setDoc(ref, item);
    return item;
  }

  async renameTask(taskId: string, newName: string): Promise<TaskItem> {
    const validation = validateTaskName(newName);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const cleanName = sanitizeTaskDisplayName(newName);
    const nameNormalized = normalizeTaskName(cleanName);
    const db = getFirebaseDb();

    const tasksSnap = await getDocs(collection(db, 'tasks'));
    const allTasks = tasksSnap.docs.map((item) => ({
      ...(item.data() as TaskItem),
      id: item.id,
    }));

    const current = allTasks.find((item) => item.id === taskId);
    if (!current) {
      throw new Error('Tarefa não encontrada.');
    }

    const duplicate = findDuplicateTask(allTasks, cleanName, taskId);
    if (duplicate) {
      throw new Error(`Já existe uma tarefa chamada "${duplicate.name}".`);
    }

    const updatedAt = Date.now();
    await updateDoc(doc(db, 'tasks', taskId), {
      name: cleanName,
      nameNormalized,
      updatedAt,
    });

    return {
      ...current,
      name: cleanName,
      nameNormalized,
      updatedAt,
    };
  }

  async setTaskActive(taskId: string, active: boolean): Promise<TaskItem> {
    const db = getFirebaseDb();
    const ref = doc(db, 'tasks', taskId);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      throw new Error('Tarefa não encontrada.');
    }

    const updatedAt = Date.now();
    await updateDoc(ref, { active, updatedAt });

    return {
      ...(snap.data() as TaskItem),
      id: snap.id,
      active,
      updatedAt,
    };
  }

  async deleteTask(taskId: string): Promise<void> {
    const db = getFirebaseDb();
    const linkedEntries = await getDocs(
      query(
        collection(db, 'timeEntries'),
        where('taskIds', 'array-contains', taskId),
        limit(1),
      ),
    );

    if (!linkedEntries.empty) {
      throw new Error(
        'Essa tarefa já tem pontos registrados; use Inativar para tirá-la da lista sem mexer nos relatórios.',
      );
    }

    await deleteDoc(doc(db, 'tasks', taskId));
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

    if (this.inFlightStarts.has(userEmail)) {
      throw new Error('Já existe um início de ponto em processamento.');
    }

    this.inFlightStarts.add(userEmail);

    try {
      const db = getFirebaseDb();
      // Consulta em campo único evita exigir índice composto no Firestore.
      const userEntriesSnap = await getDocs(
        query(
          collection(db, 'timeEntries'),
          where('userEmail', '==', userEmail),
        ),
      );

      const hasOpenEntry = userEntriesSnap.docs.some(
        (item) => (item.data() as TimeEntry).status === 'open',
      );
      if (hasOpenEntry) {
        throw new Error('Já existe um ponto em andamento para este usuário.');
      }

      const now = Date.now();
      const startAt = input.startAt ?? now;
      const ref = doc(collection(db, 'timeEntries'));

      const entry: TimeEntry = {
        id: ref.id,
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

      await setDoc(ref, entry);
      return entry;
    } finally {
      this.inFlightStarts.delete(userEmail);
    }
  }

  async stopTimeEntry(entryId: string, endAt?: number): Promise<TimeEntry> {
    const db = getFirebaseDb();
    const ref = doc(db, 'timeEntries', entryId);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      throw new Error('Ponto não encontrado.');
    }

    const existing = { ...(snap.data() as TimeEntry), id: snap.id };
    if (existing.status === 'closed') {
      throw new Error('Este ponto já foi encerrado.');
    }

    const now = Date.now();
    const resolvedEndAt = endAt ?? now;
    const durationSeconds = Math.max(
      1,
      Math.round((resolvedEndAt - existing.startAt) / 1000),
    );

    await updateDoc(ref, {
      endAt: resolvedEndAt,
      durationSeconds,
      status: 'closed',
      updatedAt: now,
    });

    return {
      ...existing,
      endAt: resolvedEndAt,
      durationSeconds,
      status: 'closed',
      updatedAt: now,
    };
  }

  async adjustTimeEntry(input: {
    entryId: string;
    startAt: number;
    endAt: number;
    tasks: TaskSnapshot[];
    justification: string;
    adjustedByEmail: string;
  }): Promise<TimeEntry> {
    const db = getFirebaseDb();
    const ref = doc(db, 'timeEntries', input.entryId);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      throw new Error('Ponto não encontrado.');
    }

    const existing = { ...(snap.data() as TimeEntry), id: snap.id };
    const uniqueTasks = deduplicateTaskSnapshots(input.tasks);
    const taskIds = uniqueTasks.map((item) => item.id);

    const userEntriesSnap = await getDocs(
      query(
        collection(db, 'timeEntries'),
        where('userEmail', '==', normalizeEmail(existing.userEmail)),
      ),
    );
    const existingEntries = userEntriesSnap.docs.map((item) => ({
      ...(item.data() as TimeEntry),
      id: item.id,
    }));

    const validation = validateAdjustmentInput({
      startAt: input.startAt,
      endAt: input.endAt,
      taskIds,
      justification: input.justification,
      userEmail: existing.userEmail,
      existingEntries,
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
    const originalStartAt = existing.hasAdjustment
      ? existing.originalStartAt
      : existing.startAt;
    const originalEndAt = existing.hasAdjustment
      ? existing.originalEndAt
      : existing.endAt;
    const justification = input.justification.trim();
    const adjustedByEmail = normalizeEmail(input.adjustedByEmail);

    await updateDoc(ref, {
      startAt: input.startAt,
      endAt: input.endAt,
      durationSeconds,
      taskIds,
      taskSnapshots: uniqueTasks,
      status: 'closed',
      hasAdjustment: true,
      adjustmentType: 'edited',
      justification,
      originalStartAt,
      originalEndAt,
      adjustedAt: now,
      adjustedByEmail,
      updatedAt: now,
    });

    return {
      ...existing,
      startAt: input.startAt,
      endAt: input.endAt,
      durationSeconds,
      taskIds,
      taskSnapshots: uniqueTasks,
      status: 'closed',
      hasAdjustment: true,
      adjustmentType: 'edited',
      justification,
      originalStartAt,
      originalEndAt,
      adjustedAt: now,
      adjustedByEmail,
      updatedAt: now,
    };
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

    const db = getFirebaseDb();
    const uniqueTasks = deduplicateTaskSnapshots(input.tasks);
    const taskIds = uniqueTasks.map((item) => item.id);

    const [userEntriesSnap, profileSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'timeEntries'),
          where('userEmail', '==', targetEmail),
        ),
      ),
      getDoc(doc(db, 'profiles', targetEmail)),
    ]);

    const existingEntries = userEntriesSnap.docs.map((item) => ({
      ...(item.data() as TimeEntry),
      id: item.id,
    }));

    const validation = validateAdjustmentInput({
      startAt: input.startAt,
      endAt: input.endAt,
      taskIds,
      justification: input.justification,
      userEmail: targetEmail,
      existingEntries,
    });

    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const targetUid = profileSnap.exists()
      ? (profileSnap.data() as UserProfile).uid || targetEmail
      : targetEmail;

    const now = Date.now();
    const durationSeconds = Math.max(
      1,
      Math.round((input.endAt - input.startAt) / 1000),
    );
    const ref = doc(collection(db, 'timeEntries'));

    const entry: TimeEntry = {
      id: ref.id,
      userId: targetUid,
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

    await setDoc(ref, entry);
    return entry;
  }
}
