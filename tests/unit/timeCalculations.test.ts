import { describe, expect, it } from 'vitest';
import {
  calculateReport,
  formatDuration,
  formatElapsedTimer,
  getPeriodRange,
  validateCustomDateRange,
} from '../../src/domain/timeCalculations';
import type { TaskItem, TimeEntry, UserProfile } from '../../src/domain/types';

const PERSON1_EMAIL = 'admin@example.com';
const PERSON2_EMAIL = 'membro@example.com';

const profiles: UserProfile[] = [
  {
    email: PERSON1_EMAIL,
    uid: 'uid-person1',
    displayName: 'Pessoa 1',
    role: 'admin',
    updatedAt: 1700000000000,
  },
  {
    email: PERSON2_EMAIL,
    uid: 'uid-person2',
    displayName: 'Pessoa 2',
    role: 'member',
    updatedAt: 1700000000000,
  },
];

const tasks: TaskItem[] = [
  {
    id: 'task-a',
    name: 'Lavar louça',
    nameNormalized: 'lavar louca',
    active: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    createdByEmail: PERSON1_EMAIL,
  },
  {
    id: 'task-b',
    name: 'Limpar fogão',
    nameNormalized: 'limpar fogao',
    active: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    createdByEmail: PERSON1_EMAIL,
  },
  {
    id: 'task-c',
    name: 'Varrer sala',
    nameNormalized: 'varrer sala',
    active: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    createdByEmail: PERSON2_EMAIL,
  },
];

function makeClosedEntry(params: {
  id: string;
  userEmail: string;
  taskIds: string[];
  startAt: number;
  durationSeconds: number;
  taskSnapshots?: { id: string; name: string }[];
}): TimeEntry {
  const endAt = params.startAt + params.durationSeconds * 1000;
  return {
    id: params.id,
    userId: params.userEmail,
    userEmail: params.userEmail,
    taskIds: params.taskIds,
    taskSnapshots:
      params.taskSnapshots ??
      params.taskIds.map((id) => ({
        id,
        name: tasks.find((t) => t.id === id)?.name ?? id,
      })),
    startAt: params.startAt,
    endAt,
    durationSeconds: params.durationSeconds,
    status: 'closed',
    hasAdjustment: false,
    adjustmentType: null,
    justification: null,
    originalStartAt: null,
    originalEndAt: null,
    adjustedAt: null,
    adjustedByEmail: null,
    createdAt: params.startAt,
    updatedAt: endAt,
  };
}

