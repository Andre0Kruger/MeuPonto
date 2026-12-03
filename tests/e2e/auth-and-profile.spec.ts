import { expect, test, type Page } from '@playwright/test';
import type { UserProfile } from '../../src/domain/types';

const PERSON1_EMAIL = 'admin@example.com';
const PERSON1_NAME = 'Pessoa 1';
const PERSON1_EDITED_NAME = 'Pessoa 1 Editada';
const PERSON2_EMAIL = 'membro@example.com';
const PERSON2_NAME = 'Pessoa 2';

async function resetLocalState(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function selectMockGoogleUser(page: Page, userEmail: string): Promise<void> {
  await expect(page.getByTestId('login-mock-google-picker')).toBeVisible();
  await page
    .locator(`[data-testid="login-mock-google-user"][data-user-email="${userEmail}"]`)
    .click();
}

test.describe('Autenticação e Perfil (CC-001 a CC-004)', () => {
  test.beforeEach(async ({ page }) => {
    await resetLocalState(page);
  });

  test('CC-001: entra com Google mock autorizado e abre Tela 1 exibindo o nome no cabeçalho', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await expect(page.getByTestId('login-google-btn')).toBeVisible();
    await page.getByTestId('login-google-btn').click();
    await selectMockGoogleUser(page, PERSON1_EMAIL);

    await expect(page.getByTestId('nav-profile')).toBeVisible();
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON1_NAME);
    await expect(page.getByTestId('task-picker-input')).toBeVisible();
    await expect(page.getByTestId('start-punch-btn')).toBeVisible();

    const sessionRaw = await page.evaluate(() =>
      localStorage.getItem('meuponto:v1:session'),
    );
    expect(sessionRaw).not.toBeNull();
    expect(JSON.parse(sessionRaw!).email).toBe(PERSON1_EMAIL);
    expect(pageErrors).toEqual([]);
  });

  test('CC-001: configura senha no Perfil e autentica via formulário Email e Senha', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.getByTestId('login-google-btn').click();
    await selectMockGoogleUser(page, PERSON2_EMAIL);
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON2_NAME);

    await page.getByTestId('nav-profile').click();
    await page.getByTestId('profile-password-input').fill('casaSegura123');
    await page.getByTestId('profile-password-confirm-input').fill('casaSegura123');
    await page.getByTestId('profile-save-password-btn').click();

    await page.getByTestId('profile-logout-btn').click();
    await expect(page.getByTestId('login-email-input')).toBeVisible();

    await page.getByTestId('login-email-input').fill(PERSON2_EMAIL);
    await page.getByTestId('login-password-input').fill('casaSegura123');
    await page.getByTestId('login-email-submit').click();

    await expect(page.getByTestId('nav-profile')).toBeVisible();
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON2_NAME);
    await expect(page.getByTestId('task-picker-input')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('CC-002: bloqueia email de terceiro no Google mock e no login por Email/Senha (MUST NOT)', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    // Tentativa via Google mock com email não autorizado
    await page.getByTestId('login-google-btn').click();
    await page.getByTestId('login-mock-google-other-input').fill('terceiro@gmail.com');
    await page.getByTestId('login-mock-google-other-submit').click();

    await expect(page.getByTestId('login-error')).toBeVisible();
    await expect(page.getByTestId('nav-profile')).toHaveCount(0);

    let sessionRaw = await page.evaluate(() =>
      localStorage.getItem('meuponto:v1:session'),
    );
    expect(sessionRaw).toBeNull();

    // Tentativa via Email e Senha com email não autorizado
    await page.getByTestId('login-email-input').fill('invasor@outlook.com');
    await page.getByTestId('login-password-input').fill('123456');
    await page.getByTestId('login-email-submit').click();

    await expect(page.getByTestId('login-error')).toBeVisible();
    await expect(page.getByTestId('nav-profile')).toHaveCount(0);

    sessionRaw = await page.evaluate(() =>
      localStorage.getItem('meuponto:v1:session'),
    );
    expect(sessionRaw).toBeNull();
    expect(pageErrors).toEqual([]);
  });

  test('CC-003: altera Nome de exibição no Perfil e mantém persistência após F5/reload', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.getByTestId('login-google-btn').click();
    await selectMockGoogleUser(page, PERSON1_EMAIL);
    await expect(page.getByTestId('nav-profile')).toBeVisible();

    await page.getByTestId('nav-profile').click();
    await page.getByTestId('profile-name-input').fill(PERSON1_EDITED_NAME);
    await page.getByTestId('profile-save-name-btn').click();

    await expect(page.getByTestId('profile-name-success')).toBeVisible();
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON1_EDITED_NAME);

    await page.reload();

    await expect(page.getByTestId('nav-profile')).toBeVisible();
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON1_EDITED_NAME);

    const profilesRaw = await page.evaluate(() =>
      localStorage.getItem('meuponto:v1:profiles'),
    );
    expect(profilesRaw).not.toBeNull();
    const profiles = JSON.parse(profilesRaw!) as UserProfile[];
    expect(profiles.find((p) => p.email === PERSON1_EMAIL)?.displayName).toBe(
      PERSON1_EDITED_NAME,
    );
    expect(pageErrors).toEqual([]);
  });

  test('CC-004: bloqueia Nome de exibição vazio ou só com espaços e preserva nome antigo', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.getByTestId('login-google-btn').click();
    await selectMockGoogleUser(page, PERSON1_EMAIL);
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON1_NAME);

    await page.getByTestId('nav-profile').click();

    // Nome vazio
    await page.getByTestId('profile-name-input').fill('');
    await page.getByTestId('profile-save-name-btn').click();
    await expect(page.getByTestId('profile-name-error')).toBeVisible();
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON1_NAME);

    // Somente espaços
    await page.getByTestId('profile-name-input').fill('   ');
    await page.getByTestId('profile-save-name-btn').click();
    await expect(page.getByTestId('profile-name-error')).toBeVisible();
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON1_NAME);

    await page.reload();
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON1_NAME);
    expect(pageErrors).toEqual([]);
  });
});
