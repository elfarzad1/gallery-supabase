import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { config } from 'dotenv';
import pg from 'pg';

config({ path: '.env.postgres', quiet: true });
const base = process.env.KAFPOOSH_TEST_URL || 'http://127.0.0.1:33001';
const email = `persistence-${randomUUID()}@example.test`;
const db = new pg.Client({ host: process.env.KAFPOOSH_DB_HOST || '127.0.0.1', port: Number(process.env.KAFPOOSH_DB_PORT || 55432), database: process.env.KAFPOOSH_DB_NAME, user: process.env.KAFPOOSH_DB_USER, password: process.env.KAFPOOSH_DB_PASSWORD });
const imageBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZQmcAAAAASUVORK5CYII=', 'base64');
let cookie = '';
let imageUrl = '';
try {
  await db.connect();
  const registered = await fetch(`${base}/api/local-auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'persistence-test-password-2026', displayName: 'Persistence test', role: 'seller' }) });
  if (registered.status !== 201) throw new Error(`Registration failed: ${registered.status}`);
  cookie = registered.headers.get('set-cookie') || '';
  const form = new FormData();
  form.append('file', new Blob([imageBytes], { type: 'image/png' }), 'test.png');
  const uploaded = await fetch(`${base}/api/local-storage`, { method: 'POST', headers: { Cookie: cookie }, body: form });
  if (uploaded.status !== 201) throw new Error(`Upload failed: ${uploaded.status}`);
  imageUrl = (await uploaded.json()).url;
  if (!(await fetch(`${base}${imageUrl}`)).ok) throw new Error('Uploaded image is unavailable.');
  const backup = spawn(process.execPath, ['postgres/backup_local.mjs', '--docker'], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let backupOutput = '';
  backup.stdout.on('data', chunk => { backupOutput += chunk.toString(); });
  await new Promise((resolve, reject) => { backup.once('error', reject); backup.once('close', code => code === 0 ? resolve() : reject(new Error('Backup failed.'))); });
  const backupDirectory = backupOutput.match(/Backup created and database archive checked: (.+)/)?.[1]?.trim();
  if (!backupDirectory) throw new Error('Backup directory not reported.');
  const archivePath = `${backupDirectory}/app-data.tar.gz`;
  const member = `./uploads/${imageUrl.slice('/media/'.length)}`;
  const extract = spawn('tar', ['-xOzf', archivePath, member], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  const chunks = [];
  extract.stdout.on('data', chunk => chunks.push(chunk));
  await new Promise((resolve, reject) => { extract.once('error', reject); extract.once('close', code => code === 0 ? resolve() : reject(new Error('Backup file extraction failed.'))); });
  if (!Buffer.concat(chunks).equals(imageBytes)) throw new Error('Backup file content does not match.');
  const restart = spawn('docker', ['compose', '--env-file', '.env.postgres', '-f', 'compose.postgres.yml', '--profile', 'app', 'restart', 'app'], { stdio: 'inherit', windowsHide: true, env: { ...process.env, KAFPOOSH_APP_PORT: '33001' } });
  await new Promise((resolve, reject) => { restart.once('error', reject); restart.once('close', code => code === 0 ? resolve() : reject(new Error('Container restart failed.'))); });
  let available = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    try { if ((await fetch(`${base}${imageUrl}`)).ok) { available = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  if (!available) throw new Error('Image was unavailable after container restart.');
  const deleted = await fetch(`${base}/api/local-storage${imageUrl.slice('/media'.length)}`, { method: 'DELETE', headers: { Cookie: cookie } });
  const afterDelete = await fetch(`${base}${imageUrl}`);
  if (!deleted.ok || afterDelete.status !== 404) throw new Error(`Image deletion verification failed: delete ${deleted.status}, read ${afterDelete.status}.`);
  imageUrl = '';
  console.log('Docker image upload, backup extraction, restart persistence, and deletion passed.');
} finally {
  if (imageUrl && cookie) await fetch(`${base}/api/local-storage${imageUrl.slice('/media'.length)}`, { method: 'DELETE', headers: { Cookie: cookie } }).catch(() => {});
  await db.query('DELETE FROM public.users WHERE email = $1', [email]).catch(() => {});
  await db.end();
}
