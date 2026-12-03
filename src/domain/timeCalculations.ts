import { AUTHORIZED_EMAILS, getDefaultProfile, normalizeEmail } from './auth';
import type {
  ReportDateRange,
  ReportPeriodType,
  ReportResult,
  ReportTaskBreakdown,
  ReportUserSummary,
  TaskItem,
  TimeEntry,
  UserProfile,
  ValidationResult,
} from './types';

function parseLocalDateParts(
  input: string | Date,
): { year: number; month: number; day: number } | null {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      return null;
    }
    return {
      year: input.getFullYear(),
      month: input.getMonth() + 1,
      day: input.getDate(),
    };
  }

  const trimmed = input.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(year, month - 1, day);

  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function validateCustomDateRange(
  customStart?: string | Date,
  customEnd?: string | Date,
): ValidationResult {
  if (!customStart || !customEnd) {
    return {
      valid: false,
      error: 'Informe a data inicial e a data final.',
    };
  }

  const startParts = parseLocalDateParts(customStart);
  const endParts = parseLocalDateParts(customEnd);
  if (!startParts || !endParts) {
    return {
      valid: false,
      error: 'Informe datas válidas no formato YYYY-MM-DD.',
    };
  }

  const startMs = new Date(
    startParts.year,
    startParts.month - 1,
    startParts.day,
    0,
    0,
    0,
    0,
  ).getTime();
  const endMs = new Date(
    endParts.year,
    endParts.month - 1,
    endParts.day,
    23,
    59,
    59,
    999,
  ).getTime();

  if (endMs < startMs) {
    return {
      valid: false,
      error: 'A data final não pode ser anterior à data inicial.',
    };
  }

  return { valid: true };
}

export function getPeriodRange(
  type: ReportPeriodType,
  now: Date | number = new Date(),
  customStart?: string | Date,
  customEnd?: string | Date,
): ReportDateRange {
  const ref = typeof now === 'number' ? new Date(now) : new Date(now.getTime());

  if (type === 'daily') {
    const startMs = new Date(
      ref.getFullYear(),
      ref.getMonth(),
      ref.getDate(),
      0,
      0,
      0,
      0,
    ).getTime();
    const endMs = new Date(
      ref.getFullYear(),
      ref.getMonth(),
      ref.getDate(),
      23,
      59,
      59,
      999,
    ).getTime();
    return { startMs, endMs };
  }

  if (type === 'weekly') {
    // Semana começa na segunda-feira e termina no domingo no fuso local.
    const diffToMonday = (ref.getDay() + 6) % 7;
    const monday = new Date(
      ref.getFullYear(),
      ref.getMonth(),
      ref.getDate() - diffToMonday,
      0,
      0,
      0,
      0,
    );
    const sunday = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + 6,
      23,
      59,
      59,
      999,
    );
    return { startMs: monday.getTime(), endMs: sunday.getTime() };
  }

  if (type === 'monthly') {
    const startMs = new Date(
      ref.getFullYear(),
      ref.getMonth(),
      1,
      0,
      0,
      0,
      0,
    ).getTime();
    const endMs = new Date(
      ref.getFullYear(),
      ref.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    ).getTime();
    return { startMs, endMs };
  }

  const validation = validateCustomDateRange(customStart, customEnd);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const startParts = parseLocalDateParts(customStart!)!;
  const endParts = parseLocalDateParts(customEnd!)!;

  const startMs = new Date(
    startParts.year,
    startParts.month - 1,
    startParts.day,
    0,
    0,
    0,
    0,
  ).getTime();
  const endMs = new Date(
    endParts.year,
    endParts.month - 1,
    endParts.day,
    23,
    59,
    59,
    999,
  ).getTime();

  return { startMs, endMs };
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0m';
  }

  const roundedSeconds = Math.round(seconds);
  if (roundedSeconds < 60) {
    return '< 1m';
  }

  const totalMinutes = Math.floor(roundedSeconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
}

