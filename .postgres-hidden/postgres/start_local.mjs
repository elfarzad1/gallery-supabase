import { config } from 'dotenv';
import { spawn } from 'node:child_process';

config({ path: '.env.postgres', quiet: true });
if (!process.env.KAFPOOSH_DB_PASSWORD) {
  console.error('Missing .env.postgres configuration. See postgres/README.md.');
  process.exit(1);
}
const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  stdio: 'inherit',
  env: { ...process.env, LOCAL_AUTH_MODE: 'true', VITE_LOCAL_AUTH: 'true', VITE_STRICT_ENV: 'true' },
});
child.on('error', () => { console.error('Failed to start the local server.'); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
