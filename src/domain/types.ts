export type UserRole = 'admin' | 'member';
export type EntryStatus = 'open' | 'closed';
export type AdjustmentType = 'edited' | 'manual_forgotten';
export type ReportPeriodType = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface UserProfile {
  email: string;
  uid: string | null;
  displayName: string;
  role: UserRole;
  updatedAt: number;
}

export interface TaskItem {
  id: string;
  name: string;
  nameNormalized: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
  createdByEmail: string;
}

export interface TaskSnapshot {
  id: string;
  name: string;
}

export interface TimeEntry {
  id: string;
  userId: string;
  userEmail: string;
  taskIds: string[];
  taskSnapshots: TaskSnapshot[];
  startAt: number;
  endAt: number | null;
  durationSeconds: number | null;
  status: EntryStatus;
  hasAdjustment: boolean;
  adjustmentType: AdjustmentType | null;
  justification: string | null;
  originalStartAt: number | null;
  originalEndAt: number | null;
  adjustedAt: number | null;
  adjustedByEmail: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ReportDateRange {
  startMs: number;
  endMs: number;
}

export interface ReportTaskBreakdown {
  taskId: string;
  taskName: string;
  exactSeconds: number;
  formattedDuration: string;
}

export interface ReportUserSummary {
  email: string;
  displayName: string;
  totalSeconds: number;
  formattedTotal: string;
  closedEntriesCount: number;
  tasks: ReportTaskBreakdown[];
}

export interface ReportResult {
  users: ReportUserSummary[];
  combinedSeconds: number;
  formattedCombined: string;
  openEntriesCount: number;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}
