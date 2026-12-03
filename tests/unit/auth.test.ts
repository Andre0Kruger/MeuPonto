import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  expandUsersConfig,
  validateAndNormalizeUsersConfig,
} from '../../scripts/load-users-config.mjs';
import {
  ADMIN_EMAIL,
  ADMIN_EMAILS,
  AUTHORIZED_EMAILS,
  AUTHORIZED_USERS,
  MEMBER_EMAIL,
  getDefaultProfile,
  getEmailVariants,
  getRoleForEmail,
  isAuthorizedEmail,
  normalizeEmail,
  validateDisplayName,
  validatePassword,
} from '../../src/domain/auth';

const PERSON1_EMAIL = 'admin@example.com';
const PERSON1_ALIAS = 'admin.alias@example.com';
const PERSON2_EMAIL = 'membro@example.com';
const PERSON2_ALIAS = 'membro.alias@example.com';

describe('Domínio de Autenticação e Regras de Acesso (RF-001, RF-002)', () => {
  describe('Whitelist de emails autorizados (CC-001, CC-002)', () => {
    it('mantém exatamente os 2 usuários fictícios de .env.json.example na whitelist', () => {
      expect(AUTHORIZED_USERS).toHaveLength(2);
      expect(AUTHORIZED_EMAILS).toHaveLength(2);
      expect(AUTHORIZED_EMAILS).toContain(PERSON1_EMAIL);
      expect(AUTHORIZED_EMAILS).toContain(PERSON2_EMAIL);
      expect(ADMIN_EMAILS).toEqual([PERSON1_EMAIL]);
      expect(ADMIN_EMAIL).toBe(PERSON1_EMAIL);
      expect(MEMBER_EMAIL).toBe(PERSON2_EMAIL);
    });

    it('normaliza email removendo espaços e convertendo para minúsculas', () => {
      expect(normalizeEmail('  Admin@EXAMPLE.com  ')).toBe(PERSON1_EMAIL);
      expect(normalizeEmail(' MEMBRO@Example.Com ')).toBe(PERSON2_EMAIL);
    });

    it('normaliza aliases configurados para os 2 emails canônicos', () => {
      expect(normalizeEmail(PERSON1_ALIAS)).toBe(PERSON1_EMAIL);
      expect(normalizeEmail(PERSON1_EMAIL)).toBe(PERSON1_EMAIL);
      expect(normalizeEmail('  Admin.Alias@EXAMPLE.COM  ')).toBe(PERSON1_EMAIL);
      expect(normalizeEmail(PERSON2_ALIAS)).toBe(PERSON2_EMAIL);
      expect(normalizeEmail(PERSON2_EMAIL)).toBe(PERSON2_EMAIL);
      expect(normalizeEmail('  MEMBRO.ALIAS@Example.Com  ')).toBe(PERSON2_EMAIL);
      expect(normalizeEmail(PERSON1_ALIAS)).toBe(normalizeEmail(PERSON1_EMAIL));
      expect(normalizeEmail(PERSON2_ALIAS)).toBe(normalizeEmail(PERSON2_EMAIL));
    });

    it('retorna email canônico e aliases em getEmailVariants', () => {
      const adminVariants = getEmailVariants(PERSON1_ALIAS);
      expect(adminVariants).toContain(PERSON1_EMAIL);
      expect(adminVariants).toContain(PERSON1_ALIAS);

      const memberVariants = getEmailVariants(PERSON2_EMAIL);
      expect(memberVariants).toContain(PERSON2_EMAIL);
      expect(memberVariants).toContain(PERSON2_ALIAS);
    });

    it('aceita os 2 emails da whitelist mesmo com casing ou espaços extras', () => {
      expect(isAuthorizedEmail(PERSON1_EMAIL)).toBe(true);
      expect(isAuthorizedEmail(PERSON2_EMAIL)).toBe(true);
      expect(isAuthorizedEmail('  ADMIN@EXAMPLE.COM  ')).toBe(true);
      expect(isAuthorizedEmail(' Membro@example.com ')).toBe(true);
    });

    it('aceita aliases configurados em isAuthorizedEmail para ambos os usuários', () => {
      expect(isAuthorizedEmail(PERSON1_ALIAS)).toBe(true);
      expect(isAuthorizedEmail(PERSON1_EMAIL)).toBe(true);
      expect(isAuthorizedEmail('  ADMIN.ALIAS@EXAMPLE.COM  ')).toBe(true);
      expect(isAuthorizedEmail(PERSON2_ALIAS)).toBe(true);
      expect(isAuthorizedEmail(PERSON2_EMAIL)).toBe(true);
      expect(isAuthorizedEmail(' Membro.Alias@example.com ')).toBe(true);
    });

    it('bloqueia qualquer email de terceiro, vazio ou malformado (MUST NOT)', () => {
      expect(isAuthorizedEmail('terceiro@gmail.com')).toBe(false);
      expect(isAuthorizedEmail('terceiro@example.com')).toBe(false);
      expect(isAuthorizedEmail('admin@example.com.br')).toBe(false);
      expect(isAuthorizedEmail('fake.membro@example.com')).toBe(false);
      expect(isAuthorizedEmail('admin@outlook.com')).toBe(false);
      expect(isAuthorizedEmail('membro@hotmail.com')).toBe(false);
      expect(isAuthorizedEmail('admin1@example.com')).toBe(false);
      expect(isAuthorizedEmail('membro.outro@example.com')).toBe(false);
      expect(isAuthorizedEmail('')).toBe(false);
      expect(isAuthorizedEmail('   ')).toBe(false);
      expect(isAuthorizedEmail(null)).toBe(false);
      expect(isAuthorizedEmail(undefined)).toBe(false);
    });
  });

  describe('Papéis e perfil padrão (admin vs member)', () => {
    it('atribui admin para email e alias da Pessoa 1 e member para email e alias da Pessoa 2', () => {
      expect(getRoleForEmail(PERSON1_EMAIL)).toBe('admin');
      expect(getRoleForEmail(PERSON1_ALIAS)).toBe('admin');
      expect(getRoleForEmail('  ADMIN@EXAMPLE.COM ')).toBe('admin');
      expect(getRoleForEmail('  ADMIN.ALIAS@EXAMPLE.COM ')).toBe('admin');
      expect(getRoleForEmail(PERSON2_EMAIL)).toBe('member');
      expect(getRoleForEmail(PERSON2_ALIAS)).toBe('member');
      expect(getRoleForEmail('  Membro@example.com ')).toBe('member');
      expect(getRoleForEmail('  Membro.Alias@example.com ')).toBe('member');
    });

    it('gera perfil padrão coerente para cada usuário autorizado', () => {
      const person1 = getDefaultProfile('  Admin@EXAMPLE.com ', 'uid-1', 1700000000000);
      expect(person1).toEqual({
        email: PERSON1_EMAIL,
        uid: 'uid-1',
        displayName: 'Pessoa 1',
        role: 'admin',
        updatedAt: 1700000000000,
      });

      const person2 = getDefaultProfile(PERSON2_EMAIL, null, 1700000000500);
      expect(person2).toEqual({
        email: PERSON2_EMAIL,
        uid: null,
        displayName: 'Pessoa 2',
        role: 'member',
        updatedAt: 1700000000500,
      });
    });

    it('consolida aliases no mesmo email canônico ao gerar perfil padrão', () => {
      const person1AliasProfile = getDefaultProfile(
        PERSON1_ALIAS,
        'uid-2',
        1700000001000,
      );
      expect(person1AliasProfile).toEqual({
        email: PERSON1_EMAIL,
        uid: 'uid-2',
        displayName: 'Pessoa 1',
        role: 'admin',
        updatedAt: 1700000001000,
      });

      const person2AliasProfile = getDefaultProfile(
        PERSON2_ALIAS,
        'uid-3',
        1700000002000,
      );
      expect(person2AliasProfile).toEqual({
        email: PERSON2_EMAIL,
        uid: 'uid-3',
        displayName: 'Pessoa 2',
        role: 'member',
        updatedAt: 1700000002000,
      });
    });
  });

  describe('Validação de nome de exibição (CC-003, CC-004)', () => {
    it('aceita nomes entre 2 e 40 caracteres após trim', () => {
      expect(validateDisplayName('Pessoa 1 Editada').valid).toBe(true);
      expect(validateDisplayName('Jo').valid).toBe(true);
      expect(validateDisplayName('  Ana  ').valid).toBe(true);
      expect(validateDisplayName('A'.repeat(40)).valid).toBe(true);
    });

    it('rejeita nome vazio, só espaços, menor que 2 ou maior que 40 chars (MUST NOT)', () => {
      expect(validateDisplayName('').valid).toBe(false);
      expect(validateDisplayName('   ').valid).toBe(false);
      expect(validateDisplayName('A').valid).toBe(false);
      expect(validateDisplayName('  A  ').valid).toBe(false);
      expect(validateDisplayName('A'.repeat(41)).valid).toBe(false);
    });
  });

  describe('Validação de senha (RF-002)', () => {
    it('aceita senha com 6 ou mais caracteres', () => {
      expect(validatePassword('123456').valid).toBe(true);
      expect(validatePassword('segredoCasa2026').valid).toBe(true);
    });

    it('rejeita senha vazia, só espaços ou menor que 6 caracteres', () => {
      expect(validatePassword('').valid).toBe(false);
      expect(validatePassword('      ').valid).toBe(false);
      expect(validatePassword('12345').valid).toBe(false);
      expect(validatePassword('abc').valid).toBe(false);
    });
  });

  describe('Auditoria estática de firestore.rules.template (CC-002, Non-Scope)', () => {
    const templatePath = resolve(process.cwd(), 'firestore.rules.template');
    const templateContent = readFileSync(templatePath, 'utf-8');

    it('exige request.auth != null e usa {{AUTHORIZED_EMAILS_LIST}} em isAuthorized()', () => {
      const isAuthorizedBlock =
        templateContent.match(
          /function\s+isAuthorized\(\)\s*\{(?:\{\{[^}]+\}\}|[^{}])*\}/,
        )?.[0] ?? '';

      expect(isAuthorizedBlock).toContain('request.auth != null');
      expect(isAuthorizedBlock).toContain('request.auth.token.email in');
      expect(isAuthorizedBlock).toContain('{{AUTHORIZED_EMAILS_LIST}}');
      expect(isAuthorizedBlock).not.toMatch(/'[^']+@[^']+'/);
    });

    it('reserva privilégio admin via {{ADMIN_EMAILS_LIST}} sem emails hardcoded', () => {
      const isAdminBlock =
        templateContent.match(
          /function\s+isAdmin\(\)\s*\{(?:\{\{[^}]+\}\}|[^{}])*\}/,
        )?.[0] ?? '';

      expect(isAdminBlock).toContain('isAuthorized()');
      expect(isAdminBlock).toContain('request.auth.token.email in');
      expect(isAdminBlock).toContain('{{ADMIN_EMAILS_LIST}}');
      expect(isAdminBlock).not.toContain('{{AUTHORIZED_EMAILS_LIST}}');
      expect(isAdminBlock).not.toMatch(/'[^']+@[^']+'/);
    });

    it('proíbe exclusão física em timeEntries e nega tudo por padrão em /{document=**}', () => {
      expect(templateContent).toMatch(
        /match\s+\/profiles\/\{profileId\}[\s\S]*?allow\s+delete:\s*if\s+isAdmin\(\);/,
      );
      expect(templateContent).toMatch(
        /match\s+\/timeEntries\/\{entryId\}[\s\S]*?allow\s+delete:\s*if\s+false;/,
      );
      expect(templateContent).toMatch(
        /match\s+\/\{document=\*\*\}[\s\S]*?allow\s+read,\s*write:\s*if\s+false;/,
      );
    });
  });

  describe('Configuração dinâmica de usuários (.env.json / load-users-config)', () => {
    it('valida e expande 3 usuários com aliases e múltiplos admins sem perda nem duplicata', () => {
      const normalized = validateAndNormalizeUsersConfig(
        {
          users: [
            {
              email: '  Admin1@EXAMPLE.com  ',
              aliases: ['  Admin1.Alias@EXAMPLE.com  '],
              defaultName: '  Pessoa 1  ',
              role: 'admin',
            },
            {
              email: 'admin2@example.com',
              aliases: ['admin2.alias@example.com'],
              defaultName: 'Pessoa 2',
              role: 'admin',
            },
            {
              email: 'membro3@example.com',
              aliases: ['membro3.alias@example.com', 'membro3.extra@example.com'],
              defaultName: 'Pessoa 3',
              role: 'member',
            },
          ],
        },
        'test-3-users.json',
      );

      expect(normalized.users).toHaveLength(3);
      expect(normalized.users[0]).toEqual({
        email: 'admin1@example.com',
        aliases: ['admin1.alias@example.com'],
        defaultName: 'Pessoa 1',
        role: 'admin',
      });
      expect(normalized.users[1]?.role).toBe('admin');
      expect(normalized.users[2]?.role).toBe('member');

      const expanded = expandUsersConfig(normalized);

      expect(expanded.authorizedEmails).toHaveLength(7);
      expect(new Set(expanded.authorizedEmails).size).toBe(7);
      expect(expanded.authorizedEmails).toEqual(
        expect.arrayContaining([
          'admin1@example.com',
          'admin1.alias@example.com',
          'admin2@example.com',
          'admin2.alias@example.com',
          'membro3@example.com',
          'membro3.alias@example.com',
          'membro3.extra@example.com',
        ]),
      );

      expect(expanded.adminEmails).toHaveLength(4);
      expect(new Set(expanded.adminEmails).size).toBe(4);
      expect(expanded.adminEmails).toEqual(
        expect.arrayContaining([
          'admin1@example.com',
          'admin1.alias@example.com',
          'admin2@example.com',
          'admin2.alias@example.com',
        ]),
      );
      expect(expanded.adminEmails).not.toContain('membro3@example.com');
      expect(expanded.adminEmails).not.toContain('membro3.alias@example.com');
    });

    it('deduplica emails e aliases repetidos dentro do mesmo usuário ao expandir 3 usuários em expandUsersConfig', () => {
      const expanded = expandUsersConfig({
        users: [
          {
            email: 'admin1@example.com',
            aliases: [
              'admin1@example.com',
              'admin1.alias@example.com',
              '  ADMIN1.ALIAS@example.com  ',
            ],
            defaultName: 'Pessoa 1',
            role: 'admin',
          },
          {
            email: 'admin2@example.com',
            aliases: ['admin2.alias@example.com', 'ADMIN2.ALIAS@EXAMPLE.COM'],
            defaultName: 'Pessoa 2',
            role: 'admin',
          },
          {
            email: 'membro3@example.com',
            aliases: [
              'membro3@example.com',
              'membro3.alias@example.com',
              'membro3.alias@example.com',
            ],
            defaultName: 'Pessoa 3',
            role: 'member',
          },
        ],
      });

      expect(expanded.authorizedEmails).toHaveLength(6);
      expect(new Set(expanded.authorizedEmails).size).toBe(6);
      expect(expanded.authorizedEmails).toEqual(
        expect.arrayContaining([
          'admin1@example.com',
          'admin1.alias@example.com',
          'admin2@example.com',
          'admin2.alias@example.com',
          'membro3@example.com',
          'membro3.alias@example.com',
        ]),
      );
      expect(expanded.adminEmails).toHaveLength(4);
      expect(new Set(expanded.adminEmails).size).toBe(4);
      expect(expanded.adminEmails).toEqual(
        expect.arrayContaining([
          'admin1@example.com',
          'admin1.alias@example.com',
          'admin2@example.com',
          'admin2.alias@example.com',
        ]),
      );
      expect(expanded.adminEmails).not.toContain('membro3@example.com');
      expect(expanded.adminEmails).not.toContain('membro3.alias@example.com');
    });

    it('rejeita colisão de email ou alias entre 2 usuários diferentes com erro explícito (MUST NOT)', () => {
      expect(() =>
        validateAndNormalizeUsersConfig(
          {
            users: [
              {
                email: 'admin1@example.com',
                aliases: ['admin1.alias@example.com'],
                defaultName: 'Pessoa 1',
                role: 'admin',
              },
              {
                email: 'admin2@example.com',
                aliases: ['  ADMIN1.ALIAS@example.com  ', 'admin2.alias@example.com'],
                defaultName: 'Pessoa 2',
                role: 'admin',
              },
            ],
          },
          'alias-collision.json',
        ),
      ).toThrow(/colis|duplic|outro usu|já pertence|conflit/i);

      expect(() =>
        expandUsersConfig({
          users: [
            {
              email: 'admin1@example.com',
              aliases: ['admin1.alias@example.com'],
              defaultName: 'Pessoa 1',
              role: 'admin',
            },
            {
              email: 'membro2@example.com',
              aliases: ['admin1@example.com'],
              defaultName: 'Pessoa 2',
              role: 'member',
            },
          ],
        }),
      ).toThrow(/colis|duplic|outro usu|já pertence|conflit/i);

      expect(() =>
        validateAndNormalizeUsersConfig(
          {
            users: [
              {
                email: 'mesmo@example.com',
                defaultName: 'Pessoa 1',
                role: 'admin',
              },
              {
                email: '  MESMO@example.com  ',
                defaultName: 'Pessoa 2',
                role: 'member',
              },
            ],
          },
          'email-collision.json',
        ),
      ).toThrow(/colis|duplic|outro usu|já pertence|conflit/i);
    });

    it('rejeita configuração inválida, lista vazia, role desconhecido ou campos vazios', () => {
      expect(() => validateAndNormalizeUsersConfig(null, 'null.json')).toThrow();
      expect(() => validateAndNormalizeUsersConfig({ users: [] }, 'empty.json')).toThrow();
      expect(() =>
        validateAndNormalizeUsersConfig(
          {
            users: [
              {
                email: 'email-invalido',
                defaultName: 'Pessoa 1',
                role: 'admin',
              },
            ],
          },
          'bad-email.json',
        ),
      ).toThrow();
      expect(() =>
        validateAndNormalizeUsersConfig(
          {
            users: [
              {
                email: 'admin@example.com',
                defaultName: '   ',
                role: 'admin',
              },
            ],
          },
          'empty-name.json',
        ),
      ).toThrow();
      expect(() =>
        validateAndNormalizeUsersConfig(
          {
            users: [
              {
                email: 'admin@example.com',
                defaultName: 'Pessoa 1',
                role: 'owner',
              },
            ],
          },
          'bad-role.json',
        ),
      ).toThrow();
    });
  });
});
