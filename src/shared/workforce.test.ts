import test from 'node:test';
import assert from 'node:assert/strict';
import { SUPPORTED_LOCALES } from './constants';
import {
  buildRobotsTxt,
  buildSitemapXml,
  clampRobotSpendLimit,
  ROBOT_DEPARTMENTS,
  sanitizeRobotAllowedTools,
} from './workforce';

test('SUPPORTED_LOCALES covers 65+ unique global languages with accurate RTL directions', () => {
  assert.ok(SUPPORTED_LOCALES.length >= 65, `expected >= 65 locales, got ${SUPPORTED_LOCALES.length}`);
  const codes = new Set(SUPPORTED_LOCALES.map((l) => l.code));
  assert.equal(codes.size, SUPPORTED_LOCALES.length, 'duplicate locale codes found');

  const rtlCodes = SUPPORTED_LOCALES.filter((l) => l.dir === 'rtl').map((l) => l.code);
  for (const code of ['ar', 'ur', 'fa', 'he', 'ps', 'ku', 'sd']) {
    assert.ok(rtlCodes.includes(code), `missing RTL locale ${code}`);
  }
});

test('robot least-privilege tool sanitizer strips unsafe tools and clamps spend limits', () => {
  const tools = sanitizeRobotAllowedTools(['catalog.read', 'finance.payout.execute', 'shell.exec', 'seo.draft', 'catalog.read']);
  assert.deepEqual(tools, ['catalog.read', 'seo.draft']);

  const fallback = sanitizeRobotAllowedTools(['danger.wipe']);
  assert.deepEqual(fallback, ['catalog.read']);

  assert.equal(clampRobotSpendLimit(-50), 5);
  assert.equal(clampRobotSpendLimit(99999), 500);
  assert.equal(clampRobotSpendLimit(42.7), 43);
  assert.equal(clampRobotSpendLimit('invalid'), 50);
  assert.ok(ROBOT_DEPARTMENTS.length >= 10);
});

test('buildSitemapXml and buildRobotsTxt generate valid escaped SEO discovery files', () => {
  const xml = buildSitemapXml({
    siteUrl: 'https://morgan-ai.example/',
    categorySlugs: ['ai-automation', 'web-dev'],
    activeServiceSlugs: ['editorial-article', 'landing-page'],
    lastmod: '2026-12-24',
  });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<loc>https://morgan-ai.example/service/editorial-article</loc>'));
  assert.ok(xml.includes('<loc>https://morgan-ai.example/marketplace?category=ai-automation</loc>'));
  assert.ok(xml.includes('<lastmod>2026-12-24</lastmod>'));

  const robots = buildRobotsTxt('https://morgan-ai.example/');
  assert.ok(robots.includes('Disallow: /api/admin/'));
  assert.ok(robots.includes('Sitemap: https://morgan-ai.example/sitemap.xml'));
  assert.ok(robots.includes('/api/promo/rss.xml'));
});
