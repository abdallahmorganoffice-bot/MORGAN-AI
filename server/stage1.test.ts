import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { DisabledStorageProvider } from './adapters/storage';
import { createSessionToken, verifySessionToken } from './security';
import { hasPermission } from '../src/shared/engine';
import { TRANSLATIONS } from '../src/shared/i18n';
import { SUPPORTED_LOCALES } from '../src/shared/constants';

test('Stage 1: SPEC.md and CHECKLIST.md exist and record zero-spend defaults', () => {
  assert.equal(fs.existsSync('SPEC.md'), true);
  assert.equal(fs.existsSync('CHECKLIST.md'), true);
  const spec = fs.readFileSync('SPEC.md', 'utf8');
  const checklist = fs.readFileSync('CHECKLIST.md', 'utf8');
  assert.match(spec, /Zero spend/i);
  assert.match(checklist, /BLOCKED/);
  assert.match(checklist, /PASS/);
});

test('Stage 1: DisabledStorageProvider blocks uploads honestly on free tier', () => {
  const storage = new DisabledStorageProvider();
  assert.equal(storage.enabled, false);
  assert.equal(storage.exists('anything.txt'), false);
  assert.throws(
    () => storage.saveFile({ safeStorageName: 'test.txt', content: Buffer.from('hi') }),
    /STORAGE_DISABLED_FREE_TIER/,
  );
  assert.throws(() => storage.readFile('test.txt'), /STORAGE_DISABLED_FREE_TIER/);
  assert.throws(() => storage.deleteFile('test.txt'), /STORAGE_DISABLED_FREE_TIER/);
});

test('Stage 1: firestore.rules enforces default-deny, server-only roles, and finance write locks', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rules, /request\.resource\.data\.role == 'CUSTOMER'/);
  assert.match(rules, /request\.resource\.data\.mfaEnabled == resource\.data\.mfaEnabled/);
  assert.match(rules, /match \/orders\/\{orderId\}[\s\S]*?allow write: if false;/);
  assert.match(rules, /match \/ledger\/\{entryId\}[\s\S]*?allow write: if false;/);
  assert.match(rules, /match \/manualPayments\/\{submissionId\}[\s\S]*?allow write: if false;/);
  assert.match(rules, /match \/payoutRequests\/\{payoutId\}[\s\S]*?allow write: if false;/);
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*?allow write: if false;/);
  assert.match(rules, /match \/internalNotes\/\{noteId\}[\s\S]*?allow read, write: if hasRole/);
  assert.match(rules, /request\.resource\.data\.assignedStaffId == resource\.data\.assignedStaffId/);
  assert.match(rules, /request\.resource\.data\.humanTakeover == resource\.data\.humanTakeover/);
});

test('Stage 1: role escalation blocked and session tampering rejected', () => {
  assert.equal(hasPermission('CUSTOMER', 'finance.read'), false);
  assert.equal(hasPermission('CUSTOMER', 'settings.manage'), false);
  assert.equal(hasPermission('CUSTOMER', 'refunds.manage'), false);
  assert.equal(hasPermission('SUPER_ADMIN', 'settings.manage'), true);

  const token = createSessionToken({ id: 'usr_s1', role: 'CUSTOMER', sessionVersion: 2 });
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.role, 'CUSTOMER');
  assert.equal(verified.sv, 2);

  const [payloadPart, sigPart] = token.split('.');
  const forgedPayload = Buffer.from(
    JSON.stringify({ userId: 'usr_s1', role: 'SUPER_ADMIN', sv: 2, exp: Date.now() + 60_000 }),
    'utf8',
  ).toString('base64url');
  assert.equal(verifySessionToken(`${forgedPayload}.${sigPart}`), null);
  assert.equal(verifySessionToken(`${payloadPart}.invalid_sig`), null);
});

test('Stage 1: English LTR and Arabic RTL translations and locales are configured', () => {
  assert.ok(Object.keys(TRANSLATIONS.en).length >= 20);
  assert.ok(Object.keys(TRANSLATIONS.ar).length >= 20);
  assert.equal(TRANSLATIONS.ar.brand, 'مورغان AI');
  assert.equal(TRANSLATIONS.en.brand, 'Morgan AI');

  const ar = SUPPORTED_LOCALES.find((l) => l.code === 'ar');
  const en = SUPPORTED_LOCALES.find((l) => l.code === 'en');
  assert.equal(ar?.dir, 'rtl');
  assert.equal(en?.dir, 'ltr');
});
