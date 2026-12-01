import assert from 'node:assert/strict';
import { config } from 'dotenv';
import pg from 'pg';
import { authenticatePassword, bootstrapAdmin, resolveLocalSession, revokeLocalSession } from '../backend/localAuth';

config({ path: '.env.postgres', quiet: true });
const pool = new pg.Pool({
  host: '127.0.0.1',
  port: Number(process.env.KAFPOOSH_DB_PORT || 55432),
  database: process.env.KAFPOOSH_DB_NAME,
  user: process.env.KAFPOOSH_DB_USER,
  password: process.env.KAFPOOSH_DB_PASSWORD,
});
const client = await pool.connect();
try {
  await client.query('BEGIN');
  const admins = await client.query("SELECT 1 FROM public.users WHERE role = 'admin' LIMIT 1");
  if (admins.rowCount) throw new Error('Test requires a staging database without an existing administrator');
  const uid = await bootstrapAdmin(client, 'TEST-admin@example.test', 'a-long-test-password', 'Test administrator');
  await assert.rejects(bootstrapAdmin(client, 'second@example.test', 'a-long-test-password', 'Second admin'), /already exists/);
  assert.equal(await authenticatePassword(client, 'test-admin@example.test', 'incorrect-password'), null);
  const session = await authenticatePassword(client, 'test-admin@example.test', 'a-long-test-password');
  if (!session || !('token' in session)) throw new Error('Expected verified admin session');
  assert.equal(session.userId, uid);
  assert.equal((await resolveLocalSession(client, session.token))?.uid, uid);
  await revokeLocalSession(client, session.token);
  assert.equal(await resolveLocalSession(client, session.token), null);
  const expiredSession = await authenticatePassword(client, 'test-admin@example.test', 'a-long-test-password');
  if (!expiredSession || !('token' in expiredSession)) throw new Error('Expected verified expired test session');
  await client.query("UPDATE app_private.sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1 AND revoked_at IS NULL", [uid]);
  assert.equal(await resolveLocalSession(client, expiredSession.token), null);
  const suspendedSession = await authenticatePassword(client, 'test-admin@example.test', 'a-long-test-password');
  if (!suspendedSession || !('token' in suspendedSession)) throw new Error('Expected verified suspended test session');
  await client.query('UPDATE public.users SET is_suspended = true WHERE uid = $1', [uid]);
  assert.equal(await resolveLocalSession(client, suspendedSession.token), null);
  assert.equal(await authenticatePassword(client, 'test-admin@example.test', 'a-long-test-password'), null);
  console.log('Local authentication tests passed; transaction rolled back.');
} finally {
  await client.query('ROLLBACK');
  client.release();
  await pool.end();
}
