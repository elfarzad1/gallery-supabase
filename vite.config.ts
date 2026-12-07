import 'dotenv/config';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

function devWsSuppressorPlugin(): Plugin {
  return {
    name: 'dev-ws-error-suppressor',
    apply: 'serve',
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          injectTo: 'head-prepend',
          children: `(function(){var isWsError=function(err){if(!err)return false;var msg=(err.message||err.reason||err||'').toString();return msg.indexOf('WebSocket')!==-1||msg.indexOf('vite:ws')!==-1||msg.indexOf('ws://')!==-1||msg.indexOf('wss://')!==-1;};window.addEventListener('unhandledrejection',function(e){if(isWsError(e.reason)){e.preventDefault();e.stopImmediatePropagation();}},true);window.addEventListener('error',function(e){if(isWsError(e.error)||isWsError(e.message)||(e.filename&&e.filename.indexOf('@vite/client')!==-1)){e.preventDefault();e.stopImmediatePropagation();}},true);})();`,
        },
      ];
    },
  };
}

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
    plugins: [react(), tailwindcss(), devWsSuppressorPlugin()],
    define: {
      'import.meta.env.VITE_LOCAL_AUTH': JSON.stringify(resolvedViteLocalAuth),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('/node_modules/@google/model-viewer/')) return 'vendor-model-viewer';
            if (id.includes('/node_modules/three/')) return 'vendor-three';
            if (id.includes('/node_modules/leaflet/')) return 'vendor-leaflet';
            if (id.includes('/node_modules/motion/')) return 'vendor-motion';
            if (id.includes('/node_modules/@supabase/')) return 'vendor-supabase';
            if (id.includes('/node_modules/lucide-react/')) return 'vendor-icons';
            if (
              id.includes('/node_modules/i18next/') ||
              id.includes('/node_modules/react-i18next/')
            ) {
              return 'vendor-i18n';
            }
            if (id.includes('/node_modules/qrcode.react/')) return 'vendor-qr';
            if (
              id.includes('/node_modules/react/') ||
              id.includes('/node_modules/react-dom/') ||
              id.includes('/node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify — file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
