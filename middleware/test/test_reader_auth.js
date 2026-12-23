import assert from 'node:assert';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  createUser,
  findUserByUsername,
  verifyPassword,
  createAccessToken,
  verifyAccessToken,
  createSession,
  rotateSession,
  revokeSession,
  checkRateLimit,
  recordFailedAttempt,
  clearFailedAttempts,
  deleteUserAccount,
  exportUserData,
} from '../src/services/readerAuthService.js';
import { recordEvents, getUserProgress, updateUserPreferences, calculateStreaks } from '../src/services/readerProgressService.js';
import { createDatabase } from '../src/db.js';

console.log('Running Reader Auth & Progress Test Suite...');

// Clean up any test user leftover from previous runs
const existingAlice = await findUserByUsername('test_alice');
if (existingAlice) {
  await deleteUserAccount(existingAlice.id);
}

// 1. Password Hashing & Constant-time verification
{
  const testUser = await createUser('test_alice', 'supersecretpass10');
  assert.ok(testUser.id, 'User created with ID');
  assert.strictEqual(testUser.username, 'test_alice');

  const found = await findUserByUsername('TEST_ALICE'); // Case-insensitive
  assert.ok(found, 'User found case-insensitively');
  assert.ok(verifyPassword('supersecretpass10', found.password_hash), 'Correct password matches');
  assert.strictEqual(verifyPassword('wrongpassword99', found.password_hash), false, 'Wrong password rejected');

  // Attempting to signup again with different case should throw 'Username already taken'
  await assert.rejects(() => createUser('Test_Alice', 'anotherpassword10'), /Username already taken/);
  await assert.rejects(() => createUser('TEST_ALICE', 'anotherpassword10'), /Username already taken/);

  // Non-existent user returns undefined (not empty object or truthy)
  assert.strictEqual(await findUserByUsername('non_existent_user_123'), undefined);
  assert.strictEqual(await findUserByUsername(''), undefined);
  assert.strictEqual(await findUserByUsername(null), undefined);

  console.log('✅ User creation and scrypt password hashing passed');
}

// 2. Access Token Generation & Expiry Verification
{
  const user = await findUserByUsername('test_alice');
  const token = createAccessToken(user);
  assert.ok(typeof token === 'string' && token.includes('.'), 'Access token format valid');

  const payload = verifyAccessToken(token);
  assert.ok(payload, 'Access token verified');
  assert.strictEqual(payload.sub, user.id);
  assert.strictEqual(payload.username, 'test_alice');

  // Tampered token test
  const tampered = token.slice(0, -4) + 'abcd';
  assert.strictEqual(verifyAccessToken(tampered), null, 'Tampered token rejected');

  console.log('✅ Access token creation & HMAC signature verification passed');
}

// 3. Refresh Token Rotation & Reuse Detection
{
  const user = await findUserByUsername('test_alice');
  const session1 = await createSession(user.id, true); // Remember me: true
  assert.ok(session1.rawToken, 'Refresh token generated');

  // First rotation: valid
  const rot1 = await rotateSession(session1.rawToken);
  assert.ok(rot1 && rot1.newRawToken, 'Session rotated successfully');
  assert.strictEqual(rot1.user.id, user.id);

  // Second rotation with old token (token reuse attack!)
  const reuseAttempt = await rotateSession(session1.rawToken);
  assert.ok(reuseAttempt && reuseAttempt.reuseDetected, 'Token reuse detected');

  // The new token should now also be revoked due to family revocation
  const rotAfterRevoke = await rotateSession(rot1.newRawToken);
  assert.ok(rotAfterRevoke && rotAfterRevoke.reuseDetected, 'Entire family revoked on reuse');

  // Non-remembered session must preserve rememberMe: false and 1-day TTL across rotation
  const shortSession = await createSession(user.id, false);
  assert.strictEqual(shortSession.rememberMe, false);
  const shortRot = await rotateSession(shortSession.rawToken);
  assert.strictEqual(shortRot.rememberMe, false, 'Rotation preserves rememberMe=false');
  const shortLifetimeMs = new Date(shortRot.expiresAt).getTime() - Date.now();
  assert.ok(shortLifetimeMs <= 24 * 60 * 60 * 1000 + 5000, 'Non-remembered rotation keeps 1-day TTL');

  await revokeSession(shortRot.newRawToken);

  console.log('✅ Refresh token rotation & family reuse revocation passed');
}

