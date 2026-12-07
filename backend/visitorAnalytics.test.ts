import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampDurationSec,
  clearInMemoryVisitorLogsForTests,
  parseUserAgent,
  queryVisitorAnalytics,
  recordVisitorLog,
  resolveUsageHour,
  sanitizeVisitorPath,
} from './visitorAnalytics';

test('parseUserAgent detects mobile, tablet, and desktop devices with OS and browser', () => {
  const iphone = parseUserAgent(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    390
  );
  assert.deepEqual(iphone, { deviceType: 'mobile', os: 'iOS', browser: 'Safari' });

  const ipad = parseUserAgent(
    'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/122.0.0.0 Mobile/15E148 Safari/604.1',
    820
  );
  assert.deepEqual(ipad, { deviceType: 'tablet', os: 'iOS', browser: 'Chrome' });

  const desktopWin = parseUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36 Edg/125.0.0.0',
    1440
  );
  assert.deepEqual(desktopWin, { deviceType: 'desktop', os: 'Windows', browser: 'Edge' });
});

test('resolveUsageHour returns valid 0-23 Tehran hour buckets', () => {
  // 2026-06-01T10:30:00Z -> Asia/Tehran (+03:30) is 14:00
  const ts = Date.parse('2026-06-01T10:30:00Z');
  const hour = resolveUsageHour(ts, 'Asia/Tehran');
  assert.equal(hour, 14);
});

test('sanitizeVisitorPath and clampDurationSec normalize untrusted payloads', () => {
  assert.equal(sanitizeVisitorPath('https://dotvisionx.com/dotgallery/artists\r\n'), '/dotgallery/artists');
  assert.equal(sanitizeVisitorPath(''), '/');
  assert.equal(clampDurationSec(-5), 0);
  assert.equal(clampDurationSec(42.7), 43);
  assert.equal(clampDurationSec(999999), 7200);
});

test('recordVisitorLog and queryVisitorAnalytics aggregate roles, devices, hours, and recent logs', async () => {
  clearInMemoryVisitorLogsForTests();
  const now = Date.now();

  await recordVisitorLog(null, {
    visitId: 'visit_alpha_home_1',
    sessionId: 'session_alpha_1',
    role: 'guest',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1 Mobile/15E148',
    viewportWidth: 390,
    path: '/',
    durationSec: 2,
    timestampMs: now,
  });

  await recordVisitorLog(null, {
    visitId: 'visit_alpha_home_1',
    sessionId: 'session_alpha_1',
    role: 'guest',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1 Mobile/15E148',
    viewportWidth: 390,
    path: '/',
    durationSec: 45,
    timestampMs: now + 43_000,
  });

  await recordVisitorLog(null, {
    visitId: 'visit_beta_artists_2',
    sessionId: 'session_beta_2',
    userId: 'seller-1',
    userDisplayName: 'نگارخانه مریم',
    role: 'seller',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
    viewportWidth: 1440,
    path: '/dotgallery/artists',
    durationSec: 95,
    timestampMs: now,
  });

  const allReport = await queryVisitorAnalytics(null, { days: 7 });
  assert.equal(allReport.summary.totalVisits, 2);
  assert.equal(allReport.summary.uniqueSessions, 2);
  assert.equal(allReport.summary.guestVisits, 1);
  assert.equal(allReport.summary.authenticatedVisits, 1);
  assert.equal(allReport.summary.avgDurationSec, 70);
  assert.equal(allReport.hourlyUsage.length, 24);
  assert.equal(allReport.recentLogs.length, 2);

  const mobileOnly = await queryVisitorAnalytics(null, { days: 7, deviceType: 'mobile' });
  assert.equal(mobileOnly.summary.totalVisits, 1);
  assert.equal(mobileOnly.recentLogs[0].role, 'guest');
});
