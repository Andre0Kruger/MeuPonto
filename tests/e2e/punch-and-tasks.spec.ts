import { expect, test, type Page } from '@playwright/test';
import type { TaskItem, TimeEntry } from '../../src/domain/types';

const PERSON1_EMAIL = 'admin@example.com';
const PERSON2_EMAIL = 'membro@example.com';

function normalizeTaskText(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function makeTask(id: string, name: string, active = true): TaskItem {
  const now = Date.now();
  return {
    id,
    name,
    nameNormalized: normalizeTaskText(name),
    active,
    createdAt: now,
    updatedAt: now,
    createdByEmail: PERSON1_EMAIL,
  };
}

async function resetLocalState(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function loginMockGoogle(page: Page, userEmail: string): Promise<void> {
  await page.getByTestId('login-google-btn').click();
  await expect(page.getByTestId('login-mock-google-picker')).toBeVisible();
  await page
    .locator(`[data-testid="login-mock-google-user"][data-user-email="${userEmail}"]`)
    .click();
  await expect(page.getByTestId('nav-profile')).toBeVisible();
}

async function seedTasksAndReload(page: Page, tasks: TaskItem[]): Promise<void> {
  await page.evaluate((payload) => {
    localStorage.setItem('meuponto:v1:tasks', JSON.stringify(payload));
  }, tasks);
  await page.reload();
  await expect(page.getByTestId('nav-profile')).toBeVisible();
}

test.describe('Tela 1 (Ponto) e Tela 2 (Tarefas) (CC-005 a CC-013b)', () => {
  test.beforeEach(async ({ page }) => {
    await resetLocalState(page);
  });

  test('CC-005: seleciona tarefa existente no autocomplete, cria nova tarefa inline e exibe múltiplos chips', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [makeTask('t1', 'Lavar louça', true)]);

    await page.getByTestId('task-picker-input').click();
    await page.getByTestId('task-picker-input').fill('louça');

    const lavarOption = page.locator(
      '[data-testid="task-picker-option"][data-task-name="Lavar louça"]',
    );
    await expect(lavarOption).toBeVisible();
    await lavarOption.click();

    await expect(
      page
        .getByTestId('task-picker-chips')
        .locator('[data-testid="task-picker-chip"][data-task-name="Lavar louça"]'),
    ).toBeVisible();

    await page.getByTestId('task-picker-input').click();
    await page.getByTestId('task-picker-input').fill('Limpar fogão');

    await expect(page.getByTestId('task-picker-create-option')).toBeVisible();
    await expect(page.getByTestId('task-picker-create-option')).toContainText(
      'Limpar fogão',
    );
    await page.getByTestId('task-picker-create-option').click();

    await expect(page.getByTestId('task-picker-input')).toHaveValue('');
    await expect(
      page
        .getByTestId('task-picker-chips')
        .locator('[data-testid="task-picker-chip"][data-task-name="Lavar louça"]'),
    ).toBeVisible();
    await expect(
      page
        .getByTestId('task-picker-chips')
        .locator('[data-testid="task-picker-chip"][data-task-name="Limpar fogão"]'),
    ).toBeVisible();

    const savedTasks = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('meuponto:v1:tasks') ?? '[]') as TaskItem[],
    );
    const created = savedTasks.find((t) => t.name === 'Limpar fogão');
    expect(created).toBeDefined();
    expect(created?.active).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test('CC-006: impede criar duplicata com espaços extras e casing diferente ("  lavar LOUÇA  ")', async ({
    page,
  }) => {
    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [makeTask('t1', 'Lavar louça', true)]);

    await page.getByTestId('task-picker-input').click();
    await page.getByTestId('task-picker-input').fill('  lavar LOUÇA  ');

    const existingOption = page.locator(
      '[data-testid="task-picker-option"][data-task-name="Lavar louça"]',
    );
    await expect(existingOption).toBeVisible();
    await expect(page.getByTestId('task-picker-create-option')).toHaveCount(0);

    await existingOption.click();
    await expect(
      page.locator('[data-testid="task-picker-chip"][data-task-name="Lavar louça"]'),
    ).toBeVisible();

    const savedTasks = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('meuponto:v1:tasks') ?? '[]') as TaskItem[],
    );
    expect(savedTasks).toHaveLength(1);
  });

  test('CC-007: tarefa inativa nunca aparece nas sugestões do autocomplete da Tela 1', async ({
    page,
  }) => {
    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [
      makeTask('t1', 'Lavar louça', true),
      makeTask('t2', 'Passar pano', false),
    ]);

    await page.getByTestId('task-picker-input').click();
    await page.getByTestId('task-picker-input').fill('Passar');

    await expect(
      page.locator('[data-testid="task-picker-option"][data-task-name="Passar pano"]'),
    ).toHaveCount(0);

    await page.getByTestId('task-picker-input').fill('Lavar');
    await expect(
      page.locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="task-picker-option"][data-task-name="Passar pano"]'),
    ).toHaveCount(0);
  });

  test('CC-008: inicia ponto com tarefa selecionada, exibe cronômetro ao vivo e encerra limpando a Tela 1', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [makeTask('t1', 'Lavar louça', true)]);

    await expect(page.getByTestId('start-punch-btn')).toBeDisabled();

    await page.getByTestId('task-picker-input').click();
    await page
      .locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]')
      .click();

    await expect(page.getByTestId('start-punch-btn')).toBeEnabled();
    await page.getByTestId('start-punch-btn').click();

    await expect(page.getByTestId('active-punch-card')).toBeVisible();
    await expect(page.getByTestId('active-timer')).toBeVisible();
    await expect(page.getByTestId('active-timer')).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
    await expect(page.getByTestId('stop-punch-btn')).toBeVisible();
    await expect(page.getByTestId('start-punch-btn')).toHaveCount(0);

    const openEntries = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('meuponto:v1:entries') ?? '[]') as TimeEntry[],
    );
    expect(openEntries).toHaveLength(1);
    expect(openEntries[0]?.status).toBe('open');
    expect(openEntries[0]?.userEmail).toBe(PERSON1_EMAIL);
    expect(openEntries[0]?.endAt).toBeNull();

    await page.getByTestId('stop-punch-btn').click();

    await expect(page.getByTestId('active-punch-card')).toHaveCount(0);
    await expect(page.getByTestId('task-picker-input')).toBeVisible();
    await expect(page.getByTestId('start-punch-btn')).toBeVisible();
    await expect(page.getByTestId('start-punch-btn')).toBeDisabled();

    const closedEntries = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('meuponto:v1:entries') ?? '[]') as TimeEntry[],
    );
    expect(closedEntries).toHaveLength(1);
    expect(closedEntries[0]?.status).toBe('closed');
    expect(closedEntries[0]?.endAt).not.toBeNull();
    expect(closedEntries[0]?.durationSeconds).toBeGreaterThanOrEqual(1);
    expect(pageErrors).toEqual([]);
  });

  test('CC-009: restaura ponto aberto após recuar startAt em 120s e recarregar a página marcando 00:02:0X', async ({
    page,
  }) => {
    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [makeTask('t1', 'Lavar louça', true)]);

    await page.getByTestId('task-picker-input').click();
    await page
      .locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]')
      .click();
    await page.getByTestId('start-punch-btn').click();
    await expect(page.getByTestId('active-punch-card')).toBeVisible();

    await page.evaluate(() => {
      const entries = JSON.parse(
        localStorage.getItem('meuponto:v1:entries') ?? '[]',
      ) as TimeEntry[];
      const updated = entries.map((entry) =>
        entry.status === 'open'
          ? { ...entry, startAt: entry.startAt - 120_000 }
          : entry,
      );
      localStorage.setItem('meuponto:v1:entries', JSON.stringify(updated));
    });

    await page.reload();

    await expect(page.getByTestId('active-punch-card')).toBeVisible();
    await expect(page.getByTestId('active-timer')).toHaveText(/^00:02:[0-1]\d$/);
  });

  test('CC-010: impede segundo ponto open do mesmo usuário inclusive em 2ª aba do mesmo context (MUST NOT)', async ({
    page,
    context,
  }) => {
    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [makeTask('t1', 'Lavar louça', true)]);

    const page2 = await context.newPage();
    await page2.goto('/');
    await expect(page2.getByTestId('nav-profile')).toBeVisible();
    await expect(page2.getByTestId('start-punch-btn')).toBeVisible();

    // Aba 1 inicia o ponto
    await page.getByTestId('task-picker-input').click();
    await page
      .locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]')
      .click();
    await page.getByTestId('start-punch-btn').click();

    await expect(page.getByTestId('active-punch-card')).toBeVisible();
    await expect(page.getByTestId('start-punch-btn')).toHaveCount(0);

    // Aba 2 já aberta sincroniza e bloqueia início de segundo ponto
    await expect(page2.getByTestId('active-punch-card')).toBeVisible();
    await expect(page2.getByTestId('start-punch-btn')).toHaveCount(0);

    // Nova aba aberta depois também entra direto no ponto ativo sem botão de iniciar
    const page3 = await context.newPage();
    await page3.goto('/');
    await expect(page3.getByTestId('active-punch-card')).toBeVisible();
    await expect(page3.getByTestId('start-punch-btn')).toHaveCount(0);

    const entries = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('meuponto:v1:entries') ?? '[]') as TimeEntry[],
    );
    const openForPerson1 = entries.filter(
      (e) => e.userEmail === PERSON1_EMAIL && e.status === 'open',
    );
    expect(openForPerson1).toHaveLength(1);

    await page2.close();
    await page3.close();
  });

  test('CC-011: permite que Pessoa 1 e Pessoa 2 tenham 1 ponto aberto simultâneo sem interferir entre si', async ({
    page,
  }) => {
    // Pessoa 1 inicia ponto
    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [makeTask('t1', 'Lavar louça', true)]);

    await page.getByTestId('task-picker-input').click();
    await page
      .locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]')
      .click();
    await page.getByTestId('start-punch-btn').click();
    await expect(page.getByTestId('active-punch-card')).toBeVisible();

    // Pessoa 1 faz logout sem encerrar o próprio ponto
    await page.getByTestId('nav-profile').click();
    await page.getByTestId('profile-logout-btn').click();
    await expect(page.getByTestId('login-google-btn')).toBeVisible();

    // Pessoa 2 entra e encontra Tela 1 livre para iniciar o próprio ponto
    await loginMockGoogle(page, PERSON2_EMAIL);
    await expect(page.getByTestId('active-punch-card')).toHaveCount(0);
    await expect(page.getByTestId('start-punch-btn')).toBeVisible();

    await page.getByTestId('task-picker-input').click();
    await page
      .locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]')
      .click();
    await page.getByTestId('start-punch-btn').click();
    await expect(page.getByTestId('active-punch-card')).toBeVisible();

    const entries = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('meuponto:v1:entries') ?? '[]') as TimeEntry[],
    );
    const openEntries = entries.filter((e) => e.status === 'open');
    expect(openEntries).toHaveLength(2);
    expect(openEntries.some((e) => e.userEmail === PERSON1_EMAIL)).toBe(true);
    expect(openEntries.some((e) => e.userEmail === PERSON2_EMAIL)).toBe(true);
  });

  test('CC-012: renomear e inativar tarefa na Tela 2 reflete imediatamente no autocomplete da Tela 1', async ({
    page,
  }) => {
    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [
      makeTask('t1', 'Lavar louça', true),
      makeTask('t2', 'Dobrar roupas', true),
    ]);

    await page.getByTestId('nav-tab-tasks').click();

    const lavarRow = page.locator(
      '[data-testid="task-row"][data-task-name="Lavar louça"]',
    );
    await expect(lavarRow).toBeVisible();
    await lavarRow.getByTestId('task-rename-btn').click();
    await page.getByTestId('task-rename-input').fill('Lavar louça e pia');
    await page.getByTestId('task-rename-save').click();

    await expect(
      page.locator('[data-testid="task-row"][data-task-name="Lavar louça e pia"]'),
    ).toBeVisible();

    const dobrarRow = page.locator(
      '[data-testid="task-row"][data-task-name="Dobrar roupas"]',
    );
    await dobrarRow.getByTestId('task-toggle-active-btn').click();

    await page.getByTestId('nav-tab-punch').click();

    await page.getByTestId('task-picker-input').click();
    await page.getByTestId('task-picker-input').fill('Lavar');
    await expect(
      page.locator(
        '[data-testid="task-picker-option"][data-task-name="Lavar louça e pia"]',
      ),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]'),
    ).toHaveCount(0);

    await page.getByTestId('task-picker-input').fill('Dobrar');
    await expect(
      page.locator('[data-testid="task-picker-option"][data-task-name="Dobrar roupas"]'),
    ).toHaveCount(0);
  });

  test('CC-013: reativar tarefa inativa na Tela 2 devolve sugestão ao autocomplete da Tela 1', async ({
    page,
  }) => {
    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [makeTask('t1', 'Passar pano', false)]);

    await page.getByTestId('nav-tab-tasks').click();
    await page.getByTestId('tasks-filter-inactive').click();

    const row = page.locator(
      '[data-testid="task-row"][data-task-name="Passar pano"]',
    );
    await expect(row).toBeVisible();
    await row.getByTestId('task-toggle-active-btn').click();

    await page.getByTestId('tasks-filter-active').click();
    await expect(
      page.locator('[data-testid="task-row"][data-task-name="Passar pano"]'),
    ).toBeVisible();

    await page.getByTestId('nav-tab-punch').click();
    await page.getByTestId('task-picker-input').click();
    await page.getByTestId('task-picker-input').fill('Passar');

    await expect(
      page.locator('[data-testid="task-picker-option"][data-task-name="Passar pano"]'),
    ).toBeVisible();
  });

  test('CC-013b: bloqueia exclusão física de tarefa com pontos oferecendo Inativar e exclui normalmente tarefa sem uso', async ({
    page,
  }) => {
    await loginMockGoogle(page, PERSON1_EMAIL);
    await seedTasksAndReload(page, [
      makeTask('t-used', 'Lavar louça', true),
      makeTask('t-unused', 'Organizar gaveta', true),
    ]);

    // Registra 1 ponto real na tarefa "Lavar louça"
    await page.getByTestId('task-picker-input').click();
    await page
      .locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]')
      .click();
    await page.getByTestId('start-punch-btn').click();
    await expect(page.getByTestId('stop-punch-btn')).toBeVisible();
    await page.getByTestId('stop-punch-btn').click();
    await expect(page.getByTestId('start-punch-btn')).toBeVisible();

    // Vai para Tela 2 tentar excluir tarefa usada
    await page.getByTestId('nav-tab-tasks').click();

    const usedRow = page.locator(
      '[data-testid="task-row"][data-task-name="Lavar louça"]',
    );
    await usedRow.getByTestId('task-delete-btn').click();

    await expect(page.getByTestId('task-delete-dialog')).toBeVisible();
    await expect(page.getByTestId('task-delete-blocked-msg')).toBeVisible();
    await expect(page.getByTestId('task-delete-confirm-btn')).toHaveCount(0);
    await expect(page.getByTestId('task-delete-inactivate-btn')).toBeVisible();

    await page.getByTestId('task-delete-inactivate-btn').click();
    await expect(page.getByTestId('task-delete-dialog')).toHaveCount(0);

    // Confirma que "Lavar louça" continua no catálogo marcada como inativa
    const tasksAfterBlock = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('meuponto:v1:tasks') ?? '[]') as TaskItem[],
    );
    const usedAfter = tasksAfterBlock.find((t) => t.id === 't-used');
    expect(usedAfter).toBeDefined();
    expect(usedAfter?.active).toBe(false);

    // Agora exclui a tarefa sem pontos ("Organizar gaveta")
    await page.getByTestId('tasks-filter-all').click();
    const unusedRow = page.locator(
      '[data-testid="task-row"][data-task-name="Organizar gaveta"]',
    );
    await unusedRow.getByTestId('task-delete-btn').click();

    await expect(page.getByTestId('task-delete-dialog')).toBeVisible();
    await expect(page.getByTestId('task-delete-blocked-msg')).toHaveCount(0);
    await expect(page.getByTestId('task-delete-confirm-btn')).toBeVisible();

    await page.getByTestId('task-delete-confirm-btn').click();
    await expect(page.getByTestId('task-delete-dialog')).toHaveCount(0);
    await expect(
      page.locator('[data-testid="task-row"][data-task-name="Organizar gaveta"]'),
    ).toHaveCount(0);

    const tasksAfterDelete = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('meuponto:v1:tasks') ?? '[]') as TaskItem[],
    );
    expect(tasksAfterDelete.some((t) => t.id === 't-unused')).toBe(false);
    expect(tasksAfterDelete.some((t) => t.id === 't-used')).toBe(true);
  });
});
