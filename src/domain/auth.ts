import type { UserProfile, UserRole, ValidationResult } from './types';

export interface ConfiguredUser {
  email: string;
  aliases: string[];
  defaultName: string;
  role: UserRole;
}

export const UNAUTHORIZED_EMAIL_ERROR = 'Acesso restrito aos emails autorizados.';

const FALLBACK_CONFIGURED_USERS: ConfiguredUser[] = [
  {
    email: 'admin@example.com',
    aliases: ['admin.alias@example.com'],
    defaultName: 'Pessoa 1',
    role: 'admin',
  },
  {
    email: 'membro@example.com',
    aliases: ['membro.alias@example.com'],
    defaultName: 'Pessoa 2',
    role: 'member',
  },
];

function sanitizeConfiguredUsers(rawConfig: unknown): ConfiguredUser[] {
  if (
    !rawConfig ||
    typeof rawConfig !== 'object' ||
    !('users' in rawConfig) ||
    !Array.isArray((rawConfig as { users?: unknown }).users)
  ) {
    return FALLBACK_CONFIGURED_USERS;
  }

  const rawUsers = (rawConfig as { users: unknown[] }).users;
  const users: ConfiguredUser[] = [];
  const seenEmails = new Set<string>();

  for (const item of rawUsers) {
    if (!item || typeof item !== 'object') {
      continue;
    }

    const candidate = item as {
      email?: unknown;
      aliases?: unknown;
      defaultName?: unknown;
      role?: unknown;
    };

    if (typeof candidate.email !== 'string') {
      continue;
    }

    const email = candidate.email.trim().toLowerCase();
    if (!email || !email.includes('@') || seenEmails.has(email)) {
      continue;
    }
    seenEmails.add(email);

    const aliasSet = new Set<string>();
    if (Array.isArray(candidate.aliases)) {
      for (const rawAlias of candidate.aliases) {
        if (typeof rawAlias !== 'string') {
          continue;
        }
        const alias = rawAlias.trim().toLowerCase();
        if (alias && alias !== email && alias.includes('@')) {
          aliasSet.add(alias);
        }
      }
    }

    const defaultName =
      typeof candidate.defaultName === 'string' && candidate.defaultName.trim()
        ? candidate.defaultName.trim()
        : email.split('@')[0] || 'Usuário';

    const role: UserRole = candidate.role === 'admin' ? 'admin' : 'member';

    users.push({
      email,
      aliases: Array.from(aliasSet),
      defaultName,
      role,
    });
  }

  return users.length > 0 ? users : FALLBACK_CONFIGURED_USERS;
}

const injectedUsersConfig =
  typeof __MEUPONTO_USERS_CONFIG__ !== 'undefined'
    ? __MEUPONTO_USERS_CONFIG__
    : undefined;

export const AUTHORIZED_USERS: readonly ConfiguredUser[] =
  sanitizeConfiguredUsers(injectedUsersConfig);

export const AUTHORIZED_EMAILS: readonly string[] = AUTHORIZED_USERS.map(
  (user) => user.email,
);

export const ADMIN_EMAILS: readonly string[] = AUTHORIZED_USERS.filter(
  (user) => user.role === 'admin',
).map((user) => user.email);

export const ADMIN_EMAIL: string = ADMIN_EMAILS[0] ?? AUTHORIZED_EMAILS[0];

export const MEMBER_EMAIL: string =
  AUTHORIZED_EMAILS.find((email) => !ADMIN_EMAILS.includes(email)) ??
  AUTHORIZED_EMAILS[1] ??
  AUTHORIZED_EMAILS[0];

const CANONICAL_EMAIL_ALIASES: Record<string, string> = {};
const USERS_BY_CANONICAL_EMAIL = new Map<string, ConfiguredUser>();

for (const user of AUTHORIZED_USERS) {
  USERS_BY_CANONICAL_EMAIL.set(user.email, user);
  for (const alias of user.aliases) {
    if (!(alias in CANONICAL_EMAIL_ALIASES)) {
      CANONICAL_EMAIL_ALIASES[alias] = user.email;
    }
  }
}

/**
 * Normaliza o email removendo espaços, convertendo para minúsculas e mapeando
 * aliases configurados para o respectivo email canônico.
 */
export function normalizeEmail(email: string): string {
  const cleaned = email.trim().toLowerCase();
  return CANONICAL_EMAIL_ALIASES[cleaned] ?? cleaned;
}

/**
 * Lista o email digitado junto com suas variantes canônica/alias conhecidas
 * para autenticação em provedores que preservam a grafia original da conta.
 */
export function getEmailVariants(email: string): string[] {
  const cleaned = email.trim().toLowerCase();
  if (!cleaned) {
    return [];
  }

  const canonical = normalizeEmail(cleaned);
  const variants = new Set<string>([cleaned, canonical]);
  const matchedUser = USERS_BY_CANONICAL_EMAIL.get(canonical);

  if (matchedUser) {
    for (const alias of matchedUser.aliases) {
      variants.add(alias);
    }
  }

  return Array.from(variants);
}

export function isAuthorizedEmail(email: string | null | undefined): boolean {
  if (!email) {
    return false;
  }
  const normalized = normalizeEmail(email);
  return USERS_BY_CANONICAL_EMAIL.has(normalized);
}

export function getRoleForEmail(email: string): UserRole {
  const normalized = normalizeEmail(email);
  const matchedUser = USERS_BY_CANONICAL_EMAIL.get(normalized);
  if (matchedUser) {
    return matchedUser.role;
  }
  return ADMIN_EMAILS.includes(normalized) ? 'admin' : 'member';
}

export function getDefaultProfile(
  email: string,
  uid: string | null = null,
  now: number = Date.now(),
): UserProfile {
  const normalized = normalizeEmail(email);
  const matchedUser = USERS_BY_CANONICAL_EMAIL.get(normalized);
  const fallbackName = normalized.split('@')[0] || 'Usuário';

  return {
    email: normalized,
    uid,
    displayName: matchedUser?.defaultName ?? fallbackName,
    role: getRoleForEmail(normalized),
    updatedAt: now,
  };
}

export function validateDisplayName(name: string): ValidationResult {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      error: 'Informe um nome de exibição.',
    };
  }
  if (trimmed.length < 2) {
    return {
      valid: false,
      error: 'O nome deve ter pelo menos 2 caracteres.',
    };
  }
  if (trimmed.length > 40) {
    return {
      valid: false,
      error: 'O nome deve ter no máximo 40 caracteres.',
    };
  }
  return { valid: true };
}

export function validatePassword(password: string): ValidationResult {
  if (!password || password.trim().length === 0) {
    return {
      valid: false,
      error: 'Informe uma senha válida.',
    };
  }
  if (password.length < 6) {
    return {
      valid: false,
      error: 'A senha deve ter pelo menos 6 caracteres.',
    };
  }
  return { valid: true };
}
