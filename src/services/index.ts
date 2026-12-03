import type { AppRepository, AuthAdapter } from './contracts';
import { FirebaseAuthAdapter } from './firebaseAuthAdapter';
import { FirebaseRepository } from './firebaseRepository';
import { LocalAuthAdapter } from './localAuthAdapter';
import { LocalRepository } from './localRepository';

export * from './contracts';
export { FirebaseAuthAdapter } from './firebaseAuthAdapter';
export { FirebaseRepository } from './firebaseRepository';
export { LocalAuthAdapter } from './localAuthAdapter';
export { LocalRepository } from './localRepository';
export { STORAGE_KEYS, SYNC_CHANNEL_NAME } from './localStorageKeys';

export const isLocalMockMode =
  import.meta.env.VITE_USE_LOCAL_MOCK === 'true' ||
  !import.meta.env.VITE_FIREBASE_API_KEY;

export const authAdapter: AuthAdapter = isLocalMockMode
  ? new LocalAuthAdapter()
  : new FirebaseAuthAdapter();

export const appRepository: AppRepository = isLocalMockMode
  ? new LocalRepository()
  : new FirebaseRepository();