export function formatElapsedTimer(
  startAtMs: number,
  nowMs: number = Date.now(),
): string {
  if (!Number.isFinite(startAtMs) || !Number.isFinite(nowMs)) {
    return '00:00:00';
  }

  const totalSeconds = Math.max(0, Math.floor((nowMs - startAtMs) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

interface UserAccumulator {
  email: string;
  displayName: string;
  totalSeconds: number;
  closedEntriesCount: number;
  tasksMap: Map<string, { taskId: string; taskName: string; exactSeconds: number }>;
}

function getEntryDurationSeconds(entry: TimeEntry): number {
  if (
    typeof entry.durationSeconds === 'number' &&
    Number.isFinite(entry.durationSeconds) &&
    entry.durationSeconds > 0
  ) {
    return entry.durationSeconds;
  }
  if (entry.endAt !== null && entry.endAt > entry.startAt) {
    return Math.max(1, Math.round((entry.endAt - entry.startAt) / 1000));
  }
  return 0;
}

export function calculateReport(
  entries: TimeEntry[],
  profiles: UserProfile[],
  tasks: TaskItem[],
  range: ReportDateRange,
): ReportResult {
  const userBuckets = new Map<string, UserAccumulator>();

  for (const email of AUTHORIZED_EMAILS) {
    const fallback = getDefaultProfile(email);
    userBuckets.set(email, {
      email,
      displayName: fallback.displayName,
      totalSeconds: 0,
      closedEntriesCount: 0,
      tasksMap: new Map(),
    });
  }

  for (const profile of profiles) {
    const email = normalizeEmail(profile.email);
    const existing = userBuckets.get(email);
    if (existing) {
      existing.displayName = profile.displayName || existing.displayName;
    } else {
      userBuckets.set(email, {
        email,
        displayName: profile.displayName || email,
        totalSeconds: 0,
        closedEntriesCount: 0,
        tasksMap: new Map(),
      });
    }
  }

  const taskNameById = new Map<string, string>();
  for (const task of tasks) {
    taskNameById.set(task.id, task.name);
  }

  let openEntriesCount = 0;

  for (const entry of entries) {
    if (entry.status === 'open') {
      openEntriesCount += 1;
      continue;
    }

    if (entry.status !== 'closed') {
      continue;
    }

    // Ponto que cruza a meia-noite pertence integralmente ao dia de startAt.
    if (entry.startAt < range.startMs || entry.startAt > range.endMs) {
      continue;
    }

    const email = normalizeEmail(entry.userEmail);
    let bucket = userBuckets.get(email);
    if (!bucket) {
      const fallback = getDefaultProfile(email);
      bucket = {
        email,
        displayName: fallback.displayName,
        totalSeconds: 0,
        closedEntriesCount: 0,
        tasksMap: new Map(),
      };
      userBuckets.set(email, bucket);
    }

    const entrySeconds = getEntryDurationSeconds(entry);
    bucket.totalSeconds += entrySeconds;
    bucket.closedEntriesCount += 1;

    const taskCount = entry.taskIds.length;
    if (taskCount === 0) {
      continue;
    }

    const snapshotNameById = new Map<string, string>();
    for (const snap of entry.taskSnapshots) {
      snapshotNameById.set(snap.id, snap.name);
    }

    // Mantém divisão em ponto flutuante sem truncamento antes da soma final.
    const exactShareSeconds = entrySeconds / taskCount;

    for (const taskId of entry.taskIds) {
      const resolvedName =
        taskNameById.get(taskId) ?? snapshotNameById.get(taskId) ?? 'Tarefa removida';
      const currentTask = bucket.tasksMap.get(taskId);
      if (currentTask) {
        currentTask.exactSeconds += exactShareSeconds;
      } else {
        bucket.tasksMap.set(taskId, {
          taskId,
          taskName: resolvedName,
          exactSeconds: exactShareSeconds,
        });
      }
    }
  }

  const users: ReportUserSummary[] = [];
  let combinedSeconds = 0;

  for (const bucket of userBuckets.values()) {
    const taskBreakdowns: ReportTaskBreakdown[] = Array.from(
      bucket.tasksMap.values(),
    )
      .sort((a, b) => {
        if (b.exactSeconds !== a.exactSeconds) {
          return b.exactSeconds - a.exactSeconds;
        }
        return a.taskName.localeCompare(b.taskName, 'pt-BR');
      })
      .map((item) => ({
        taskId: item.taskId,
        taskName: item.taskName,
        exactSeconds: item.exactSeconds,
        formattedDuration: formatDuration(item.exactSeconds),
      }));

    combinedSeconds += bucket.totalSeconds;
    users.push({
      email: bucket.email,
      displayName: bucket.displayName,
      totalSeconds: bucket.totalSeconds,
      formattedTotal: formatDuration(bucket.totalSeconds),
      closedEntriesCount: bucket.closedEntriesCount,
      tasks: taskBreakdowns,
    });
  }

  return {
    users,
    combinedSeconds,
    formattedCombined: formatDuration(combinedSeconds),
    openEntriesCount,
  };
}
