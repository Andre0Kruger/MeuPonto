export interface RawConfiguredUser {
  email: string;
  aliases?: string[];
  defaultName: string;
  role: 'admin' | 'member';
}

export interface LoadedUsersConfig {
  users: RawConfiguredUser[];
}

export interface LoadUsersConfigOptions {
  useExampleOnly?: boolean;
  requireLocalFile?: boolean;
  rootDir?: string;
}

export interface ExpandedUsersConfig {
  authorizedEmails: string[];
  adminEmails: string[];
}

export function validateAndNormalizeUsersConfig(
  rawConfig: unknown,
  sourceName?: string,
): LoadedUsersConfig;

export function loadUsersConfig(
  options?: LoadUsersConfigOptions,
): LoadedUsersConfig;

export function expandUsersConfig(
  config: LoadedUsersConfig | { users: RawConfiguredUser[] },
): ExpandedUsersConfig;