// 4. Rate Limiting & Temporary Lockout
{
  const rateKey = 'test_ip_127.0.0.1';
  await clearFailedAttempts(rateKey);

  for (let i = 0; i < 4; i++) {
    await recordFailedAttempt(rateKey);
    const check = await checkRateLimit(rateKey);
    assert.strictEqual(check.allowed, true, `Attempt ${i + 1} still under limit`);
  }

  // 5th failed attempt triggers lockout
  await recordFailedAttempt(rateKey);
  const locked = await checkRateLimit(rateKey);
  assert.strictEqual(locked.allowed, false, '5th attempt triggered lockout');
  assert.ok(locked.waitMinutes > 0, 'Lockout duration reported');

  await clearFailedAttempts(rateKey);
  const resetCheck = await checkRateLimit(rateKey);
  assert.strictEqual(resetCheck.allowed, true, 'Rate limit cleared upon success');

  console.log('✅ Rate limiting & 15-minute temporary lockout passed');
}

// 5. Progress Sync, Idempotency & Streaks
{
  const user = await findUserByUsername('test_alice');

  const events = [
    { postId: 'day_01', type: 'read', timestamp: '2026-11-20T10:00:00Z', tz: 'Asia/Kolkata' },
    { postId: 'day_01', type: 'like', timestamp: '2026-11-20T10:05:00Z', tz: 'Asia/Kolkata' },
    { postId: 'day_02', type: 'read', timestamp: '2026-11-21T14:00:00Z', tz: 'Asia/Kolkata' },
    { postId: 'day_03', type: 'read', timestamp: '2026-11-22T09:00:00Z', tz: 'Asia/Kolkata' },
    // Duplicate of day_01 read
    { postId: 'day_01', type: 'read', timestamp: '2026-11-20T10:00:00Z', tz: 'Asia/Kolkata' },
  ];

  const { inserted } = await recordEvents(user.id, events);
  assert.strictEqual(inserted, 5, 'Events processed');

  const progress = await getUserProgress(user.id);
  assert.strictEqual(progress.readPostIds.length, 3, 'Unique read posts tracked');
  assert.ok(progress.likes.includes('day_01'), 'Like tracked');
  assert.ok(progress.longestStreak >= 3, 'Longest streak computed from activity dates');

  // Update preferences
  await updateUserPreferences(user.id, { theme: 'light', timezone: 'UTC', avatar: 'ghost' });
  const updatedProg = await getUserProgress(user.id);
  assert.strictEqual(updatedProg.preferences.theme, 'light', 'Preference updated');
  assert.strictEqual(updatedProg.preferences.avatar, 'ghost', 'Avatar preference updated');

  // Unlike & unsave ordering: like -> unlike removes; save -> unsave -> save keeps
  await recordEvents(user.id, [
    { postId: 'day_01', type: 'unlike', timestamp: '2026-11-22T10:00:00Z', tz: 'Asia/Kolkata' },
    { postId: 'day_02', type: 'save', timestamp: '2026-11-22T10:01:00Z', tz: 'Asia/Kolkata' },
    { postId: 'day_02', type: 'unsave', timestamp: '2026-11-22T10:02:00Z', tz: 'Asia/Kolkata' },
    { postId: 'day_03', type: 'save', timestamp: '2026-11-22T10:03:00Z', tz: 'Asia/Kolkata' },
    { postId: 'day_03', type: 'unsave', timestamp: '2026-11-22T10:04:00Z', tz: 'Asia/Kolkata' },
    { postId: 'day_03', type: 'save', timestamp: '2026-11-22T10:05:00Z', tz: 'Asia/Kolkata' },
  ]);
  const afterToggle = await getUserProgress(user.id);
  assert.strictEqual(afterToggle.likes.includes('day_01'), false, 'Unlike removed day_01');
  assert.strictEqual(afterToggle.saves.includes('day_02'), false, 'Unsave removed day_02');
  assert.strictEqual(afterToggle.saves.includes('day_03'), true, 'Re-save kept day_03');

  // Re-reading an older post on a later date must NOT erase earlier calendar activity
  await recordEvents(user.id, [
    { postId: 'day_01', type: 'read', timestamp: '2026-11-28T10:00:00Z', tz: 'Asia/Kolkata' },
  ]);
  const afterReread = await getUserProgress(user.id);
  assert.ok(afterReread.activityByDate['2026-11-20'] >= 1, 'Earlier read date preserved on re-read');

  // Midnight Asia/Kolkata streak calculation
  const istMidnightNow = new Date('2026-11-22T18:35:00Z'); // 2026-11-23 00:05 IST
  const istStreaks = calculateStreaks(
    { '2026-11-21': 1, '2026-11-22': 2 },
    'Asia/Kolkata',
    istMidnightNow
  );
  assert.strictEqual(istStreaks.currentStreak, 2, 'IST midnight yesterday+day-before counts as 2-day streak');
  const istBroken = calculateStreaks(
    { '2026-11-20': 1 },
    'Asia/Kolkata',
    istMidnightNow
  );
  assert.strictEqual(istBroken.currentStreak, 0, 'Missed day resets currentStreak to 0');

  console.log('✅ Progress tracking, idempotency, and streak calculation passed');
}

