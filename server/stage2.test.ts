import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { evaluateServiceActivation } from '../src/shared/engine';
import { SEED_SERVICES } from '../src/shared/seed';

test('Stage 2: all required public views are mounted and linked from Layout footer', () => {
  const appSource = fs.readFileSync('src/App.tsx', 'utf8');
  const layoutSource = fs.readFileSync('src/components/Layout.tsx', 'utf8');
  const ctxSource = fs.readFileSync('src/context/AppContext.tsx', 'utf8');

  for (const route of ['how-it-works', 'faq', 'blog', 'affiliate-disclosure', 'terms', 'privacy', 'refunds', 'contact']) {
    assert.ok(ctxSource.includes(`'${route}'`), `Missing AppView route: ${route}`);
    assert.ok(appSource.includes(`'${route}'`), `Route not mounted in App.tsx: ${route}`);
    assert.ok(layoutSource.includes(`'${route}'`), `Route not linked in Layout.tsx: ${route}`);
  }
});

test('Stage 2: Privacy Policy includes free-tier AI notice and honest security disclosure', () => {
  const legal = fs.readFileSync('src/components/LegalView.tsx', 'utf8');
  assert.match(legal, /free-tier provider plans/i);
  assert.match(legal, /may be used by the provider to improve its products/i);
  assert.match(legal, /do not send passwords/i);
  assert.match(legal, /cannot claim to be unhackable|claim to be unhackable/i);
});

test('Stage 2: Affiliate Disclosure keeps recommendations hidden until IDs & UAE permit exist', () => {
  const pub = fs.readFileSync('src/components/PublicPagesView.tsx', 'utf8');
  assert.match(pub, /Amazon\.ae/);
  assert.match(pub, /noon/);
  assert.match(pub, /remain hidden and unpublished/i);
  assert.match(pub, /UAE advertiser permit/i);
  assert.match(pub, /never scrape/i);
  assert.match(pub, /never invent product prices/i);
});

test('Stage 2: flagship e-commerce product listing service is ACTIVE and passes 7-point gate', () => {
  const launch = SEED_SERVICES.find((s) => s.id === 'srv-ecommerce-catalog');
  assert.ok(launch, 'srv-ecommerce-catalog must exist');
  assert.equal(launch.availability, 'ACTIVE');
  assert.equal(
    evaluateServiceActivation(
      launch.activationChecklist,
      launch.priceUsdCents,
      launch.expectedExecutionCostCents,
    ).canActivate,
    true,
  );
  assert.ok(launch.name.en && launch.name.ar);
  assert.ok(launch.description.en && launch.description.ar);
  assert.ok(launch.requiredInputs.length >= 1);
  assert.ok(launch.deliveryFormat.length >= 3);
  assert.ok(launch.estimatedDeliveryHours > 0);
  assert.ok(launch.qualityRequirements.length >= 1);
  assert.ok(launch.refundRules.en && launch.refundRules.ar);
  assert.ok(['LOW', 'MEDIUM', 'HIGH'].includes(launch.riskClassification));
});

test('Stage 2: every service in SEED_SERVICES carries required catalog metadata', () => {
  assert.ok(SEED_SERVICES.length >= 1);
  for (const s of SEED_SERVICES) {
    assert.ok(s.id, 'Missing id');
    assert.ok(s.categoryId, `Missing categoryId for ${s.id}`);
    assert.ok(s.name.en && s.name.ar, `Missing bilingual name for ${s.id}`);
    assert.ok(s.description.en && s.description.ar, `Missing bilingual description for ${s.id}`);
    assert.ok(s.deliveryFormat, `Missing deliveryFormat for ${s.id}`);
    assert.ok(s.riskClassification, `Missing riskClassification for ${s.id}`);
    assert.ok(s.refundRules.en && s.refundRules.ar, `Missing refundRules for ${s.id}`);
    assert.ok(s.supportedLanguages.length >= 1, `Missing supportedLanguages for ${s.id}`);
  }
});
