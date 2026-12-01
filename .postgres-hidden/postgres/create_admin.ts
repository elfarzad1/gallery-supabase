import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { config } from 'dotenv';
import pg from 'pg';
import { bootstrapAdmin } from '../backend/localAuth';

config({ path: '.env.postgres', quiet: true });
if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Run this command in an interactive terminal');
let muted = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!muted) process.stdout.write(chunk);
    callback();
  },
});
const readline = createInterface({ input: process.stdin, output, terminal: true });
const ask = (prompt: string) => new Promise<string>(resolve => readline.question(prompt, resolve));
async function askSecret(prompt: string) {
  process.stdout.write(prompt);
  muted = true;
  try { return await ask(''); }
  finally { muted = false; process.stdout.write('\n'); }
}
let pool: pg.Pool | undefined;
try {
  const email = await ask('Admin email: ');
  const name = await ask('Admin display name: ');
  const password = await askSecret('Admin password (minimum 12 characters): ');
  const confirm = await askSecret('Repeat password: ');
  if (password !== confirm) throw new Error('Passwords do not match');
  if (!process.env.KAFPOOSH_DB_PASSWORD) throw new Error('Missing local database configuration');
  pool = new pg.Pool({ host: '127.0.0.1', port: Number(process.env.KAFPOOSH_DB_PORT || 55432),
    database: process.env.KAFPOOSH_DB_NAME, user: process.env.KAFPOOSH_DB_USER,
    password: process.env.KAFPOOSH_DB_PASSWORD });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await bootstrapAdmin(client, email, password, name);
    await client.query('COMMIT');
    console.log('Administrator created in the local PostgreSQL database.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally { client.release(); }
} finally {
  readline.close();
  await pool?.end();
}
