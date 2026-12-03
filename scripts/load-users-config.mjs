import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLACEHOLDER_PATTERN = /\{\{[^}]*\}\}/;

function assertNoPlaceholder(value, fieldLabel, sourceName) {
  if (PLACEHOLDER_PATTERN.test(value)) {
    throw new Error(
      `Configuração inválida em ${sourceName}: ${fieldLabel} ainda contém placeholder ({{...}}).`,
    );
  }
}

export function validateAndNormalizeUsersConfig(rawConfig, sourceName = 'usersConfig') {
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    throw new Error(`Configuração inválida em ${sourceName}: esperado objeto JSON com chave "users".`);
  }

  if (!Array.isArray(rawConfig.users) || rawConfig.users.length === 0) {
    throw new Error(`Configuração inválida em ${sourceName}: "users" deve ser um array não vazio.`);
  }

  const seenIdentities = new Map();
  const normalizedUsers = [];

  for (let index = 0; index < rawConfig.users.length; index += 1) {
    const entry = rawConfig.users[index];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Configuração inválida em ${sourceName}: users[${index}] deve ser um objeto.`);
    }

    if (typeof entry.email !== 'string') {
      throw new Error(`Configuração inválida em ${sourceName}: users[${index}].email deve ser string.`);
    }

    const email = entry.email.trim().toLowerCase();
    assertNoPlaceholder(email, `users[${index}].email`, sourceName);
    if (!email || !email.includes('@')) {
      throw new Error(`Configuração inválida em ${sourceName}: users[${index}].email inválido.`);
    }

    if (typeof entry.defaultName !== 'string') {
      throw new Error(`Configuração inválida em ${sourceName}: users[${index}].defaultName deve ser string.`);
    }

    const defaultName = entry.defaultName.trim();
    assertNoPlaceholder(defaultName, `users[${index}].defaultName`, sourceName);
    if (!defaultName) {
      throw new Error(`Configuração inválida em ${sourceName}: users[${index}].defaultName não pode ficar vazio.`);
    }

    if (entry.role !== 'admin' && entry.role !== 'member') {
      throw new Error(
        `Configuração inválida em ${sourceName}: users[${index}].role deve ser "admin" ou "member".`,
      );
    }

    if (entry.aliases !== undefined && !Array.isArray(entry.aliases)) {
      throw new Error(`Configuração inválida em ${sourceName}: users[${index}].aliases deve ser um array.`);
    }

    const existingOwner = seenIdentities.get(email);
    if (existingOwner && existingOwner !== email) {
      throw new Error(
        `Configuração inválida em ${sourceName}: email "${email}" colide com outro usuário configurado.`,
      );
    }
    if (seenIdentities.has(email)) {
      throw new Error(`Configuração inválida em ${sourceName}: email duplicado "${email}".`);
    }
    seenIdentities.set(email, email);

    const normalizedAliases = [];
    const aliasSet = new Set();

    for (let aliasIdx = 0; aliasIdx < (entry.aliases ?? []).length; aliasIdx += 1) {
      const rawAlias = entry.aliases[aliasIdx];
      if (typeof rawAlias !== 'string') {
        throw new Error(
          `Configuração inválida em ${sourceName}: users[${index}].aliases[${aliasIdx}] deve ser string.`,
        );
      }

      const alias = rawAlias.trim().toLowerCase();
      assertNoPlaceholder(alias, `users[${index}].aliases[${aliasIdx}]`, sourceName);
      if (!alias) {
        continue;
      }
      if (!alias.includes('@')) {
        throw new Error(
          `Configuração inválida em ${sourceName}: users[${index}].aliases[${aliasIdx}] inválido.`,
        );
      }
      if (alias === email || aliasSet.has(alias)) {
        continue;
      }

      const aliasOwner = seenIdentities.get(alias);
      if (aliasOwner && aliasOwner !== email) {
        throw new Error(
          `Configuração inválida em ${sourceName}: alias "${alias}" colide com outro usuário configurado.`,
        );
      }

      seenIdentities.set(alias, email);
      aliasSet.add(alias);
      normalizedAliases.push(alias);
    }

    normalizedUsers.push({
      email,
      aliases: normalizedAliases,
      defaultName,
      role: entry.role,
    });
  }

  return { users: normalizedUsers };
}

export function loadUsersConfig(options = {}) {
  const {
    useExampleOnly = false,
    requireLocalFile = false,
    rootDir = DEFAULT_ROOT_DIR,
  } = options;

  const localPath = resolve(rootDir, '.env.json');
  const examplePath = resolve(rootDir, '.env.json.example');
  const localExists = existsSync(localPath);

  if (requireLocalFile && !localExists) {
    throw new Error(
      'Arquivo .env.json não encontrado. Copie .env.json.example para .env.json e preencha os usuários autorizados.',
    );
  }

  const shouldUseExample = Boolean(useExampleOnly) || !localExists;

  if (!useExampleOnly && !localExists) {
    console.warn(
      '[MeuPonto] Arquivo .env.json não encontrado; usando .env.json.example como resguardo. Copie .env.json.example para .env.json para configurar seus usuários.',
    );
  }

  const targetPath = shouldUseExample ? examplePath : localPath;
  const sourceName = shouldUseExample ? '.env.json.example' : '.env.json';

  if (!existsSync(targetPath)) {
    throw new Error(`Arquivo de configuração ${sourceName} não encontrado.`);
  }

  const rawText = readFileSync(targetPath, 'utf-8');
  if (!shouldUseExample && PLACEHOLDER_PATTERN.test(rawText)) {
    throw new Error(
      'Arquivo .env.json ainda contém placeholders ({{...}}). Substitua pelos dados reais dos usuários.',
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`JSON inválido em ${sourceName}: ${reason}`);
  }

  return validateAndNormalizeUsersConfig(parsed, sourceName);
}

export function expandUsersConfig(config) {
  const normalized = validateAndNormalizeUsersConfig(config, 'usersConfig');
  const authorizedEmails = [];
  const adminEmails = [];
  const authorizedSet = new Set();
  const adminSet = new Set();

  for (const user of normalized.users) {
    const variants = [user.email, ...user.aliases];
    for (const email of variants) {
      if (!authorizedSet.has(email)) {
        authorizedSet.add(email);
        authorizedEmails.push(email);
      }
      if (user.role === 'admin' && !adminSet.has(email)) {
        adminSet.add(email);
        adminEmails.push(email);
      }
    }
  }

  return {
    authorizedEmails,
    adminEmails,
  };
}
