import { expect, test, type Page } from '@playwright/test';
import type { TaskItem, TimeEntry, UserProfile } from '../../src/domain/types';

const PERSON1_EMAIL = 'admin@example.com';
const PERSON1_NAME = 'Pessoa 1';
const PERSON2_EMAIL = 'membro@example.com';
const PERSON2_NAME = 'Pessoa 2';

const STORAGE_KEYS = {
  profiles: 'meuponto:v1:profiles',
  tasks: 'meuponto:v1:tasks',
  entries: 'meuponto:v1:entries',
} as const;

function normalizeName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function makeTask(
  id: string,
  name: string,
  nowMs: number,
  active = true,
): TaskItem {
  return {
    id,
    name,
    nameNormalized: normalizeName(name),
    active,
    createdAt: nowMs,
    updatedAt: nowMs,
    createdByEmail: PERSON1_EMAIL,
  };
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

async function seedStorage(
  page: Page,
  data: {
    profiles: UserProfile[];
    tasks: TaskItem[];
    entries: TimeEntry[];
  },
): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    ({ keys, payload }) => {
      localStorage.clear();
      localStorage.setItem(keys.profiles, JSON.stringify(payload.profiles));
      localStorage.setItem(keys.tasks, JSON.stringify(payload.tasks));
      localStorage.setItem(keys.entries, JSON.stringify(payload.entries));
    },
    { keys: STORAGE_KEYS, payload: data },
  );
  await page.reload();
}