describe('Motor de Cálculo de Tempo e Relatórios (RF-006, RF-007, CC-014 a CC-016)', () => {
  describe('CC-014 — Divisão igualitária de tempo e comparativo entre pessoas', () => {
    it('divide 60m em 3 tarefas (20m cada) para Pessoa 1 e mantém 30m na tarefa única de Pessoa 2', () => {
      const dayRef = new Date(2026, 10, 10, 12, 0, 0, 0);
      const range = getPeriodRange('daily', dayRef);

      const entries: TimeEntry[] = [
        makeClosedEntry({
          id: 'e1',
          userEmail: PERSON1_EMAIL,
          taskIds: ['task-a', 'task-b', 'task-c'],
          startAt: new Date(2026, 10, 10, 9, 0, 0, 0).getTime(),
          durationSeconds: 3600,
        }),
        makeClosedEntry({
          id: 'e2',
          userEmail: PERSON2_EMAIL,
          taskIds: ['task-a'],
          startAt: new Date(2026, 10, 10, 10, 30, 0, 0).getTime(),
          durationSeconds: 1800,
        }),
      ];

      const report = calculateReport(entries, profiles, tasks, range);
      const person1 = report.users.find((u) => u.email === PERSON1_EMAIL)!;
      const person2 = report.users.find((u) => u.email === PERSON2_EMAIL)!;

      expect(report.openEntriesCount).toBe(0);
      expect(report.combinedSeconds).toBe(5400);
      expect(report.formattedCombined).toBe('1h 30m');

      expect(person1.totalSeconds).toBe(3600);
      expect(person1.formattedTotal).toBe('1h 00m');
      expect(person1.closedEntriesCount).toBe(1);
      expect(person1.tasks).toHaveLength(3);
      for (const taskSummary of person1.tasks) {
        expect(taskSummary.exactSeconds).toBe(1200);
        expect(taskSummary.formattedDuration).toBe('20m');
      }

      expect(person2.totalSeconds).toBe(1800);
      expect(person2.formattedTotal).toBe('30m');
      expect(person2.closedEntriesCount).toBe(1);
      expect(person2.tasks[0]?.taskName).toBe('Lavar louça');
      expect(person2.tasks[0]?.exactSeconds).toBe(1800);
      expect(person2.tasks[0]?.formattedDuration).toBe('30m');
    });
  });

  describe('CC-015 — Precisão sem truncamento (100s / 3), filtro de 3 meses e período vazio', () => {
    it('soma 100s / 3 sem truncamento intermediário e inclui registros entre 15/10/2026 e 20/12/2026', () => {
      const range = getPeriodRange('custom', new Date(2026, 11, 25), '2026-10-15', '2026-12-20');

      const entries: TimeEntry[] = [
        // Fora antes do intervalo
        makeClosedEntry({
          id: 'before',
          userEmail: PERSON1_EMAIL,
          taskIds: ['task-a'],
          startAt: new Date(2026, 9, 14, 23, 59, 59, 999).getTime(),
          durationSeconds: 600,
        }),
        // Dentro: outubro (100s / 3 tarefas)
        makeClosedEntry({
          id: 'oct',
          userEmail: PERSON1_EMAIL,
          taskIds: ['task-a', 'task-b', 'task-c'],
          startAt: new Date(2026, 9, 15, 0, 1, 0, 0).getTime(),
          durationSeconds: 100,
        }),
        // Dentro: novembro (100s / 3 tarefas)
        makeClosedEntry({
          id: 'nov',
          userEmail: PERSON1_EMAIL,
          taskIds: ['task-a', 'task-b', 'task-c'],
          startAt: new Date(2026, 10, 18, 14, 0, 0, 0).getTime(),
          durationSeconds: 100,
        }),
        // Dentro: dezembro até o último minuto (100s / 3 tarefas)
        makeClosedEntry({
          id: 'dec',
          userEmail: PERSON1_EMAIL,
          taskIds: ['task-a', 'task-b', 'task-c'],
          startAt: new Date(2026, 11, 20, 23, 55, 0, 0).getTime(),
          durationSeconds: 100,
        }),
        // Fora depois do intervalo
        makeClosedEntry({
          id: 'after',
          userEmail: PERSON1_EMAIL,
          taskIds: ['task-a'],
          startAt: new Date(2026, 11, 21, 0, 0, 0, 0).getTime(),
          durationSeconds: 600,
        }),
      ];

      const report = calculateReport(entries, profiles, tasks, range);
      const person1 = report.users.find((u) => u.email === PERSON1_EMAIL)!;

      // 3 x 100s = 300s = 5m exatos; sem truncamento, cada tarefa fecha 100s exatos
      expect(person1.closedEntriesCount).toBe(3);
      expect(person1.totalSeconds).toBe(300);
      expect(person1.formattedTotal).toBe('5m');

      const sumTasksSeconds = person1.tasks.reduce((acc, t) => acc + t.exactSeconds, 0);
      expect(sumTasksSeconds).toBeCloseTo(300, 9);
      for (const taskSummary of person1.tasks) {
        expect(taskSummary.exactSeconds).toBeCloseTo(100, 9);
      }

      // Mesmo com 1 único ponto de 100s dividido em 3, soma das tarefas fecha exatamente 100s
      const singleReport = calculateReport([entries[1]!], profiles, tasks, range);
      const singlePerson1 = singleReport.users.find((u) => u.email === PERSON1_EMAIL)!;
      const singleTaskSum = singlePerson1.tasks.reduce((acc, t) => acc + t.exactSeconds, 0);
      expect(singleTaskSum).toBeCloseTo(100, 9);
      expect(singlePerson1.totalSeconds).toBe(100);
    });

    it('retorna zeros limpos sem NaN quando o período não tem nenhum ponto', () => {
      const range = getPeriodRange('daily', new Date(2026, 5, 1, 10, 0, 0, 0));
      const report = calculateReport([], profiles, tasks, range);

      expect(report.combinedSeconds).toBe(0);
      expect(report.formattedCombined).toBe('0m');
      expect(report.formattedCombined).not.toContain('NaN');
      expect(report.openEntriesCount).toBe(0);

      for (const user of report.users) {
        expect(user.totalSeconds).toBe(0);
        expect(user.formattedTotal).toBe('0m');
        expect(user.formattedTotal).not.toContain('NaN');
        expect(user.closedEntriesCount).toBe(0);
        expect(user.tasks).toEqual([]);
      }
    });
  });

  describe('CC-016 — Pontos abertos (status === "open") nunca entram nos totais', () => {
    it('ignora ponto open sem erro de endAt nulo e contabiliza em openEntriesCount', () => {
      const dayRef = new Date(2026, 10, 10, 15, 0, 0, 0);
      const range = getPeriodRange('daily', dayRef);
      const openStart = new Date(2026, 10, 10, 14, 35, 0, 0).getTime();

      const openEntry: TimeEntry = {
        id: 'open-1',
        userId: PERSON1_EMAIL,
        userEmail: PERSON1_EMAIL,
        taskIds: ['task-a'],
        taskSnapshots: [{ id: 'task-a', name: 'Lavar louça' }],
        startAt: openStart,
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
        createdAt: openStart,
        updatedAt: openStart,
      };

      const report = calculateReport([openEntry], profiles, tasks, range);
      const person1 = report.users.find((u) => u.email === PERSON1_EMAIL)!;

      expect(report.openEntriesCount).toBe(1);
      expect(report.combinedSeconds).toBe(0);
      expect(report.formattedCombined).toBe('0m');
      expect(person1.totalSeconds).toBe(0);
      expect(person1.formattedTotal).toBe('0m');
      expect(person1.closedEntriesCount).toBe(0);
      expect(person1.tasks).toEqual([]);
    });
  });

  describe('Cruzamento de meia-noite e ordenação/fallback de tarefas', () => {
    it('atribui ponto que cruza meia-noite integralmente ao dia de startAt', () => {
      const crossMidnight = makeClosedEntry({
        id: 'midnight-1',
        userEmail: PERSON1_EMAIL,
        taskIds: ['task-a'],
        startAt: new Date(2026, 9, 10, 23, 30, 0, 0).getTime(),
        durationSeconds: 4500, // 1h 15m (termina 00:45 do dia 11)
      });

      const day10 = getPeriodRange('daily', new Date(2026, 9, 10, 12, 0, 0, 0));
      const day11 = getPeriodRange('daily', new Date(2026, 9, 11, 12, 0, 0, 0));

      const reportDay10 = calculateReport([crossMidnight], profiles, tasks, day10);
      const reportDay11 = calculateReport([crossMidnight], profiles, tasks, day11);

      expect(reportDay10.combinedSeconds).toBe(4500);
      expect(reportDay10.formattedCombined).toBe('1h 15m');
      expect(reportDay11.combinedSeconds).toBe(0);
      expect(reportDay11.formattedCombined).toBe('0m');
    });

    it('ordena tarefas do maior tempo para o menor e usa taskSnapshots se tarefa não estiver no catálogo', () => {
      const range = getPeriodRange('daily', new Date(2026, 10, 10));
      const entries: TimeEntry[] = [
        makeClosedEntry({
          id: 'e-short',
          userEmail: PERSON1_EMAIL,
          taskIds: ['task-deleted'],
          taskSnapshots: [{ id: 'task-deleted', name: 'Tarefa Antiga' }],
          startAt: new Date(2026, 10, 10, 8, 0, 0, 0).getTime(),
          durationSeconds: 600,
        }),
        makeClosedEntry({
          id: 'e-long',
          userEmail: PERSON1_EMAIL,
          taskIds: ['task-b'],
          startAt: new Date(2026, 10, 10, 10, 0, 0, 0).getTime(),
          durationSeconds: 2400,
        }),
      ];

      const report = calculateReport(entries, profiles, tasks, range);
      const person1 = report.users.find((u) => u.email === PERSON1_EMAIL)!;
      expect(person1.tasks.map((t) => t.taskName)).toEqual([
        'Limpar fogão',
        'Tarefa Antiga',
      ]);
    });
  });

  describe('getPeriodRange e validação de período personalizado', () => {
    it('calcula semana de segunda a domingo mesmo quando referência é domingo', () => {
      // 2026-10-18 é domingo; semana deve começar na segunda 2026-10-12 e fechar domingo 2026-10-18
      const sunday = new Date(2026, 9, 18, 16, 0, 0, 0);
      const weekly = getPeriodRange('weekly', sunday);

      expect(weekly.startMs).toBe(new Date(2026, 9, 12, 0, 0, 0, 0).getTime());
      expect(weekly.endMs).toBe(new Date(2026, 9, 18, 23, 59, 59, 999).getTime());
    });

    it('calcula intervalo mensal do dia 1 ao último dia do mês local', () => {
      const ref = new Date(2026, 1, 15, 10, 0, 0, 0); // Fevereiro 2026 (28 dias)
      const monthly = getPeriodRange('monthly', ref);

      expect(monthly.startMs).toBe(new Date(2026, 1, 1, 0, 0, 0, 0).getTime());
      expect(monthly.endMs).toBe(new Date(2026, 1, 28, 23, 59, 59, 999).getTime());
    });

    it('rejeita customEnd anterior a customStart em validateCustomDateRange e getPeriodRange', () => {
      const validation = validateCustomDateRange('2026-12-20', '2026-10-15');
      expect(validation.valid).toBe(false);

      expect(() =>
        getPeriodRange('custom', new Date(2026, 11, 25), '2026-12-20', '2026-10-15'),
      ).toThrow();
    });
  });

  describe('formatDuration e formatElapsedTimer', () => {
    it('formata durações em 0m, < 1m, Xm e Xh YYm sem nunca gerar NaN', () => {
      expect(formatDuration(0)).toBe('0m');
      expect(formatDuration(-10)).toBe('0m');
      expect(formatDuration(Number.NaN)).toBe('0m');
      expect(formatDuration(30)).toBe('< 1m');
      expect(formatDuration(59)).toBe('< 1m');
      expect(formatDuration(60)).toBe('1m');
      expect(formatDuration(2700)).toBe('45m');
      expect(formatDuration(3600)).toBe('1h 00m');
      expect(formatDuration(8100)).toBe('2h 15m');
    });

    it('formata cronômetro ativo em HH:MM:SS sem valores negativos', () => {
      expect(formatElapsedTimer(1000, 1000)).toBe('00:00:00');
      expect(formatElapsedTimer(5000, 1000)).toBe('00:00:00');
      expect(formatElapsedTimer(0, 125_000)).toBe('00:02:05');
      expect(formatElapsedTimer(0, 3_661_000)).toBe('01:01:01');
    });
  });
});
