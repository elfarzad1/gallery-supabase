import { readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import pg from 'pg';

config({ path: '.env.postgres', quiet: true });
const client = new pg.Client({ host: process.env.KAFPOOSH_DB_HOST || '127.0.0.1', port: Number(process.env.KAFPOOSH_DB_PORT || 55432), database: process.env.KAFPOOSH_DB_NAME, user: process.env.KAFPOOSH_DB_USER, password: process.env.KAFPOOSH_DB_PASSWORD });
try {
  await client.connect();
  for (const migration of ['003_article_data.sql', '004_order_idempotency.sql', '005_otp_and_sessions.sql', '006_email_verification.sql', '007_gallery_floor_art.sql', '008_sculpture_ar_and_cleanup.sql', '009_phase3_orders_addresses.sql', '010_phase5_seo_overrides.sql']) {
    await client.query(await readFile(new URL(`./${migration}`, import.meta.url), 'utf8'));
  }
  console.log('PostgreSQL migrations applied.');
} finally { await client.end(); }
