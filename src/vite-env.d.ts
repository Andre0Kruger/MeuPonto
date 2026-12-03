/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_LOCAL_MOCK?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface InjectedConfiguredUser {
  readonly email: string;
  readonly aliases?: readonly string[];
  readonly defaultName: string;
  readonly role: 'admin' | 'member';
}

interface InjectedUsersConfig {
  readonly users: readonly InjectedConfiguredUser[];
}

declare const __MEUPONTO_USERS_CONFIG__: InjectedUsersConfig | undefined;
