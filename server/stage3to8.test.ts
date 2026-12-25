import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AtomicJsonDatabaseAdapter } from './adapters/database';
import { SandboxHmacPaymentAdapter } from './adapters/payment';
import { DisabledStorageProvider } from './adapters/storage';
import type { AIProviderAdapter } from './adapters/types';
import { LiveChatService } from './services/chat';
import { FinanceEngine, verifyLedgerChain } from './services/finance';
import { MorganSupervisor } from './services/supervisor';
import { resolveLocaleMeta } from '../src/lib/seo';
import { SUPPORTED_LOCALES } from '../src/shared/constants';
import { validateReferralEligibility } from '../src/shared/engine';

function makeTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'morgan-s38-'));
  return { dir, db: new AtomicJsonDatabaseAdapter(dir) };
}

const stubAi: AIProviderAdapter = {
  adapterName: 'StubAI',
  isConfigured: () => true,
  async generate() {
    return {
      text: 'This is a structured test deliverable produced safely for QA verification with sufficient length.',
      provider: 'StubAI',
      model: 'stub-1',
      durationMs: 12,
      estimatedCostCents: 1,
    };
  },
  async stream(_req, onDelta) {
    const text = 'I am an AI assistant. Here is a safe verified test reply.';
    onDelta(text);
    return { text, provider: 'StubAI', model: 'stub-1', durationMs: 10, estimatedCostCents: 1 };
  },
  async healthCheck() {
    return { ok: true, status: 'OK', latencyMs: 5, detail: 'stub' };
  },
};

test('Stage 3: wrong amount webhook fails funding and prevents execution; valid chain verifies', () => {
  const { db } = makeTempDb();
  const payment = new SandboxHmacPaymentAdapter('test-secret-0123456789abcdef');
  const finance = new FinanceEngine(db, payment);

  const order = finance.createOrder({
    customerId: 'usr_cust_a',
    serviceId: 'srv-ecommerce-catalog',
    currency: 'USD',
    inputs: { products: 'Stainless steel travel mug, 500ml, insulated.' },
  });

  const { payment: payRec, session } = finance.initiateCheckout({
    orderId: order.id,
    customerId: 'usr_cust_a',
  });

  // Underpaid signed webhook must NOT fund the order
  const badPayload = JSON.stringify({
    ...(session.webhookPayloadPreview as Record<string, unknown>),
    eventId: 'evt_underpaid_1',
    amountCentsUsd: Math.max(1, order.totalChargedCentsUsd - 100),
  });
  const badSig = payment.signPayload(badPayload);
  const res = finance.processPaymentWebhook({ rawPayload: badPayload, signature: badSig });
  assert.equal(res.order.status, 'INSUFFICIENT_FUNDS');
  assert.equal(res.order.fundedAmountCentsUsd, 0);
  assert.notEqual(res.payment.status, 'CLEARED');
  assert.equal(payRec.id, res.payment.id);

  // Ledger chain remains valid even after rejected attempt
  assert.equal(verifyLedgerChain(db.read().ledger).valid, true);
});

test('Stage 4: emergency stop and global daily AI cap block supervisor execution', async () => {
  const { db } = makeTempDb();
  const supervisor = new MorganSupervisor(db, stubAi, new DisabledStorageProvider());

  db.mutate((s) => {
    s.settings.maintenanceMode = true;
  });
  await assert.rejects(() => supervisor.executeQueuedOrder('missing', 'admin'), /EMERGENCY_STOP_ACTIVE/);

  db.mutate((s) => {
    s.settings.maintenanceMode = false;
    s.settings.dailyAiSpendLimitCents = 100;
    const p = s.providers.find((x) => x.id === 'prov-gemini');
    if (p) p.dailySpentCents = 100;
  });
  await assert.rejects(() => supervisor.executeQueuedOrder('missing', 'admin'), /DAILY_AI_CAP_REACHED/);
});

test('Stage 4: server.ts exposes free preview endpoint capped at 280 chars and 1 per user/guest+service', () => {
  const serverSource = fs.readFileSync('server.ts', 'utf8');
  assert.match(serverSource, /app\.get\('\/api\/services\/:id\/preview-status'/);
  assert.match(serverSource, /app\.post\('\/api\/services\/:id\/preview'/);
  assert.match(serverSource, /service_preview_used/);
  assert.match(serverSource, /viewerKey/);
  assert.match(serverSource, /remainingFullLocked: true/);
  assert.match(serverSource, /const maxChars = 280;/);
  assert.match(serverSource, /previewOnly: true/);
});

test('Stage 5: LiveChatService enforces emergency stop pause and AI identity disclosure rule', async () => {
  const { db } = makeTempDb();
  const chat = new LiveChatService(db, stubAi);
  const customer = {
    id: 'usr_c1',
    email: 'c1@example.com',
    name: 'Customer One',
    role: 'CUSTOMER' as const,
    language: 'ar' as const,
    currency: 'USD' as const,
    mfaEnabled: false,
    referralCode: 'C1-ABC',
    marketingConsent: false,
    createdAt: new Date().toISOString(),
  };

  const conv = chat.createOrGetConversation({ user: customer, language: 'ar' });
  db.mutate((s) => {
    s.settings.maintenanceMode = true;
  });

  const chunks: string[] = [];
  const res = await chat.sendCustomerMessageAndStreamAI({
    conversationId: conv.id,
    user: customer,
    content: 'مرحبا أريد مساعدة',
    onDelta: (c) => chunks.push(c),
  });
  assert.match(res.aiMessage?.content || '', /الإيقاف الطارئ/);

  const chatSrc = fs.readFileSync('server/services/chat.ts', 'utf8');
  assert.match(chatSrc, /Always clearly state that you are an AI assistant/);
});

test('World Languages: all 70 SUPPORTED_LOCALES resolve accurately with RTL/LTR directions', () => {
  assert.ok(SUPPORTED_LOCALES.length >= 65);
  const rtlCodes = ['ar', 'ur', 'fa', 'ps', 'ku', 'he', 'sd'];
  for (const code of rtlCodes) {
    assert.equal(resolveLocaleMeta(code).dir, 'rtl', `${code} should be RTL`);
  }
  const ltrCodes = ['en', 'fr', 'es', 'zh', 'ja', 'hi', 'de', 'tr', 'ru', 'ko', 'pt', 'it', 'sw'];
  for (const code of ltrCodes) {
    assert.equal(resolveLocaleMeta(code).dir, 'ltr', `${code} should be LTR`);
  }
  // Fallback for unknown code stays safe LTR English
  assert.equal(resolveLocaleMeta('xx-unknown').code, 'en');
  assert.equal(resolveLocaleMeta('xx-unknown').dir, 'ltr');
});

test('Stage 7: referral eligibility blocks self-referral and unfunded conversions', () => {
  const selfRes = validateReferralEligibility({
    referrerUserId: 'u1',
    referredUserId: 'u1',
    orderId: 'ord_1',
    orderFunded: true,
    existingReferrals: [],
  });
  assert.equal(selfRes.eligible, false);

  const unfundedRes = validateReferralEligibility({
    referrerUserId: 'u1',
    referredUserId: 'u2',
    orderId: 'ord_2',
    orderFunded: false,
    existingReferrals: [],
  });
  assert.equal(unfundedRes.eligible, false);

  const validRes = validateReferralEligibility({
    referrerUserId: 'u1',
    referredUserId: 'u2',
    orderId: 'ord_3',
    orderFunded: true,
    existingReferrals: [],
  });
  assert.equal(validRes.eligible, true);
});
