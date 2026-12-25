import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASPECT_RATIO_SPECS,
  buildDefaultScenes,
  buildPromoRssXml,
  escapeXml,
  filterZeroSubscriptionGateways,
  formatTelegramPromoMessage,
  PROMO_CHANNELS,
  PROMO_THEMES,
} from './promo';
import { PAYMENT_GATEWAYS } from './constants';
import type { PromoScheduleRecord } from './types';

test('PROMO_THEMES and ASPECT_RATIO_SPECS expose complete specs', () => {
  assert.ok(Object.keys(PROMO_THEMES).length >= 5);
  assert.equal(ASPECT_RATIO_SPECS['16:9'].width, 1280);
  assert.equal(ASPECT_RATIO_SPECS['9:16'].height, 1280);
  assert.equal(ASPECT_RATIO_SPECS['1:1'].width, ASPECT_RATIO_SPECS['1:1'].height);
  assert.ok(PROMO_CHANNELS.some((c) => c.id === 'seo_rss' && c.isFreeForever));
  assert.ok(PROMO_CHANNELS.some((c) => c.id === 'telegram' && c.isFreeForever));
});

test('buildDefaultScenes produces 4 localized scenes for Arabic and English', () => {
  const arScenes = buildDefaultScenes({
    headline: 'إطلاق مورغان AI',
    subtitle: 'خدمات رقمية عالمية',
    offerText: '98+ خدمة جاهزة',
    ctaText: 'ابدأ الآن',
    isArabic: true,
  });
  assert.equal(arScenes.length, 4);
  assert.equal(arScenes[0].headline, 'إطلاق مورغان AI');
  assert.equal(arScenes[3].headline, 'ابدأ الآن');

  const enScenes = buildDefaultScenes({
    headline: 'Morgan AI Launch',
    subtitle: 'Global digital marketplace',
    offerText: '98+ Active Services',
    ctaText: 'Start Now',
    isArabic: false,
  });
  assert.equal(enScenes.length, 4);
  assert.equal(enScenes[0].headline, 'Morgan AI Launch');
});

test('escapeXml and buildPromoRssXml safely escape special characters and skip cancelled items', () => {
  assert.equal(escapeXml(`<tag attr="1">A & 'B'</tag>`), '&lt;tag attr=&quot;1&quot;&gt;A &amp; &apos;B&apos;&lt;/tag&gt;');

  const items: PromoScheduleRecord[] = [
    {
      id: 'sch_1',
      title: 'Launch <2026> & Beyond',
      caption: 'Global AI services in 24 languages.',
      hashtags: ['#MorganAI', 'Global'],
      targetLanguage: 'en',
      targetRegion: 'Global',
      channels: ['seo_rss'],
      scheduledAt: '2026-12-24T12:00:00.000Z',
      status: 'PUBLISHED_LIVE',
      deliveries: [],
      createdBy: 'u1',
      createdAt: '2026-12-24T12:00:00.000Z',
      updatedAt: '2026-12-24T12:00:00.000Z',
    },
    {
      id: 'sch_cancelled',
      title: 'Should Not Appear',
      caption: 'Cancelled item.',
      hashtags: [],
      targetLanguage: 'en',
      targetRegion: 'Global',
      channels: ['seo_rss'],
      scheduledAt: '2026-12-24T12:00:00.000Z',
      status: 'CANCELLED',
      deliveries: [],
      createdBy: 'u1',
      createdAt: '2026-12-24T12:00:00.000Z',
      updatedAt: '2026-12-24T12:00:00.000Z',
    },
  ];

  const xml = buildPromoRssXml({
    siteUrl: 'https://morgan-ai.example/',
    title: 'Morgan AI Feed',
    description: 'Global announcements',
    items,
  });
  assert.ok(xml.includes('<title>Launch &lt;2026&gt; &amp; Beyond</title>'));
  assert.ok(xml.includes('<category>MorganAI</category>'));
  assert.ok(!xml.includes('Should Not Appear'));
});

test('formatTelegramPromoMessage formats title, caption, URL, and hashtags', () => {
  const msg = formatTelegramPromoMessage({
    title: 'Morgan AI Launch',
    caption: 'Explore 98+ digital services worldwide.',
    hashtags: ['MorganAI', '#GlobalTech'],
    siteUrl: 'https://morgan-ai.example/?promo=sch_1',
  });
  assert.ok(msg.includes('Morgan AI Launch'));
  assert.ok(msg.includes('#MorganAI #GlobalTech'));
  assert.ok(msg.includes('https://morgan-ai.example/?promo=sch_1'));
});

test('filterZeroSubscriptionGateways returns only $0/month gateways', () => {
  const free = filterZeroSubscriptionGateways(PAYMENT_GATEWAYS);
  assert.ok(free.length >= 7);
  assert.ok(free.every((g) => g.monthlyFeeUsd === 0));
  assert.ok(free.some((g) => g.id === 'bank_wire'));
  assert.ok(free.some((g) => g.id === 'stripe'));
  assert.ok(free.some((g) => g.id === 'lemon_squeezy'));
  assert.ok(!free.some((g) => g.id === 'hyperpay'));
});