async function assertNoHorizontalOverflow(
  page: Page,
  screenName: string,
): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Overflow horizontal em "${screenName}": scrollWidth=${metrics.scrollWidth} > clientWidth=${metrics.clientWidth}`,
  ).toBeLessThanOrEqual(metrics.clientWidth);
}

async function assertBottomNavFitAndTouchTargets(page: Page): Promise<void> {
  const tabIds = [
    'nav-tab-punch',
    'nav-tab-tasks',
    'nav-tab-reports',
    'nav-tab-adjustments',
  ] as const;

  const boxes: Array<{ id: string; x: number; width: number; height: number }> = [];
  for (const tabId of tabIds) {
    const locator = page.getByTestId(tabId);
    await expect(locator).toBeVisible();
    const box = await locator.boundingBox();
    expect(box, `BoundingBox ausente para ${tabId}`).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    boxes.push({ id: tabId, x: box!.x, width: box!.width, height: box!.height });
  }

  // Garante que nenhuma aba da barra inferior sobrepõe a vizinha
  const sorted = [...boxes].sort((a, b) => a.x - b.x);
  for (let i = 0; i < sorted.length - 1; i++) {
    expect(
      sorted[i].x + sorted[i].width,
      `Sobreposição entre ${sorted[i].id} e ${sorted[i + 1].id}`,
    ).toBeLessThanOrEqual(sorted[i + 1].x + 1);
  }
}

test.describe('PWA, Modo Offline e Layout Mobile 360x780 (CC-021 e CC-022)', () => {
  test('CC-021: inicia e encerra ponto em modo offline com banner visível e sem travar', async ({
    page,
    context,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    const nowMs = Date.now();
    const taskLouca = makeTask('task-louca', 'Lavar louça', nowMs);

    await seedStorage(page, {
      profiles: buildDefaultProfiles(nowMs),
      tasks: [taskLouca],
      entries: [],
    });

    await page.getByTestId('login-google-btn').click();
    await expect(page.getByTestId('login-mock-google-picker')).toBeVisible();
    await page
      .locator(
        `[data-testid="login-mock-google-user"][data-user-email="${PERSON1_EMAIL}"]`,
      )
      .click();

    await expect(page.getByTestId('task-picker-input')).toBeVisible();
    await expect(page.getByTestId('start-punch-btn')).toBeVisible();
    await expect(page.getByTestId('offline-banner')).not.toBeVisible();

    try {
      await context.setOffline(true);

      // Em alguns ambientes headless Chromium, context.setOffline(true) não dispara o evento 'offline' automaticamente
      const isStillOnline = await page.evaluate(() => navigator.onLine);
      if (isStillOnline) {
        await page.evaluate(() => window.dispatchEvent(new Event('offline')));
      }

      await expect(page.getByTestId('offline-banner')).toBeVisible();

      await page.getByTestId('task-picker-input').fill('Lavar');
      await page
        .locator('[data-testid="task-picker-option"][data-task-name="Lavar louça"]')
        .click();
      await expect(
        page.locator('[data-testid="task-picker-chip"][data-task-name="Lavar louça"]'),
      ).toBeVisible();

      await page.getByTestId('start-punch-btn').click();

      await expect(page.getByTestId('active-punch-card')).toBeVisible();
      await expect(page.getByTestId('active-timer')).toBeVisible();
      await expect(page.getByTestId('active-timer')).toHaveText(/^\d{2}:\d{2}:\d{2}$/);

      // Aguarda um ciclo do relógio para garantir que a UI não travou offline
      await page.waitForTimeout(1100);
      await expect(page.getByTestId('stop-punch-btn')).toBeVisible();
      await page.getByTestId('stop-punch-btn').click();

      await expect(page.getByTestId('active-punch-card')).toHaveCount(0);
      await expect(page.getByTestId('task-picker-input')).toBeVisible();
      await expect(page.getByTestId('start-punch-btn')).toBeVisible();

      const entriesRaw = await page.evaluate(() =>
        localStorage.getItem('meuponto:v1:entries'),
      );
      expect(entriesRaw).not.toBeNull();
      const entries = JSON.parse(entriesRaw!) as TimeEntry[];
      expect(entries).toHaveLength(1);
      expect(entries[0].status).toBe('closed');
      expect(entries[0].durationSeconds).toBeGreaterThanOrEqual(1);
    } finally {
      await context.setOffline(false);
    }

    expect(pageErrors).toEqual([]);
  });

  test('CC-022: valida layout sem overflow horizontal em 360x780 em todas as telas e recursos PWA (manifest + sw.js)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });

    const pageErrors: Error[] = [];
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    const now = new Date();
    const nowMs = now.getTime();
    const task1 = makeTask('task-1', 'Lavar louça e secar talheres', nowMs, true);
    const task2 = makeTask('task-2', 'Organizar armário da cozinha', nowMs, true);
    const task3 = makeTask('task-3', 'Passar pano na sala', nowMs, false);

    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      9,
      0,
      0,
      0,
    ).getTime();

    const sampleEntries: TimeEntry[] = [
      {
        id: 'entry-closed-normal',
        userId: `local:${PERSON1_EMAIL}`,
        userEmail: PERSON1_EMAIL,
        taskIds: [task1.id, task2.id],
        taskSnapshots: [
          { id: task1.id, name: task1.name },
          { id: task2.id, name: task2.name },
        ],
        startAt: todayStart,
        endAt: todayStart + 3600_000,
        durationSeconds: 3600,
        status: 'closed',
        hasAdjustment: false,
        adjustmentType: null,
        justification: null,
        originalStartAt: null,
        originalEndAt: null,
        adjustedAt: null,
        adjustedByEmail: null,
        createdAt: todayStart,
        updatedAt: todayStart + 3600_000,
      },
      {
        id: 'entry-closed-adjusted',
        userId: `local:${PERSON2_EMAIL}`,
        userEmail: PERSON2_EMAIL,
        taskIds: [task2.id],
        taskSnapshots: [{ id: task2.id, name: task2.name }],
        startAt: todayStart + 7200_000,
        endAt: todayStart + 9000_000,
        durationSeconds: 1800,
        status: 'closed',
        hasAdjustment: true,
        adjustmentType: 'edited',
        justification: 'Ajuste de horário para conferir layout mobile sem quebra',
        originalStartAt: todayStart + 7200_000,
        originalEndAt: todayStart + 8400_000,
        adjustedAt: nowMs - 60_000,
        adjustedByEmail: PERSON2_EMAIL,
        createdAt: todayStart + 7200_000,
        updatedAt: nowMs - 60_000,
      },
    ];

    await seedStorage(page, {
      profiles: buildDefaultProfiles(nowMs),
      tasks: [task1, task2, task3],
      entries: sampleEntries,
    });

    // 1. LoginPage
    await expect(page.getByTestId('login-google-btn')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'LoginPage');
    await page.getByTestId('login-google-btn').click();
    await expect(page.getByTestId('login-mock-google-picker')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'LoginPage (seletor Google mock)');

    await page
      .locator(
        `[data-testid="login-mock-google-user"][data-user-email="${PERSON1_EMAIL}"]`,
      )
      .click();

    // 2. Tela 1 — Bater Ponto (nav-tab-punch)
    await expect(page.getByTestId('task-picker-input')).toBeVisible();
    await expect(page.getByTestId('start-punch-btn')).toBeVisible();
    await assertBottomNavFitAndTouchTargets(page);
    await assertNoHorizontalOverflow(page, 'PunchPage (nav-tab-punch)');

    // 3. Tela 2 — Tarefas (nav-tab-tasks)
    await page.getByTestId('nav-tab-tasks').click();
    await expect(page.getByTestId('tasks-filter-all')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'TasksPage (nav-tab-tasks)');

    // 4. Tela 3 — Relatórios (nav-tab-reports)
    await page.getByTestId('nav-tab-reports').click();
    await expect(page.getByTestId('report-period-daily')).toBeVisible();
    await page.getByTestId('report-mode-comparison').click();
    await assertNoHorizontalOverflow(page, 'ReportsPage (Comparativo)');

    await page.getByTestId('report-mode-by-task').click();
    await assertNoHorizontalOverflow(page, 'ReportsPage (Por Tarefa)');

    await page.getByTestId('report-period-custom').click();
    await expect(page.getByTestId('report-custom-start')).toBeVisible();
    await expect(page.getByTestId('report-custom-end')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'ReportsPage (Personalizado)');

    // 5. Tela 4 — Ajustes e suas 3 sub-abas (nav-tab-adjustments)
    await page.getByTestId('nav-tab-adjustments').click();

    // Sub-aba Ajustar Ponto (com lista e com formulário aberto)
    await page.getByTestId('adj-subtab-edit').click();
    await expect(page.getByTestId('adj-entry-row').first()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'AdjustmentsPage (adj-subtab-edit)');
    await page
      .getByTestId('adj-entry-row')
      .first()
      .getByTestId('adj-entry-edit-btn')
      .click();
    await expect(page.getByTestId('adj-edit-submit-btn')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'AdjustmentsPage (formulário de edição)');

    // Sub-aba Ponto Esquecido
    await page.getByTestId('adj-subtab-forgot').click();
    await expect(page.getByTestId('adj-forgot-submit-btn')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'AdjustmentsPage (adj-subtab-forgot)');

    // Sub-aba Justificativas
    await page.getByTestId('adj-subtab-justifications').click();
    await expect(page.getByTestId('adj-justifications-list')).toBeVisible();
    await assertNoHorizontalOverflow(
      page,
      'AdjustmentsPage (adj-subtab-justifications)',
    );

    // 6. Perfil (nav-profile)
    await page.getByTestId('nav-profile').click();
    await expect(page.getByTestId('profile-name-input')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'ProfilePage (nav-profile)');

    // 7. Validação dos recursos PWA (manifest.webmanifest, ícones 192/512 e sw.js)
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      display?: string;
      icons?: Array<{ src: string; sizes?: string; type?: string }>;
    };
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBe(true);

    const icon192 = manifest.icons?.find((icon) => icon.sizes?.includes('192x192'));
    const icon512 = manifest.icons?.find((icon) => icon.sizes?.includes('512x512'));
    expect(icon192, 'Ícone 192x192 ausente no manifest.webmanifest').toBeDefined();
    expect(icon512, 'Ícone 512x512 ausente no manifest.webmanifest').toBeDefined();

    for (const icon of [icon192!, icon512!]) {
      const iconPath = icon.src.startsWith('/') ? icon.src : `/${icon.src}`;
      const iconRes = await page.request.get(iconPath);
      expect(iconRes.status(), `Falha ao carregar ícone ${iconPath}`).toBe(200);
      expect(iconRes.headers()['content-type'] ?? '').toContain('image/');
    }

    const swRes = await page.request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    const swText = await swRes.text();
    expect(swText.trim().length).toBeGreaterThan(0);
    expect(swText.trim().toLowerCase()).not.toMatch(/^<!doctype|^<html/);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
