import { expect, test, type Page } from '@playwright/test';
import type { TaskItem, TimeEntry, UserProfile } from '../../src/domain/types';

const PERSON1_EMAIL = 'admin@example.com';
const PERSON1_NAME = 'Pessoa 1';
const PERSON1_EDITED_NAME = 'Pessoa 1 Editada';
const PERSON2_EMAIL = 'membro@example.com';
const PERSON2_NAME = 'Pessoa 2';

const STORAGE_KEYS = {
  profiles: 'meuponto:v1:profiles',
  tasks: 'meuponto:v1:tasks',
  entries: 'meuponto:v1:entries',
} as const;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function toLocalDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toLocalDateTimeInput(date: Date): string {
  return `${toLocalDateInput(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function normalizeName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildDefaultProfiles(nowMs: number): UserProfile[] {
  return [
    {
      email: PERSON1_EMAIL,
      uid: `local:${PERSON1_EMAIL}`,
      displayName: PERSON1_NAME,
      role: 'admin',
      updatedAt: nowMs,
    },
    {
      email: PERSON2_EMAIL,
      uid: `local:${PERSON2_EMAIL}`,
      displayName: PERSON2_NAME,
      role: 'member',
      updatedAt: nowMs,
    },
  ];
}

function makeTask(id: string, name: string, nowMs: number): TaskItem {
  return {
    id,
    name,
    nameNormalized: normalizeName(name),
    active: true,
    createdAt: nowMs,
    updatedAt: nowMs,
    createdByEmail: PERSON1_EMAIL,
  };
}

function makeClosedEntry(params: {
  id: string;
  userEmail: string;
  tasks: Array<{ id: string; name: string }>;
  startAt: number;
  durationSeconds: number;
  hasAdjustment?: boolean;
  adjustmentType?: 'edited' | 'manual_forgotten' | null;
  justification?: string | null;
  originalStartAt?: number | null;
  originalEndAt?: number | null;
  adjustedAt?: number | null;
  adjustedByEmail?: string | null;
}): TimeEntry {
  const endAt = params.startAt + params.durationSeconds * 1000;
  return {
    id: params.id,
    userId: `local:${params.userEmail}`,
    userEmail: params.userEmail,
    taskIds: params.tasks.map((t) => t.id),
    taskSnapshots: params.tasks,
    startAt: params.startAt,
    endAt,
    durationSeconds: params.durationSeconds,
    status: 'closed',
    hasAdjustment: params.hasAdjustment ?? false,
    adjustmentType: params.adjustmentType ?? null,
    justification: params.justification ?? null,
    originalStartAt: params.originalStartAt ?? null,
    originalEndAt: params.originalEndAt ?? null,
    adjustedAt: params.adjustedAt ?? null,
    adjustedByEmail: params.adjustedByEmail ?? null,
    createdAt: params.startAt,
    updatedAt: params.adjustedAt ?? endAt,
  };
}

async function seedAndLogin(
  page: Page,
  options: {
    loginAs?: 'person1' | 'person2';
    profiles?: UserProfile[];
    tasks?: TaskItem[];
    entries?: TimeEntry[];
  } = {},
): Promise<void> {
  const nowMs = Date.now();
  const profiles = options.profiles ?? buildDefaultProfiles(nowMs);
  const tasks = options.tasks ?? [];
  const entries = options.entries ?? [];

  await page.goto('/');
  await page.evaluate(
    ({ keys, data }) => {
      localStorage.clear();
      localStorage.setItem(keys.profiles, JSON.stringify(data.profiles));
      localStorage.setItem(keys.tasks, JSON.stringify(data.tasks));
      localStorage.setItem(keys.entries, JSON.stringify(data.entries));
    },
    {
      keys: STORAGE_KEYS,
      data: { profiles, tasks, entries },
    },
  );
  await page.reload();

  await expect(page.getByTestId('login-google-btn')).toBeVisible();
  await page.getByTestId('login-google-btn').click();
  await expect(page.getByTestId('login-mock-google-picker')).toBeVisible();

  const targetEmail =
    options.loginAs === 'person2' ? PERSON2_EMAIL : PERSON1_EMAIL;
  await page
    .locator(`[data-testid="login-mock-google-user"][data-user-email="${targetEmail}"]`)
    .click();
  await expect(page.getByTestId('nav-profile')).toBeVisible();
}

test.describe('Relatórios, Ajustes e Justificativas (CC-014 a CC-020 + CC-003)', () => {
  test('CC-014: relatório diário exibe Comparativo e divisão igualitária Por Tarefa', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const now = new Date();
    const nowMs = now.getTime();
    const taskA = makeTask('task-a', 'A', nowMs);
    const taskB = makeTask('task-b', 'B', nowMs);
    const taskC = makeTask('task-c', 'C', nowMs);

    const person1Start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      8,
      0,
      0,
      0,
    ).getTime();
    const person2Start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      10,
      0,
      0,
      0,
    ).getTime();

    await seedAndLogin(page, {
      loginAs: 'person1',
      tasks: [taskA, taskB, taskC],
      entries: [
        makeClosedEntry({
          id: 'entry-person1-60m',
          userEmail: PERSON1_EMAIL,
          tasks: [
            { id: taskA.id, name: taskA.name },
            { id: taskB.id, name: taskB.name },
            { id: taskC.id, name: taskC.name },
          ],
          startAt: person1Start,
          durationSeconds: 3600,
        }),
        makeClosedEntry({
          id: 'entry-person2-30m',
          userEmail: PERSON2_EMAIL,
          tasks: [{ id: taskA.id, name: taskA.name }],
          startAt: person2Start,
          durationSeconds: 1800,
        }),
      ],
    });

    await page.getByTestId('nav-tab-reports').click();
    await page.getByTestId('report-period-daily').click();

    // Modo Comparativo
    await page.getByTestId('report-mode-comparison').click();
    const person1Card = page.locator(
      `[data-testid="report-comparison-card"][data-user-email="${PERSON1_EMAIL}"]`,
    );
    const person2Card = page.locator(
      `[data-testid="report-comparison-card"][data-user-email="${PERSON2_EMAIL}"]`,
    );

    await expect(person1Card).toBeVisible();
    await expect(person1Card.getByTestId('report-comparison-total')).toHaveText('1h 00m');
    await expect(person2Card).toBeVisible();
    await expect(person2Card.getByTestId('report-comparison-total')).toHaveText('30m');

    // Modo Por Tarefa (divisão igualitária: 60m / 3 = 20m cada)
    await page.getByTestId('report-mode-by-task').click();
    const person1Section = page.locator(
      `[data-testid="report-by-task-section"][data-user-email="${PERSON1_EMAIL}"]`,
    );
    const person2Section = page.locator(
      `[data-testid="report-by-task-section"][data-user-email="${PERSON2_EMAIL}"]`,
    );

    await expect(person1Section).toBeVisible();
    for (const taskName of ['A', 'B', 'C']) {
      const item = person1Section.locator(
        `[data-testid="report-by-task-item"][data-task-name="${taskName}"]`,
      );
      await expect(item).toBeVisible();
      await expect(item.getByTestId('report-by-task-duration')).toHaveText('20m');
    }

    await expect(person2Section).toBeVisible();
    const person2TaskA = person2Section.locator(
      `[data-testid="report-by-task-item"][data-task-name="A"]`,
    );
    await expect(person2TaskA).toBeVisible();
    await expect(person2TaskA.getByTestId('report-by-task-duration')).toHaveText('30m');
    expect(pageErrors).toEqual([]);
  });

  test('CC-015: filtro personalizado cruzando 3 meses soma 100s em 3 tarefas sem perda nem NaN e exibe estado vazio limpo', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const nowMs = Date.now();
    const taskA = makeTask('task-a', 'A', nowMs);
    const taskB = makeTask('task-b', 'B', nowMs);
    const taskC = makeTask('task-c', 'C', nowMs);

    const tasks = [
      { id: taskA.id, name: taskA.name },
      { id: taskB.id, name: taskB.name },
      { id: taskC.id, name: taskC.name },
    ];

    // Três pontos de 100s divididos entre 3 tarefas cruzando Outubro, Novembro e Dezembro de 2026:
    // - 1 ponto isolado (100s / 3 = 33.33...s por tarefa -> < 1m cada)
    // - 3 pontos somados no período completo = 300s = 5m exatos (sem perda de segundos intermediários)
    const octStart = new Date(2026, 9, 20, 10, 0, 0, 0).getTime();
    const novStart = new Date(2026, 10, 15, 10, 0, 0, 0).getTime();
    const decStart = new Date(2026, 11, 10, 10, 0, 0, 0).getTime();

    await seedAndLogin(page, {
      loginAs: 'person1',
      tasks: [taskA, taskB, taskC],
      entries: [
        makeClosedEntry({
          id: 'entry-oct-100s',
          userEmail: PERSON1_EMAIL,
          tasks,
          startAt: octStart,
          durationSeconds: 100,
        }),
        makeClosedEntry({
          id: 'entry-nov-100s',
          userEmail: PERSON1_EMAIL,
          tasks,
          startAt: novStart,
          durationSeconds: 100,
        }),
        makeClosedEntry({
          id: 'entry-dec-100s',
          userEmail: PERSON1_EMAIL,
          tasks,
          startAt: decStart,
          durationSeconds: 100,
        }),
      ],
    });

    await page.getByTestId('nav-tab-reports').click();
    await page.getByTestId('report-period-custom').click();

    // 1) Intervalo cruzando 3 meses (2026-10-15 a 2026-12-20): soma exata de 300s = 5m
    await page.getByTestId('report-custom-start').fill('2026-10-15');
    await page.getByTestId('report-custom-end').fill('2026-12-20');

    await page.getByTestId('report-mode-comparison').click();
    const person1Card = page.locator(
      `[data-testid="report-comparison-card"][data-user-email="${PERSON1_EMAIL}"]`,
    );
    await expect(person1Card.getByTestId('report-comparison-total')).toHaveText('5m');

    await page.getByTestId('report-mode-by-task').click();
    const person1Section = page.locator(
      `[data-testid="report-by-task-section"][data-user-email="${PERSON1_EMAIL}"]`,
    );
    for (const taskName of ['A', 'B', 'C']) {
      const durationEl = person1Section
        .locator(`[data-testid="report-by-task-item"][data-task-name="${taskName}"]`)
        .getByTestId('report-by-task-duration');
      await expect(durationEl).toBeVisible();
      await expect(durationEl).not.toContainText('NaN');
      await expect(durationEl).not.toHaveText('0m');
      await expect(durationEl).not.toHaveText('< 1m');
    }

    // 2) Intervalo só de outubro (1 ponto de 100s dividido em 3 tarefas)
    await page.getByTestId('report-custom-start').fill('2026-10-15');
    await page.getByTestId('report-custom-end').fill('2026-10-31');

    await page.getByTestId('report-mode-comparison').click();
    const singlePointTotal = await person1Card
      .getByTestId('report-comparison-total')
      .innerText();
    expect(singlePointTotal).not.toContain('NaN');
    expect(singlePointTotal.trim()).not.toBe('0m');
    expect(singlePointTotal.trim()).not.toBe('< 1m');

    await page.getByTestId('report-mode-by-task').click();
    for (const taskName of ['A', 'B', 'C']) {
      const durationEl = person1Section
        .locator(`[data-testid="report-by-task-item"][data-task-name="${taskName}"]`)
        .getByTestId('report-by-task-duration');
      await expect(durationEl).toHaveText('< 1m');
    }

    // 3) Período sem registros exibe estado vazio limpo e zero "NaN"
    await page.getByTestId('report-custom-start').fill('2025-01-01');
    await page.getByTestId('report-custom-end').fill('2025-01-31');

    await expect(page.getByTestId('report-empty-state')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('NaN');
    expect(pageErrors).toEqual([]);
  });

  test('CC-016: ponto em andamento (status open) de 25m exibe aviso e nunca soma nos totais (MUST NOT)', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const nowMs = Date.now();
    const twentyFiveMinAgo = nowMs - 25 * 60 * 1000;
    const taskLouca = makeTask('task-louca', 'Lavar louça', nowMs);

    const openEntry: TimeEntry = {
      id: 'entry-open-25m',
      userId: `local:${PERSON1_EMAIL}`,
      userEmail: PERSON1_EMAIL,
      taskIds: [taskLouca.id],
      taskSnapshots: [{ id: taskLouca.id, name: taskLouca.name }],
      startAt: twentyFiveMinAgo,
      endAt: null,
      durationSeconds: null,
      status: 'open',
      hasAdjustment: false,
      adjustmentType: null,
      justification: null,
      originalStartAt: null,
      originalEndAt: null,
      adjustedAt: null,
      adjustedByEmail: null,
      createdAt: twentyFiveMinAgo,
      updatedAt: twentyFiveMinAgo,
    };

    await seedAndLogin(page, {
      loginAs: 'person2',
      tasks: [taskLouca],
      entries: [openEntry],
    });

    await page.getByTestId('nav-tab-reports').click();
    await page.getByTestId('report-period-daily').click();

    await expect(page.getByTestId('report-open-warning')).toBeVisible();
    await page.getByTestId('report-mode-comparison').click();

    const person1Card = page.locator(
      `[data-testid="report-comparison-card"][data-user-email="${PERSON1_EMAIL}"]`,
    );
    const person2Card = page.locator(
      `[data-testid="report-comparison-card"][data-user-email="${PERSON2_EMAIL}"]`,
    );

    await expect(person1Card.getByTestId('report-comparison-total')).toHaveText('0m');
    await expect(person2Card.getByTestId('report-comparison-total')).toHaveText('0m');
    await expect(page.locator('body')).not.toContainText('25m');
    await expect(page.locator('body')).not.toContainText('NaN');
    expect(pageErrors).toEqual([]);
  });

  test('CC-017: lança ponto esquecido de ontem (19:00-20:00), lista em Justificativas e soma 1h 00m no relatório', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const now = new Date();
    const nowMs = now.getTime();
    const taskCozinhar = makeTask('task-cozinhar', 'Cozinhar', nowMs);

    const yesterdayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      19,
      0,
      0,
      0,
    );
    const yesterdayEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      20,
      0,
      0,
      0,
    );
    const yesterdayDate = toLocalDateInput(yesterdayStart);

    await seedAndLogin(page, {
      loginAs: 'person1',
      tasks: [taskCozinhar],
      entries: [],
    });

    await page.getByTestId('nav-tab-adjustments').click();
    await page.getByTestId('adj-subtab-forgot').click();

    await expect(page.getByTestId('adj-forgot-person-select')).toHaveValue(PERSON1_EMAIL);
    await page
      .getByTestId('adj-forgot-start-input')
      .fill(toLocalDateTimeInput(yesterdayStart));
    await page
      .getByTestId('adj-forgot-end-input')
      .fill(toLocalDateTimeInput(yesterdayEnd));

    await page.getByTestId('forgot-task-picker-input').fill('Cozinhar');
    await page
      .locator('[data-testid="forgot-task-picker-option"][data-task-name="Cozinhar"]')
      .click();
    await expect(
      page.locator('[data-testid="forgot-task-picker-chip"][data-task-name="Cozinhar"]'),
    ).toBeVisible();

    await page
      .getByTestId('adj-forgot-justification-input')
      .fill('Esqueci o celular no quarto');
    await page.getByTestId('adj-forgot-submit-btn').click();
    await expect(page.getByTestId('adj-forgot-error')).toHaveCount(0);

    // Verifica na listagem de justificativas
    await page.getByTestId('adj-subtab-justifications').click();
    const forgottenCard = page.locator(
      '[data-testid="justification-card"][data-adjustment-type="manual_forgotten"]',
    );
    await expect(forgottenCard).toHaveCount(1);
    await expect(forgottenCard).toContainText(PERSON1_NAME);
    await expect(forgottenCard).toContainText('Cozinhar');
    await expect(forgottenCard).toContainText('1h 00m');
    await expect(forgottenCard).toContainText('Esqueci o celular no quarto');

    // Verifica soma no relatório personalizado de ontem
    await page.getByTestId('nav-tab-reports').click();
    await page.getByTestId('report-period-custom').click();
    await page.getByTestId('report-custom-start').fill(yesterdayDate);
    await page.getByTestId('report-custom-end').fill(yesterdayDate);

    await page.getByTestId('report-mode-comparison').click();
    const person1Card = page.locator(
      `[data-testid="report-comparison-card"][data-user-email="${PERSON1_EMAIL}"]`,
    );
    await expect(person1Card.getByTestId('report-comparison-total')).toHaveText('1h 00m');
    expect(pageErrors).toEqual([]);
  });

  test('CC-018: fecha ponto open aberto ontem com horário 21:30 e justificativa, liberando a Tela 1', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const now = new Date();
    const nowMs = now.getTime();
    const taskLouca = makeTask('task-louca', 'Lavar louça', nowMs);

    const yesterdayOpenStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      20,
      0,
      0,
      0,
    );
    const yesterdayTargetEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      21,
      30,
      0,
      0,
    );

    const openEntry: TimeEntry = {
      id: 'entry-open-yesterday',
      userId: `local:${PERSON1_EMAIL}`,
      userEmail: PERSON1_EMAIL,
      taskIds: [taskLouca.id],
      taskSnapshots: [{ id: taskLouca.id, name: taskLouca.name }],
      startAt: yesterdayOpenStart.getTime(),
      endAt: null,
      durationSeconds: null,
      status: 'open',
      hasAdjustment: false,
      adjustmentType: null,
      justification: null,
      originalStartAt: null,
      originalEndAt: null,
      adjustedAt: null,
      adjustedByEmail: null,
      createdAt: yesterdayOpenStart.getTime(),
      updatedAt: yesterdayOpenStart.getTime(),
    };

    await seedAndLogin(page, {
      loginAs: 'person1',
      tasks: [taskLouca],
      entries: [openEntry],
    });

    // Antes do ajuste, Tela 1 mostra o ponto aberto
    await expect(page.getByTestId('active-punch-card')).toBeVisible();
    await expect(page.getByTestId('start-punch-btn')).toHaveCount(0);

    // Abre Ajustes -> Ajustar Ponto e fecha o ponto aberto
    await page.getByTestId('nav-tab-adjustments').click();
    await page.getByTestId('adj-subtab-edit').click();

    const openRow = page.locator(
      '[data-testid="adj-entry-row"][data-entry-status="open"]',
    );
    await expect(openRow).toHaveCount(1);
    await openRow.getByTestId('adj-entry-edit-btn').click();

    await page
      .getByTestId('adj-edit-end-input')
      .fill(toLocalDateTimeInput(yesterdayTargetEnd));
    await page
      .getByTestId('adj-edit-justification-input')
      .fill('Esqueci de fechar antes de dormir');
    await page.getByTestId('adj-edit-submit-btn').click();

    await expect(page.getByTestId('adj-edit-error')).toHaveCount(0);
    await expect(
      page.locator('[data-testid="adj-entry-row"][data-entry-status="open"]'),
    ).toHaveCount(0);

    // Confirma persistência fechada no localStorage
    const entriesRaw = await page.evaluate(() =>
      localStorage.getItem('meuponto:v1:entries'),
    );
    expect(entriesRaw).not.toBeNull();
    const savedEntries = JSON.parse(entriesRaw!) as TimeEntry[];
    expect(savedEntries).toHaveLength(1);
    expect(savedEntries[0].status).toBe('closed');
    expect(savedEntries[0].durationSeconds).toBe(5400);
    expect(savedEntries[0].hasAdjustment).toBe(true);
    expect(savedEntries[0].adjustmentType).toBe('edited');
    expect(savedEntries[0].justification).toBe('Esqueci de fechar antes de dormir');

    // Tela 1 volta a liberar novo ponto
    await page.getByTestId('nav-tab-punch').click();
    await expect(page.getByTestId('active-punch-card')).toHaveCount(0);
    await expect(page.getByTestId('start-punch-btn')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('CC-019: bloqueia justificativa vazia e endAt <= startAt preservando localStorage intacto (MUST NOT)', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const now = new Date();
    const nowMs = now.getTime();
    const taskCama = makeTask('task-cama', 'Arrumar cama', nowMs);

    const existingStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      14,
      0,
      0,
      0,
    );
    const existingEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      15,
      0,
      0,
      0,
    );

    const existingEntry = makeClosedEntry({
      id: 'entry-existing-1',
      userEmail: PERSON1_EMAIL,
      tasks: [{ id: taskCama.id, name: taskCama.name }],
      startAt: existingStart.getTime(),
      durationSeconds: 3600,
    });

    await seedAndLogin(page, {
      loginAs: 'person1',
      tasks: [taskCama],
      entries: [existingEntry],
    });

    const initialEntriesRaw = await page.evaluate(() =>
      localStorage.getItem('meuponto:v1:entries'),
    );
    expect(initialEntriesRaw).not.toBeNull();

    await page.getByTestId('nav-tab-adjustments').click();

    // 1) Fluxo Ponto Esquecido (adj-subtab-forgot)
    await page.getByTestId('adj-subtab-forgot').click();
    const forgotStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      10,
      0,
      0,
      0,
    );
    const forgotValidEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      11,
      0,
      0,
      0,
    );
    const forgotBeforeEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
      9,
      30,
      0,
      0,
    );

    await page
      .getByTestId('adj-forgot-start-input')
      .fill(toLocalDateTimeInput(forgotStart));
    await page
      .getByTestId('adj-forgot-end-input')
      .fill(toLocalDateTimeInput(forgotValidEnd));
    await page.getByTestId('forgot-task-picker-input').fill('Arrumar cama');
    await page
      .locator('[data-testid="forgot-task-picker-option"][data-task-name="Arrumar cama"]')
      .click();

    // 1a) Justificativa apenas com espaços
    await page.getByTestId('adj-forgot-justification-input').fill('   ');
    await page.getByTestId('adj-forgot-submit-btn').click();
    await expect(page.getByTestId('adj-forgot-error')).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem('meuponto:v1:entries')),
    ).toBe(initialEntriesRaw);

    // 1b) endAt < startAt
    await page
      .getByTestId('adj-forgot-justification-input')
      .fill('Justificativa válida');
    await page
      .getByTestId('adj-forgot-end-input')
      .fill(toLocalDateTimeInput(forgotBeforeEnd));
    await page.getByTestId('adj-forgot-submit-btn').click();
    await expect(page.getByTestId('adj-forgot-error')).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem('meuponto:v1:entries')),
    ).toBe(initialEntriesRaw);

    // 1c) endAt === startAt
    await page
      .getByTestId('adj-forgot-end-input')
      .fill(toLocalDateTimeInput(forgotStart));
    await page.getByTestId('adj-forgot-submit-btn').click();
    await expect(page.getByTestId('adj-forgot-error')).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem('meuponto:v1:entries')),
    ).toBe(initialEntriesRaw);

    // 2) Fluxo Ajustar Ponto (adj-subtab-edit)
    await page.getByTestId('adj-subtab-edit').click();
    await page
      .locator('[data-testid="adj-entry-row"]')
      .first()
      .getByTestId('adj-entry-edit-btn')
      .click();

    // 2a) Justificativa apenas com espaços
    await page
      .getByTestId('adj-edit-end-input')
      .fill(toLocalDateTimeInput(new Date(existingEnd.getTime() + 30 * 60_000)));
    await page.getByTestId('adj-edit-justification-input').fill('   ');
    await page.getByTestId('adj-edit-submit-btn').click();
    await expect(page.getByTestId('adj-edit-error')).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem('meuponto:v1:entries')),
    ).toBe(initialEntriesRaw);

    // 2b) endAt < startAt
    const editBeforeStart = new Date(existingStart.getTime() - 30 * 60_000);
    await page
      .getByTestId('adj-edit-justification-input')
      .fill('Corrigindo saída');
    await page
      .getByTestId('adj-edit-end-input')
      .fill(toLocalDateTimeInput(editBeforeStart));
    await page.getByTestId('adj-edit-submit-btn').click();
    await expect(page.getByTestId('adj-edit-error')).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem('meuponto:v1:entries')),
    ).toBe(initialEntriesRaw);

    // 2c) endAt === startAt
    await page
      .getByTestId('adj-edit-end-input')
      .fill(toLocalDateTimeInput(existingStart));
    await page.getByTestId('adj-edit-submit-btn').click();
    await expect(page.getByTestId('adj-edit-error')).toBeVisible();
    expect(
      await page.evaluate(() => localStorage.getItem('meuponto:v1:entries')),
    ).toBe(initialEntriesRaw);
    expect(pageErrors).toEqual([]);
  });

  test('CC-020: listagem de Justificativas exibe somente os 2 registros ajustados/esquecidos do mais recente para o mais antigo', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const nowMs = Date.now();
    const taskNormal = makeTask('task-normal', 'Tarefa Normal Sem Ajuste', nowMs);
    const taskLouca = makeTask('task-louca', 'Lavar louça', nowMs);
    const taskCozinhar = makeTask('task-cozinhar', 'Cozinhar', nowMs);

    const normal1 = makeClosedEntry({
      id: 'entry-normal-1',
      userEmail: PERSON1_EMAIL,
      tasks: [{ id: taskNormal.id, name: taskNormal.name }],
      startAt: nowMs - 20 * 60_000,
      durationSeconds: 600,
    });
    const normal2 = makeClosedEntry({
      id: 'entry-normal-2',
      userEmail: PERSON2_EMAIL,
      tasks: [{ id: taskNormal.id, name: taskNormal.name }],
      startAt: nowMs - 4 * 3600_000,
      durationSeconds: 900,
    });
    const forgottenOlder = makeClosedEntry({
      id: 'entry-forgotten-older',
      userEmail: PERSON2_EMAIL,
      tasks: [{ id: taskCozinhar.id, name: taskCozinhar.name }],
      startAt: nowMs - 6 * 3600_000,
      durationSeconds: 1800,
      hasAdjustment: true,
      adjustmentType: 'manual_forgotten',
      justification: 'Esqueci o celular no sofá',
      adjustedAt: nowMs - 2 * 3600_000,
      adjustedByEmail: PERSON2_EMAIL,
    });
    const editedNewer = makeClosedEntry({
      id: 'entry-edited-newer',
      userEmail: PERSON1_EMAIL,
      tasks: [{ id: taskLouca.id, name: taskLouca.name }],
      startAt: nowMs - 3 * 3600_000,
      durationSeconds: 2400,
      hasAdjustment: true,
      adjustmentType: 'edited',
      justification: 'Ajuste de horário da saída',
      originalStartAt: nowMs - 3 * 3600_000,
      originalEndAt: nowMs - 3 * 3600_000 + 1800_000,
      adjustedAt: nowMs - 30 * 60_000,
      adjustedByEmail: PERSON1_EMAIL,
    });

    await seedAndLogin(page, {
      loginAs: 'person1',
      tasks: [taskNormal, taskLouca, taskCozinhar],
      entries: [normal1, forgottenOlder, normal2, editedNewer],
    });

    await page.getByTestId('nav-tab-adjustments').click();
    await page.getByTestId('adj-subtab-justifications').click();
    await page.getByTestId('justifications-filter-all').click();

    const list = page.getByTestId('adj-justifications-list');
    await expect(list).toBeVisible();
    await expect(list).not.toContainText('Tarefa Normal Sem Ajuste');

    const cards = list.getByTestId('justification-card');
    await expect(cards).toHaveCount(2);

    // Ordem: mais recente (edited) primeiro, mais antigo (manual_forgotten) depois
    await expect(cards.nth(0)).toHaveAttribute('data-adjustment-type', 'edited');
    await expect(cards.nth(0)).toContainText(PERSON1_NAME);
    await expect(cards.nth(0)).toContainText('Lavar louça');
    await expect(cards.nth(0)).toContainText('Ajuste de horário da saída');

    await expect(cards.nth(1)).toHaveAttribute(
      'data-adjustment-type',
      'manual_forgotten',
    );
    await expect(cards.nth(1)).toContainText(PERSON2_NAME);
    await expect(cards.nth(1)).toContainText('Cozinhar');
    await expect(cards.nth(1)).toContainText('Esqueci o celular no sofá');

    expect(pageErrors).toEqual([]);
  });

  test('CC-003 (complemento): nome alterado no Perfil reflete em Relatórios e Justificativas após reload', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const now = new Date();
    const nowMs = now.getTime();
    const taskLimpar = makeTask('task-limpar', 'Limpar sala', nowMs);
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      8,
      0,
      0,
      0,
    ).getTime();

    const adjustedPerson1Entry = makeClosedEntry({
      id: 'entry-person1-adjusted',
      userEmail: PERSON1_EMAIL,
      tasks: [{ id: taskLimpar.id, name: taskLimpar.name }],
      startAt: todayStart,
      durationSeconds: 1800,
      hasAdjustment: true,
      adjustmentType: 'edited',
      justification: 'Corrigi a hora de término',
      originalStartAt: todayStart,
      originalEndAt: todayStart + 1200_000,
      adjustedAt: nowMs - 10 * 60_000,
      adjustedByEmail: PERSON1_EMAIL,
    });

    await seedAndLogin(page, {
      loginAs: 'person1',
      tasks: [taskLimpar],
      entries: [adjustedPerson1Entry],
    });

    await page.getByTestId('nav-profile').click();
    await page.getByTestId('profile-name-input').fill(PERSON1_EDITED_NAME);
    await page.getByTestId('profile-save-name-btn').click();
    await expect(page.getByTestId('profile-name-success')).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('nav-profile')).toContainText(PERSON1_EDITED_NAME);

    // Confirma em Relatórios
    await page.getByTestId('nav-tab-reports').click();
    await page.getByTestId('report-mode-comparison').click();
    const person1Card = page.locator(
      `[data-testid="report-comparison-card"][data-user-email="${PERSON1_EMAIL}"]`,
    );
    await expect(person1Card.getByTestId('report-comparison-name')).toHaveText(
      PERSON1_EDITED_NAME,
    );

    // Confirma em Justificativas
    await page.getByTestId('nav-tab-adjustments').click();
    await page.getByTestId('adj-subtab-justifications').click();
    const card = page.getByTestId('justification-card').first();
    await expect(card).toBeVisible();
    await expect(card).toContainText(PERSON1_EDITED_NAME);
    expect(pageErrors).toEqual([]);
  });
});
