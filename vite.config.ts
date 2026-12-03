import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { loadUsersConfig } from './scripts/load-users-config.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const useExampleOnly =
    process.env.VITE_USE_LOCAL_MOCK === 'true' ||
    env.VITE_USE_LOCAL_MOCK === 'true';
  const usersConfig = loadUsersConfig({ useExampleOnly });

  return {
    plugins: [react(), tailwindcss()],
    define: {
      __MEUPONTO_USERS_CONFIG__: JSON.stringify(usersConfig),
    },
  };
});
