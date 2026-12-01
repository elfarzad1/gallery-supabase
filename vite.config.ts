import 'dotenv/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const explicitViteLocalAuth = (process.env.VITE_LOCAL_AUTH || '').trim().toLowerCase();
  const hasDatabaseEnv = Boolean(
    (process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || '').trim()
  );
  const resolvedViteLocalAuth =
    explicitViteLocalAuth === 'false'
      ? 'false'
      : explicitViteLocalAuth === 'true' ||
          process.env.VERCEL === '1' ||
          process.env.LOCAL_AUTH_MODE === 'true' ||
          hasDatabaseEnv
        ? 'true'
        : 'false';

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_LOCAL_AUTH': JSON.stringify(resolvedViteLocalAuth),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
