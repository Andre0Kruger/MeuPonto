import type { TaskItem, TaskSnapshot, TimeEntry, UserProfile } from '../domain/types';

export interface SessionUser {
  uid: string;
  email: string;
}

export interface AuthAdapter {
  onAuthStateChanged(callback: (user: SessionUser | null) => void): () => void;
  signInWithGoogle(mockEmail?: string): Promise<SessionUser>;
  signInWithEmail(email: string, password: string): Promise<SessionUser>;
  updateUserPassword(newPassword: string): Promise<void>;
  signOut(): Promise<void>;
}

export interface AppRepository {
  subscribeAll(
    onUpdate: (data: {
      profiles: UserProfile[];
      tasks: TaskItem[];
      entries: TimeEntry[];
    }) => void,
  ): () => void;
  ensureProfile(user: SessionUser): Promise<UserProfile>;
  updateProfileName(email: string, displayName: string): Promise<UserProfile>;
  createTask(name: string, actorEmail: string): Promise<TaskItem>;
  renameTask(taskId: string, newName: string): Promise<TaskItem>;
  setTaskActive(taskId: string, active: boolean): Promise<TaskItem>;
  deleteTask(taskId: string): Promise<void>;
  startTimeEntry(input: {
    userId: string;
    userEmail: string;
    tasks: TaskSnapshot[];
    startAt?: number;
  }): Promise<TimeEntry>;
  stopTimeEntry(entryId: string, endAt?: number): Promise<TimeEntry>;
  adjustTimeEntry(input: {
    entryId: string;
    startAt: number;
    endAt: number;
    tasks: TaskSnapshot[];
    justification: string;
    adjustedByEmail: string;
  }): Promise<TimeEntry>;
  createForgottenTimeEntry(input: {
    targetUserEmail: string;
    startAt: number;
    endAt: number;
    tasks: TaskSnapshot[];
    justification: string;
    adjustedByEmail: string;
  }): Promise<TimeEntry>;
}