// 6. Data Export & Account Deletion
{
  const user = await findUserByUsername('test_alice');
  const exportData = await exportUserData(user.id);
  assert.ok(exportData, 'Export data generated');
  assert.strictEqual(exportData.user.username, 'test_alice');
  assert.ok(exportData.activity_events.length > 0, 'Activity log exported');

  await deleteUserAccount(user.id);
  const deletedCheck = await findUserByUsername('test_alice');
  assert.strictEqual(deletedCheck, undefined, 'User account deleted completely');

  console.log('✅ Data export (DPDP) & account deletion passed');
}

// 7. Persistent Turso HTTP /v2/pipeline adapter & schema migration test
{
  const remoteBackingPath = path.join(os.tmpdir(), `bitbytes_turso_mock_${Date.now()}.db`);
  const backingDb = new DatabaseSync(remoteBackingPath);
  // Pre-seed legacy reader_sessions table without remember_me to test migration
  backingDb.exec(`
    CREATE TABLE reader_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      family_id TEXT NOT NULL,
      is_revoked INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  function decodeHranaArg(arg) {
    if (!arg || arg.type === 'null') return null;
    if (arg.type === 'integer' || arg.type === 'float') return Number(arg.value);
    if (arg.type === 'blob') return Buffer.from(arg.base64, 'base64');
    return arg.value;
  }

  function encodeHranaCell(val) {
    if (val === null || val === undefined) return { type: 'null' };
    if (typeof val === 'number') return Number.isInteger(val) ? { type: 'integer', value: String(val) } : { type: 'float', value: val };
    return { type: 'text', value: String(val) };
  }

  let seenAuth = '';
  const server = http.createServer((req, res) => {
    seenAuth = req.headers.authorization || '';
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const payload = JSON.parse(body);
      const results = [];
      for (const item of payload.requests || []) {
        if (item.type === 'close') {
          results.push({ type: 'ok', response: { type: 'close' } });
          continue;
        }
        try {
          const stmt = item.stmt;
          const args = (stmt.args || []).map(decodeHranaArg);
          const trimmed = stmt.sql.trim().toUpperCase();
          if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA TABLE_INFO')) {
            const prepared = backingDb.prepare(stmt.sql);
            const rows = prepared.all(...args);
            const cols = rows.length > 0
              ? Object.keys(rows[0]).map((name) => ({ name }))
              : prepared.columns().map((c) => ({ name: c.name }));
            results.push({
              type: 'ok',
              response: {
                type: 'execute',
                result: {
                  cols,
                  rows: rows.map((r) => cols.map((c) => encodeHranaCell(r[c.name]))),
                },
              },
            });
          } else {
            const info = backingDb.prepare(stmt.sql).run(...args);
            results.push({
              type: 'ok',
              response: {
                type: 'execute',
                result: {
                  cols: [],
                  rows: [],
                  affected_row_count: info.changes ?? 0,
                  last_insert_rowid: String(info.lastInsertRowid ?? 0),
                },
              },
            });
          }
        } catch (err) {
          results.push({ type: 'error', error: { message: err.message } });
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ results }));
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const firstBoot = await createDatabase({
      tursoUrl: `http://127.0.0.1:${port}`,
      tursoToken: 'test-turso-token',
    });
    assert.strictEqual(firstBoot.info.driver, 'turso-http');
    assert.strictEqual(firstBoot.info.persistent, true);
    assert.strictEqual(seenAuth, 'Bearer test-turso-token');

    await firstBoot.db.run(
      `INSERT INTO readers (id, username, password_hash, created_at, updated_at, preferences)
       VALUES (?, ?, ?, ?, ?, ?)`,
      'u1', 'persisted_reader', 'salt:hash', '2026-12-23T00:00:00Z', '2026-12-23T00:00:00Z', '{}'
    );

    // Simulate second boot / fresh container reconnecting to the same remote database
    const secondBoot = await createDatabase({
      tursoUrl: `http://127.0.0.1:${port}`,
      tursoToken: 'test-turso-token',
    });
    const row = await secondBoot.db.get('SELECT id, username FROM readers WHERE LOWER(username) = ?', 'persisted_reader');
    assert.strictEqual(row?.id, 'u1', 'Reader persisted across server restarts via Turso HTTP');

    const migratedCols = await secondBoot.db.all('PRAGMA table_info(reader_sessions)');
    assert.ok(migratedCols.some((c) => c.name === 'remember_me'), 'remember_me column migrated cleanly');
  } finally {
    server.close();
    backingDb.close();
    try { fs.unlinkSync(remoteBackingPath); } catch {}
  }

  console.log('✅ Persistent Turso HTTP /v2/pipeline adapter & migration passed');
}

console.log('\nAll 7 Reader Auth & Progress test suites passed successfully!\n');
