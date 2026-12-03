import {
  ADMIN_EMAIL,
  UNAUTHORIZED_EMAIL_ERROR,
  isAuthorizedEmail,
  normalizeEmail,
  validatePassword,
} from '../domain/auth';
import type { AuthAdapter, SessionUser } from './contracts';
import {
  STORAGE_KEYS,
  notifyLocalTopic,
  readJsonStorage,
  removeStorageKey,
  subscribeLocalTopic,
  writeJsonStorage,
} from './localStorageKeys';

function readCurrentSession(): SessionUser | null {
  const raw = readJsonStorage<SessionUser | null>(STORAGE_KEYS.session, null);
  if (!raw || !raw.email || !isAuthorizedEmail(raw.email)) {
    if (raw) {
      removeStorageKey(STORAGE_KEYS.session);
    }
    return null;
  }

  return {
    uid: raw.uid || normalizeEmail(raw.email),
    email: normalizeEmail(raw.email),
  };
}

export class LocalAuthAdapter implements AuthAdapter {
  onAuthStateChanged(callback: (user: SessionUser | null) => void): () => void {
    callback(readCurrentSession());

    return subscribeLocalTopic('auth', [STORAGE_KEYS.session], () => {
      callback(readCurrentSession());
    });
  }

  async signInWithGoogle(mockEmail?: string): Promise<SessionUser> {
    const email = normalizeEmail(mockEmail ?? ADMIN_EMAIL);
    if (!isAuthorizedEmail(email)) {
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    const session: SessionUser = {
      uid: email,
      email,
    };

    writeJsonStorage(STORAGE_KEYS.session, session);
    notifyLocalTopic('auth');
    return session;
  }

  async signInWithEmail(email: string, password: string): Promise<SessionUser> {
    const normalized = normalizeEmail(email);
    if (!isAuthorizedEmail(normalized)) {
      throw new Error(UNAUTHORIZED_EMAIL_ERROR);
    }

    const passwords = readJsonStorage<Record<string, string>>(
      STORAGE_KEYS.passwords,
      {},
    );
    const savedPassword = passwords[normalized];

    if (savedPassword !== undefined) {
      if (password !== savedPassword) {
        throw new Error('Email ou senha inválidos.');
      }
    } else {
      const validation = validatePassword(password);
      if (!validation.valid) {
        throw new Error(validation.error);
      }
    }

    const session: SessionUser = {
      uid: normalized,
      email: normalized,
    };

    writeJsonStorage(STORAGE_KEYS.session, session);
    notifyLocalTopic('auth');
    return session;
  }

  async updateUserPassword(newPassword: string): Promise<void> {
    const validation = validatePassword(newPassword);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const currentSession = readCurrentSession();
    if (!currentSession) {
      throw new Error('Sessão expirada. Entre novamente para alterar a senha.');
    }

    const passwords = readJsonStorage<Record<string, string>>(
      STORAGE_KEYS.passwords,
      {},
    );
    passwords[normalizeEmail(currentSession.email)] = newPassword;
    writeJsonStorage(STORAGE_KEYS.passwords, passwords);
  }

  async signOut(): Promise<void> {
    removeStorageKey(STORAGE_KEYS.session);
    notifyLocalTopic('auth');
  }
}
