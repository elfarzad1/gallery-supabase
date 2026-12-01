import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { config } from 'dotenv';
import pg from 'pg';

config({ path: '.env.postgres', quiet: true });
const file = process.argv[2] && path.resolve(process.argv[2]);
if (!file || !existsSync(file)) {
  console.error('Provide the path to a database.dump archive.');
  process.exit(2);
}
const temporaryDatabase = `kafpoosh_restore_test_${randomBytes(8).toString('hex')}`;
const connection = { host: process.env.KAFPOOSH_DB_HOST || '127.0.0.1', port: Number(process.env.KAFPOOSH_DB_PORT || 55432), user: process.env.KAFPOOSH_DB_USER, password: process.env.KAFPOOSH_DB_PASSWORD };
const admin = new pg.Client({ ...connection, database: process.env.KAFPOOSH_DB_NAME });
let created = false;
try {
  await admin.connect();
  await admin.query(`CREATE DATABASE "${temporaryDatabase}"`);
  created = true;
  const child = spawn('docker', ['compose', '--env-file', '.env.postgres', '-f', 'compose.postgres.yml', 'exec', '-T', 'postgres', 'sh', '-c', 'exec pg_restore --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d "$1"', 'restore', temporaryDatabase], { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true });
  const completed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error(`pg_restore failed: ${code}`)));
  });
  await Promise.all([pipeline(createReadStream(file), child.stdin), completed]);
  const restored = new pg.Client({ ...connection, database: temporaryDatabase });
  try {
    await restored.connect();
    const result = await restored.query("SELECT to_regclass('public.users') AS users, to_regclass('app_private.credentials') AS credentials, to_regclass('public.chat_messages') AS messages");
    if (!result.rows[0].users || !result.rows[0].credentials || !result.rows[0].messages) throw new Error('Required tables are missing from restored database.');
  } finally { await restored.end(); }
  console.log('Database restore succeeded in an isolated temporary database.');
} finally {
  if (created) await admin.query(`DROP DATABASE "${temporaryDatabase}"`);
  await admin.end();
}
