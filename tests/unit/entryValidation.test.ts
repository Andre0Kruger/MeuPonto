import { describe, expect, it } from 'vitest';
import {
  hasTimeOverlap,
  validateAdjustmentInput,
} from '../../src/domain/entryValidation';
import type { TimeEntry } from '../../src/domain/types';

const PERSON1_EMAIL = 'admin@example.com';
const PERSON2_EMAIL = 'membro@example.com';

function hourMs(hour: number, minute = 0): number {
  return new Date(2026, 10, 10, hour, minute, 0, 0).getTime();
}

function makeEntry(params: {
  id: string;
  userEmail: string;
  startAt: number;
  endAt: number | null;
  status?: 'open' | 'closed';
}): TimeEntry {
  const status = params.status ?? (params.endAt === null ? 'open' : 'closed');
  return {
    id: params.id,
    userId: params.userEmail,
    userEmail: params.userEmail,
    taskIds: ['task-a'],
    taskSnapshots: [{ id: 'task-a', name: 'Cozinhar' }],
    startAt: params.startAt,
    endAt: params.endAt,
    durationSeconds:
      params.endAt !== null ? Math.round((params.endAt - params.startAt) / 1000) : null,
    status,
    hasAdjustment: false,
    adjustmentType: null,
    justification: null,
    originalStartAt: null,
    originalEndAt: null,
    adjustedAt: null,
    adjustedByEmail: null,
    createdAt: params.startAt,
    updatedAt: params.endAt ?? params.startAt,
  };
}

describe('Validação de Ajustes, Ponto Esquecido e Sobreposição (RF-008, CC-019)', () => {
  const existingEntries: TimeEntry[] = [
    makeEntry({
      id: 'person1-18-19',
      userEmail: PERSON1_EMAIL,
      startAt: hourMs(18, 0),
      endAt: hourMs(19, 0),
      status: 'closed',
    }),
    makeEntry({
      id: 'person2-18-19',
      userEmail: PERSON2_EMAIL,
      startAt: hourMs(18, 0),
      endAt: hourMs(19, 0),
      status: 'closed',
    }),
    makeEntry({
      id: 'person1-open',
      userEmail: PERSON1_EMAIL,
      startAt: hourMs(21, 0),
      endAt: null,
      status: 'open',
    }),
  ];

  describe('Campos obrigatórios (CC-019)', () => {
    it('bloqueia justificativa vazia, só com espaços ou com menos de 3 caracteres após trim', () => {
      for (const badJustification of ['', '   ', 'ab', '  oi  ']) {
        const res = validateAdjustmentInput({
          startAt: hourMs(19, 0),
          endAt: hourMs(20, 0),
          taskIds: ['task-a'],
          justification: badJustification,
          userEmail: PERSON1_EMAIL,
          existingEntries,
        });
        expect(res.valid).toBe(false);
      }

      const okRes = validateAdjustmentInput({
        startAt: hourMs(19, 0),
        endAt: hourMs(20, 0),
        taskIds: ['task-a'],
        justification: 'Ok!',
        userEmail: PERSON1_EMAIL,
        existingEntries,
      });
      expect(okRes.valid).toBe(true);
    });

    it('bloqueia endAt menor ou igual a startAt (MUST NOT)', () => {
      const equalTimes = validateAdjustmentInput({
        startAt: hourMs(19, 0),
        endAt: hourMs(19, 0),
        taskIds: ['task-a'],
        justification: 'Esqueci de bater o ponto',
        userEmail: PERSON1_EMAIL,
        existingEntries,
      });
      expect(equalTimes.valid).toBe(false);

      const invertedTimes = validateAdjustmentInput({
        startAt: hourMs(20, 0),
        endAt: hourMs(19, 0),
        taskIds: ['task-a'],
        justification: 'Esqueci de bater o ponto',
        userEmail: PERSON1_EMAIL,
        existingEntries,
      });
      expect(invertedTimes.valid).toBe(false);
    });

    it('bloqueia quando taskIds está vazio', () => {
      const res = validateAdjustmentInput({
        startAt: hourMs(19, 0),
        endAt: hourMs(20, 0),
        taskIds: [],
        justification: 'Esqueci de bater o ponto',
        userEmail: PERSON1_EMAIL,
        existingEntries,
      });
      expect(res.valid).toBe(false);
    });
  });

  describe('Sobreposição de horários (Decisão Técnica [DEFERRED])', () => {
    it('bloqueia sobreposição estrita com outro ponto fechado do mesmo usuário', () => {
      const overlappingCases = [
        [hourMs(18, 30), hourMs(19, 30)],
        [hourMs(17, 30), hourMs(18, 30)],
        [hourMs(18, 10), hourMs(18, 50)],
        [hourMs(17, 0), hourMs(20, 0)],
        [hourMs(18, 0), hourMs(19, 0)],
      ] as const;

      for (const [startAt, endAt] of overlappingCases) {
        expect(
          hasTimeOverlap({
            userEmail: PERSON1_EMAIL,
            startAt,
            endAt,
            existingEntries,
          }),
        ).toBe(true);

        const res = validateAdjustmentInput({
          startAt,
          endAt,
          taskIds: ['task-a'],
          justification: 'Tentativa sobreposta',
          userEmail: PERSON1_EMAIL,
          existingEntries,
        });
        expect(res.valid).toBe(false);
      }
    });

    it('permite intervalos que apenas encostam na borda (17:00–18:00 e 19:00–20:00)', () => {
      expect(
        hasTimeOverlap({
          userEmail: PERSON1_EMAIL,
          startAt: hourMs(17, 0),
          endAt: hourMs(18, 0),
          existingEntries,
        }),
      ).toBe(false);

      const adjacentAfter = validateAdjustmentInput({
        startAt: hourMs(19, 0),
        endAt: hourMs(20, 0),
        taskIds: ['task-a'],
        justification: 'Limpeza logo após o jantar',
        userEmail: PERSON1_EMAIL,
        existingEntries,
      });
      expect(adjacentAfter.valid).toBe(true);
    });

    it('ignora o próprio entryId quando está editando o registro existente', () => {
      const res = validateAdjustmentInput({
        startAt: hourMs(18, 15),
        endAt: hourMs(19, 15),
        taskIds: ['task-a'],
        justification: 'Corrigindo horário real',
        userEmail: PERSON1_EMAIL,
        existingEntries,
        editingEntryId: 'person1-18-19',
      });
      expect(res.valid).toBe(true);
    });

    it('pontos do outro usuário nunca bloqueiam entre si', () => {
      const person1InSlot = validateAdjustmentInput({
        startAt: hourMs(15, 0),
        endAt: hourMs(16, 0),
        taskIds: ['task-a'],
        justification: 'Esqueci de iniciar',
        userEmail: PERSON1_EMAIL,
        existingEntries: [
          makeEntry({
            id: 'person2-15-16',
            userEmail: PERSON2_EMAIL,
            startAt: hourMs(15, 0),
            endAt: hourMs(16, 0),
          }),
        ],
      });
      expect(person1InSlot.valid).toBe(true);
    });

    it('ignora ponto aberto (endAt null) na checagem de sobreposição', () => {
      const res = validateAdjustmentInput({
        startAt: hourMs(21, 0),
        endAt: hourMs(21, 45),
        taskIds: ['task-a'],
        justification: 'Fechando ponto esquecido aberto',
        userEmail: PERSON1_EMAIL,
        existingEntries,
        editingEntryId: 'person1-open',
      });
      expect(res.valid).toBe(true);
    });
  });
});
