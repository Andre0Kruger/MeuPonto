import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expandUsersConfig, loadUsersConfig } from './load-users-config.mjs';

const DEFAULT_ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLACEHOLDER_PATTERN = /\{\{[^}]*\}\}/;

export function parseEnvFile(content) {
  const result = {};
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

function escapeFirestoreString(value) {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function formatFirestoreEmailList(emails) {
  return emails.map((email) => `          '${escapeFirestoreString(email)}'`).join(',\n');
}

export function syncFirebaseConfig(options = {}) {
  const rootDir = options.rootDir ?? DEFAULT_ROOT_DIR;
  const envPath = resolve(rootDir, '.env');
  const rulesTemplatePath = resolve(rootDir, 'firestore.rules.template');
  const firebasercTemplatePath = resolve(rootDir, '.firebaserc.example');
  const rulesOutputPath = resolve(rootDir, 'firestore.rules');
  const firebasercOutputPath = resolve(rootDir, '.firebaserc');

  if (!existsSync(envPath)) {
    throw new Error(
      'Arquivo .env não encontrado. Copie .env.example para .env e preencha FIREBASE_PROJECT_ID.',
    );
  }

  const envVars = parseEnvFile(readFileSync(envPath, 'utf-8'));
  const projectId = (envVars.FIREBASE_PROJECT_ID || envVars.VITE_FIREBASE_PROJECT_ID || '').trim();

  if (!projectId) {
    throw new Error(
      'FIREBASE_PROJECT_ID (ou VITE_FIREBASE_PROJECT_ID) não está preenchido no arquivo .env.',
    );
  }

  if (PLACEHOLDER_PATTERN.test(projectId) || /\s/.test(projectId)) {
    throw new Error(
      `FIREBASE_PROJECT_ID inválido no .env ("${projectId}"). Substitua pelo ID real do projeto Firebase.`,
    );
  }

  const usersConfig = loadUsersConfig({
    useExampleOnly: false,
    requireLocalFile: true,
    rootDir,
  });
  const { authorizedEmails, adminEmails } = expandUsersConfig(usersConfig);

  if (adminEmails.length === 0) {
    console.warn(
      '[MeuPonto] Aviso: nenhum usuário com role "admin" em .env.json; isAdmin() nas regras ficará fechado.',
    );
  }

  if (!existsSync(rulesTemplatePath)) {
    throw new Error('Template firestore.rules.template não encontrado.');
  }

  const rulesTemplate = readFileSync(rulesTemplatePath, 'utf-8');
  if (
    !rulesTemplate.includes('{{AUTHORIZED_EMAILS_LIST}}') ||
    !rulesTemplate.includes('{{ADMIN_EMAILS_LIST}}')
  ) {
    throw new Error(
      'firestore.rules.template deve conter os placeholders {{AUTHORIZED_EMAILS_LIST}} e {{ADMIN_EMAILS_LIST}}.',
    );
  }

  const generatedRules = rulesTemplate
    .replace('{{AUTHORIZED_EMAILS_LIST}}', formatFirestoreEmailList(authorizedEmails))
    .replace('{{ADMIN_EMAILS_LIST}}', formatFirestoreEmailList(adminEmails));

  if (PLACEHOLDER_PATTERN.test(generatedRules)) {
    throw new Error('Falha ao gerar firestore.rules: restaram placeholders não substituídos.');
  }

  if (!existsSync(firebasercTemplatePath)) {
    throw new Error('Template .firebaserc.example não encontrado.');
  }

  const firebasercTemplate = readFileSync(firebasercTemplatePath, 'utf-8');
  if (!firebasercTemplate.includes('{{FIREBASE_PROJECT_ID}}')) {
    throw new Error('.firebaserc.example deve conter o placeholder {{FIREBASE_PROJECT_ID}}.');
  }

  const generatedFirebaserc = firebasercTemplate.replaceAll('{{FIREBASE_PROJECT_ID}}', projectId);
  if (PLACEHOLDER_PATTERN.test(generatedFirebaserc)) {
    throw new Error('Falha ao gerar .firebaserc: restaram placeholders não substituídos.');
  }

  JSON.parse(generatedFirebaserc);

  writeFileSync(rulesOutputPath, generatedRules, 'utf-8');
  writeFileSync(firebasercOutputPath, generatedFirebaserc, 'utf-8');

  return {
    projectId,
    usersCount: usersConfig.users.length,
    authorizedCount: authorizedEmails.length,
    adminCount: adminEmails.length,
  };
}

const isCliExecution =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isCliExecution) {
  try {
    const summary = syncFirebaseConfig();
    console.log(
      `[MeuPonto] Config Firebase sincronizada para "${summary.projectId}" (${summary.usersCount} usuários, ${summary.authorizedCount} emails autorizados, ${summary.adminCount} emails admin).`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[MeuPonto] Erro em firebase:prepare: ${message}`);
    process.exit(1);
  }
}
