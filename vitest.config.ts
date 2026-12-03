import { defineConfig } from 'vitest/config';
import { loadUsersConfig } from './scripts/load-users-config.mjs';

const usersConfig = loadUsersConfig({ useExampleOnly: true });

export default defineConfig({
  define: {
    __MEUPONTO_USERS_CONFIG__: JSON.stringify(usersConfig),
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
  },
});
