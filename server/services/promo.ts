import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import {
  detectPromptInjection,
  redactSecrets,
  sanitizeText,
} from '../../src/shared/engine';
import {
  buildDefaultScenes,
  formatTelegramPromoMessage,
  PROMO_CHANNELS,
  PROMO_THEMES,
} from '../../src/shared/promo';
import type {
  PromoAspectRatio,
  PromoAssetRecord,
  PromoChannelDeliveryResult,
  PromoChannelId,
  PromoScheduleRecord,
  PromoThemeId,
  PromoVideoScene,
} from '../../src/shared/types';
import type { AIProviderAdapter, DatabaseAdapter } from '../adapters/types';
import { appendAuditLog } from '../security';

const VALID_RATIOS: PromoAspectRatio[] = ['16:9', '9:16', '1:1', '4:5'];
const VALID_CHANNELS = new Set<PromoChannelId>(PROMO_CHANNELS.map((c) => c.id));
const VALID_THEMES = new Set<PromoThemeId>(Object.keys(PROMO_THEMES) as PromoThemeId[]);

export interface PromoConnectorStatus {
  id: PromoChannelId;
  name: { en: string; ar: string };
  isFreeForever: boolean;
  configured: boolean;
  status: 'READY_LIVE' | 'CONNECTOR_REQUIRED';
  setupNote: { en: string; ar: string };
  envKeys: string[];
}

export function getPromoConnectorsStatus(): PromoConnectorStatus[] {
  return PROMO_CHANNELS.map((c) => {
    const configured =
      c.id === 'seo_rss' || (c.envKeys.length > 0 && c.envKeys.every((k) => Boolean(process.env[k]?.trim())));
    return {
      id: c.id,
      name: c.name,
      isFreeForever: c.isFreeForever,
      configured,
      status: configured ? 'READY_LIVE' : 'CONNECTOR_REQUIRED',
      setupNote: c.setupNote,
      envKeys: c.envKeys,
    };
  });
}

function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY || '';
  if (!key || key === 'MY_GEMINI_API_KEY') return '';
  return key;
}

function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function savePromoAsset(params: {
  db: DatabaseAdapter;
  actorId: string;
  body: Record<string, unknown>;
}): PromoAssetRecord {
  const kind = params.body.kind === 'PROMO_VIDEO' ? 'PROMO_VIDEO' : 'AD_IMAGE';
  const aspectRatio: PromoAspectRatio = VALID_RATIOS.includes(params.body.aspectRatio as PromoAspectRatio)
    ? (params.body.aspectRatio as PromoAspectRatio)
    : '1:1';
  const themeId: PromoThemeId = VALID_THEMES.has(params.body.themeId as PromoThemeId)
    ? (params.body.themeId as PromoThemeId)
    : 'royal_blue';
  const direction = params.body.direction === 'ltr' ? 'ltr' : 'rtl';
  const languageCode = sanitizeText(String(params.body.languageCode || (direction === 'rtl' ? 'ar' : 'en')), 12);
  const headline = sanitizeText(String(params.body.headline || ''), 160);
  if (headline.length < 2) {
    throw new Error('HEADLINE_REQUIRED');
  }
  const title = sanitizeText(String(params.body.title || headline), 120);
  const subtitle = sanitizeText(String(params.body.subtitle || ''), 280);
  const badgeText = sanitizeText(String(params.body.badgeText || ''), 60);
  const offerText = sanitizeText(String(params.body.offerText || ''), 120);
  const ctaText = sanitizeText(String(params.body.ctaText || (direction === 'rtl' ? 'ابدأ الآن' : 'Get Started')), 80);
  const footerUrl = sanitizeText(String(params.body.footerUrl || 'morgan-ai.global'), 120);
  const serviceId = typeof params.body.serviceId === 'string' && params.body.serviceId ? sanitizeText(params.body.serviceId, 80) : undefined;
  const hashtags = Array.isArray(params.body.hashtags)
    ? params.body.hashtags.slice(0, 12).map((h) => sanitizeText(String(h), 40)).filter(Boolean)
    : [];

  let thumbnailDataUrl: string | undefined;
  if (typeof params.body.thumbnailDataUrl === 'string' && params.body.thumbnailDataUrl.startsWith('data:image/')) {
    const allowedPrefix = /^data:image\/(png|jpeg|webp);base64,/.test(params.body.thumbnailDataUrl);
    // Keep stored thumbnails compact (~350KB max base64) so JSON store remains fast
    if (allowedPrefix && params.body.thumbnailDataUrl.length <= 450_000) {
      thumbnailDataUrl = params.body.thumbnailDataUrl;
    }
  }

  let scenes: PromoVideoScene[] | undefined;
  if (Array.isArray(params.body.scenes) && params.body.scenes.length > 0) {
    scenes = params.body.scenes.slice(0, 6).map((sc, idx) => {
      const obj = (sc || {}) as Record<string, unknown>;
      return {
        id: sanitizeText(String(obj.id || `s${idx + 1}`), 20),
        headline: sanitizeText(String(obj.headline || headline), 160),
        subline: sanitizeText(String(obj.subline || subtitle), 240),
        durationSec: Math.max(2, Math.min(6, Math.round(Number(obj.durationSec || 3)))),
      };
    });
  }

  const now = new Date().toISOString();
  const record: PromoAssetRecord = {
    id: `prm_${crypto.randomBytes(8).toString('hex')}`,
    kind,
    title,
    languageCode,
    direction,
    aspectRatio,
    themeId,
    badgeText,
    headline,
    subtitle,
    offerText,
    ctaText,
    footerUrl,
    serviceId,
    thumbnailDataUrl,
    scenes,
    hashtags,
    aiProviderUsed: typeof params.body.aiProviderUsed === 'string' ? sanitizeText(params.body.aiProviderUsed, 60) : undefined,
    createdBy: params.actorId,
    createdAt: now,
    updatedAt: now,
  };

  params.db.mutate((state) => {
    if (!Array.isArray(state.promoAssets)) state.promoAssets = [];
    state.promoAssets.unshift(record);
    if (state.promoAssets.length > 80) {
      state.promoAssets = state.promoAssets.slice(0, 80);
    }
  });

  appendAuditLog(params.db, {
    actorId: params.actorId,
    actorRole: 'STAFF',
    action: 'promo.asset_saved',
    resourceType: 'promo_asset',
    resourceId: record.id,
    severity: 'INFO',
    details: `Saved ${record.kind} (${record.aspectRatio}, ${record.languageCode}): ${record.title}.`,
  });

  return record;
}

export function createPromoSchedule(params: {
  db: DatabaseAdapter;
  actorId: string;
  body: Record<string, unknown>;
}): PromoScheduleRecord {
  const title = sanitizeText(String(params.body.title || ''), 140);
  const caption = sanitizeText(String(params.body.caption || ''), 2000);
  if (title.length < 3 || caption.length < 6) {
    throw new Error('TITLE_AND_CAPTION_REQUIRED');
  }
  const inj = detectPromptInjection(`${title}\n${caption}`);
  if (inj.flagged) {
    throw new Error('SECURITY_BLOCKED: Promo content contains disallowed instructions.');
  }

  const rawChannels = Array.isArray(params.body.channels) ? params.body.channels : [];
  const channels = Array.from(
    new Set(rawChannels.filter((c): c is PromoChannelId => VALID_CHANNELS.has(c as PromoChannelId))),
  );
  if (channels.length === 0) {
    throw new Error('CHANNEL_REQUIRED');
  }

  const hashtags = Array.isArray(params.body.hashtags)
    ? params.body.hashtags.slice(0, 12).map((h) => sanitizeText(String(h), 40)).filter(Boolean)
    : [];
  const rawDate = typeof params.body.scheduledAt === 'string' ? params.body.scheduledAt : '';
  const parsedDate = rawDate && !Number.isNaN(Date.parse(rawDate)) ? new Date(rawDate).toISOString() : new Date().toISOString();

  const now = new Date().toISOString();
  const record: PromoScheduleRecord = {
    id: `sch_${crypto.randomBytes(8).toString('hex')}`,
    assetId: typeof params.body.assetId === 'string' && params.body.assetId ? sanitizeText(params.body.assetId, 80) : undefined,
    title,
    caption: redactSecrets(caption),
    hashtags,
    targetLanguage: sanitizeText(String(params.body.targetLanguage || 'ar'), 40),
    targetRegion: sanitizeText(String(params.body.targetRegion || 'Global'), 80),
    channels,
    scheduledAt: parsedDate,
    status: 'SCHEDULED',
    deliveries: [],
    createdBy: params.actorId,
    createdAt: now,
    updatedAt: now,
  };

  params.db.mutate((state) => {
    if (!Array.isArray(state.promoSchedules)) state.promoSchedules = [];
    state.promoSchedules.unshift(record);
    if (state.promoSchedules.length > 200) {
      state.promoSchedules = state.promoSchedules.slice(0, 200);
    }
  });

  appendAuditLog(params.db, {
    actorId: params.actorId,
    actorRole: 'STAFF',
    action: 'promo.schedule_created',
    resourceType: 'promo_schedule',
    resourceId: record.id,
    severity: 'INFO',
    details: `Scheduled promo "${record.title}" across ${channels.join(', ')}.`,
  });

  return record;
}

export async function publishPromoSchedule(params: {
  db: DatabaseAdapter;
  actorId: string;
  scheduleId: string;
  siteUrl: string;
}): Promise<PromoScheduleRecord> {
  const schedule = (params.db.read().promoSchedules ?? []).find((s) => s.id === params.scheduleId);
  if (!schedule) {
    throw new Error('SCHEDULE_NOT_FOUND');
  }

  const deliveries: PromoChannelDeliveryResult[] = [];
  const baseSiteUrl = params.siteUrl.replace(/\/+$/, '');
  const promoUrl = `${baseSiteUrl}/?promo=${encodeURIComponent(schedule.id)}`;

  for (const ch of schedule.channels) {
    if (ch === 'seo_rss') {
      deliveries.push({
        channel: ch,
        status: 'PUBLISHED',
        detail: `Live in public feed: ${baseSiteUrl}/api/promo/rss.xml`,
      });
      continue;
    }

    if (ch === 'telegram') {
      const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
      const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
      if (!botToken || !chatId) {
        deliveries.push({
          channel: ch,
          status: 'CONNECTOR_REQUIRED',
          detail: 'Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server secrets (100% free API).',
        });
        continue;
      }
      try {
        const text = formatTelegramPromoMessage({
          title: schedule.title,
          caption: schedule.caption,
          hashtags: schedule.hashtags,
          siteUrl: promoUrl,
        });
        const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            disable_web_page_preview: false,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!resp.ok) {
          deliveries.push({
            channel: ch,
            status: 'FAILED',
            detail: `Telegram API HTTP ${resp.status}. Check bot permissions in target channel.`,
          });
        } else {
          deliveries.push({
            channel: ch,
            status: 'PUBLISHED',
            detail: 'Published live to configured Telegram channel.',
          });
        }
      } catch (err) {
        deliveries.push({
          channel: ch,
          status: 'FAILED',
          detail: err instanceof Error ? err.message : 'Telegram network error.',
        });
      }
      continue;
    }

    if (ch === 'webhook') {
      const hookUrl = process.env.PROMO_WEBHOOK_URL?.trim();
      if (!hookUrl) {
        deliveries.push({
          channel: ch,
          status: 'CONNECTOR_REQUIRED',
          detail: 'Add PROMO_WEBHOOK_URL (n8n, Make, Zapier, or custom HTTPS endpoint) in server secrets.',
        });
        continue;
      }
      if (!isSafeExternalHttpsUrl(hookUrl)) {
        deliveries.push({
          channel: ch,
          status: 'FAILED',
          detail: 'PROMO_WEBHOOK_URL must be a public HTTPS URL.',
        });
        continue;
      }
      try {
        const resp = await fetch(hookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'morgan_ai.promo_publish',
            id: schedule.id,
            title: schedule.title,
            caption: schedule.caption,
            hashtags: schedule.hashtags,
            targetLanguage: schedule.targetLanguage,
            targetRegion: schedule.targetRegion,
            promoUrl,
            rssUrl: `${baseSiteUrl}/api/promo/rss.xml`,
            publishedAt: new Date().toISOString(),
          }),
          signal: AbortSignal.timeout(10_000),
        });
        deliveries.push(
          resp.ok
            ? { channel: ch, status: 'PUBLISHED', detail: `Webhook accepted (HTTP ${resp.status}).` }
            : { channel: ch, status: 'FAILED', detail: `Webhook returned HTTP ${resp.status}.` },
        );
      } catch (err) {
        deliveries.push({
          channel: ch,
          status: 'FAILED',
          detail: err instanceof Error ? err.message : 'Webhook request failed.',
        });
      }
      continue;
    }

    const spec = PROMO_CHANNELS.find((c) => c.id === ch);
    const hasEnv = Boolean(spec && spec.envKeys.length > 0 && spec.envKeys.every((k) => Boolean(process.env[k]?.trim())));
    deliveries.push({
      channel: ch,
      status: 'CONNECTOR_REQUIRED',
      detail: hasEnv
        ? 'Direct OAuth upload adapter pending platform app review; download creative/video or fan out via RSS/Webhook.'
        : `Add ${spec?.envKeys.join(', ') || 'API credentials'} or connect via free RSS/Webhook syndication.`,
    });
  }

  const publishedCount = deliveries.filter((d) => d.status === 'PUBLISHED').length;
  const connectorCount = deliveries.filter((d) => d.status === 'CONNECTOR_REQUIRED').length;
  const failedCount = deliveries.filter((d) => d.status === 'FAILED').length;

  const nextStatus =
    publishedCount > 0 && connectorCount === 0 && failedCount === 0
      ? 'PUBLISHED_LIVE'
      : publishedCount > 0
        ? 'PARTIAL_CONNECTOR_REQUIRED'
        : failedCount > 0 && connectorCount === 0
          ? 'FAILED'
          : 'CONNECTOR_REQUIRED';

  const updated = params.db.mutate((state) => {
    const target = (state.promoSchedules ?? []).find((s) => s.id === params.scheduleId);
    if (!target) throw new Error('SCHEDULE_NOT_FOUND');
    target.deliveries = deliveries;
    target.status = nextStatus;
    target.updatedAt = new Date().toISOString();
    return target;
  });

  appendAuditLog(params.db, {
    actorId: params.actorId,
    actorRole: 'STAFF',
    action: 'promo.schedule_published',
    resourceType: 'promo_schedule',
    resourceId: updated.id,
    severity: failedCount > 0 ? 'WARNING' : 'INFO',
    details: `Promo publish run: ${publishedCount} live, ${connectorCount} connector_required, ${failedCount} failed.`,
  });

  return updated;
}

export async function generatePromoAiScript(params: {
  db: DatabaseAdapter;
  ai: AIProviderAdapter;
  actorId: string;
  languageName: string;
  isArabic: boolean;
  objective: string;
  serviceId?: string;
}): Promise<{
  headline: string;
  subtitle: string;
  offerText: string;
  ctaText: string;
  badgeText: string;
  caption: string;
  hashtags: string[];
  scenes: PromoVideoScene[];
  providerUsed: string;
}> {
  const objective = sanitizeText(params.objective, 800);
  if (objective.length < 4) {
    throw new Error('OBJECTIVE_REQUIRED');
  }
  const inj = detectPromptInjection(objective);
  if (inj.flagged) {
    throw new Error('SECURITY_BLOCKED: Prompt contains disallowed control instructions.');
  }

  const state = params.db.read();
  const service = params.serviceId ? state.services.find((s) => s.id === params.serviceId) : undefined;
  const targetLang = sanitizeText(params.languageName || (params.isArabic ? 'Arabic' : 'English'), 60);

  const systemInstruction = `You are the Creative Director of Morgan AI, an ethical global digital services marketplace.
Return STRICT valid JSON only (no markdown fences) with these exact keys:
{
  "badgeText": "short 2-3 word label",
  "headline": "punchy honest headline under 10 words",
  "subtitle": "concise supporting value proposition under 20 words",
  "offerText": "truthful highlight under 10 words",
  "ctaText": "clear 2-4 word action button",
  "caption": "social post caption under 70 words with honest claims only",
  "hashtags": ["MorganAI", "tag2", "tag3", "tag4", "tag5"],
  "scenes": [
    { "id": "s1", "headline": "...", "subline": "...", "durationSec": 3 },
    { "id": "s2", "headline": "...", "subline": "...", "durationSec": 3 },
    { "id": "s3", "headline": "...", "subline": "...", "durationSec": 3 },
    { "id": "s4", "headline": "...", "subline": "...", "durationSec": 3 }
  ]
}
Write EVERY visible text field strictly in ${targetLang}.
Never promise guaranteed income or fake reviews.`;

  const prompt = [
    `Language: ${targetLang}`,
    service ? `Service: ${service.name.en} / ${service.name.ar} — ${service.shortDescription.en}` : 'Promote Morgan AI (98+ active AI & digital services, 24 languages, 20 currencies).',
    `Campaign goal: ${redactSecrets(objective)}`,
  ].join('\n');

  const res = await params.ai.generate({
    prompt,
    systemInstruction,
    language: params.isArabic ? 'ar' : 'en',
    thinkingLevel: 'low',
  });

  let parsed: Record<string, unknown> = {};
  try {
    const cleaned = res.text.trim().replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    const fallbackScenes = buildDefaultScenes({
      headline: res.text.split('\n')[0]?.slice(0, 70) || 'Morgan AI',
      subtitle: objective.slice(0, 120),
      offerText: params.isArabic ? '98+ خدمة رقمية · 24 لغة' : '98+ Digital Services · 24 Languages',
      ctaText: params.isArabic ? 'ابدأ الآن' : 'Get Started',
      isArabic: params.isArabic,
    });
    return {
      badgeText: params.isArabic ? 'منصة عالمية' : 'GLOBAL PLATFORM',
      headline: fallbackScenes[0].headline,
      subtitle: fallbackScenes[0].subline,
      offerText: fallbackScenes[1].headline,
      ctaText: fallbackScenes[3].headline,
      caption: res.text.trim().slice(0, 400),
      hashtags: ['MorganAI', 'DigitalServices', 'AIPlatform', 'GlobalBusiness'],
      scenes: fallbackScenes,
      providerUsed: res.provider,
    };
  }

  const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
  const scenes: PromoVideoScene[] = rawScenes.length > 0
    ? rawScenes.slice(0, 5).map((item, idx) => {
        const obj = (item || {}) as Record<string, unknown>;
        return {
          id: `s${idx + 1}`,
          headline: sanitizeText(String(obj.headline || ''), 120),
          subline: sanitizeText(String(obj.subline || ''), 180),
          durationSec: Math.max(2, Math.min(5, Math.round(Number(obj.durationSec || 3)))),
        };
      })
    : buildDefaultScenes({
        headline: String(parsed.headline || ''),
        subtitle: String(parsed.subtitle || ''),
        offerText: String(parsed.offerText || ''),
        ctaText: String(parsed.ctaText || ''),
        isArabic: params.isArabic,
      });

  return {
    badgeText: sanitizeText(String(parsed.badgeText || (params.isArabic ? 'Morgan AI' : 'MORGAN AI')), 40),
    headline: sanitizeText(String(parsed.headline || scenes[0].headline), 120),
    subtitle: sanitizeText(String(parsed.subtitle || scenes[0].subline), 220),
    offerText: sanitizeText(String(parsed.offerText || ''), 100),
    ctaText: sanitizeText(String(parsed.ctaText || (params.isArabic ? 'ابدأ الآن' : 'Get Started')), 50),
    caption: sanitizeText(String(parsed.caption || ''), 900),
    hashtags: Array.isArray(parsed.hashtags)
      ? parsed.hashtags.slice(0, 10).map((t) => sanitizeText(String(t), 40).replace(/^#/, '')).filter(Boolean)
      : ['MorganAI', 'DigitalServices', 'AI'],
    scenes,
    providerUsed: res.provider,
  };
}

export async function generatePromoCloudImage(params: {
  prompt: string;
  aspectRatio: PromoAspectRatio;
}): Promise<{ dataUrl: string; model: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('PAID_KEY_REQUIRED: GEMINI_API_KEY is not configured. Use the free built-in Ad Designer instead.');
  }
  const cleanPrompt = sanitizeText(params.prompt, 600);
  if (cleanPrompt.length < 6) {
    throw new Error('PROMPT_REQUIRED');
  }
  const inj = detectPromptInjection(cleanPrompt);
  if (inj.flagged) {
    throw new Error('SECURITY_BLOCKED: Image prompt contains disallowed instructions.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-3.1-flash-lite-image',
    input: `${cleanPrompt}. Clean modern editorial commercial backdrop, no garbled text, high contrast suitable for marketing overlay.`,
    response_format: {
      type: 'image',
      aspect_ratio: params.aspectRatio,
    },
    store: false,
  });

  const img = interaction.output_image;
  if (!img?.data) {
    throw new Error('NO_IMAGE_RETURNED: Cloud image model did not return image data. Use the free built-in Ad Designer.');
  }
  const mimeType = img.mime_type || 'image/png';
  return {
    dataUrl: `data:${mimeType};base64,${img.data}`,
    model: 'gemini-3.1-flash-lite-image',
  };
}

export async function generatePromoCloudVideo(params: {
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
}): Promise<{ videoBuffer: Buffer; mimeType: string; model: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('PAID_KEY_REQUIRED: A billing-enabled GEMINI_API_KEY is required for cloud video rendering. Use the free built-in Motion Video Studio instead.');
  }
  const cleanPrompt = sanitizeText(params.prompt, 600);
  if (cleanPrompt.length < 6) {
    throw new Error('PROMPT_REQUIRED');
  }
  const inj = detectPromptInjection(cleanPrompt);
  if (inj.flagged) {
    throw new Error('SECURITY_BLOCKED: Video prompt contains disallowed instructions.');
  }

  const mediaBetaAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { timeout: 300_000, headers: { 'User-Agent': 'aistudio-build' } },
  });

  const clampedSec = Math.max(3, Math.min(10, Math.round(params.durationSec || 6)));
  const interaction = await mediaBetaAi.interactions.create(
    {
      model: 'gemini-omni-1.2-flash',
      input: cleanPrompt,
      background: false,
      store: false,
      stream: false,
      response_format: {
        type: 'video',
        aspect_ratio: params.aspectRatio,
        duration: `${clampedSec}s`,
        resolution: '720p',
      },
    },
    { timeout: 300_000 },
  );

  const videoPart = interaction.output_video;
  let videoBuffer: Buffer;
  if (videoPart?.data) {
    videoBuffer = Buffer.from(videoPart.data, 'base64');
  } else if (videoPart?.uri) {
    const parsedUri = new URL(videoPart.uri);
    if (
      parsedUri.protocol !== 'https:' ||
      parsedUri.hostname !== 'generativelanguage.googleapis.com'
    ) {
      throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
    }
    const upstream = await fetch(parsedUri, {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!upstream.ok) {
      throw new Error(`Video download failed: HTTP ${upstream.status}`);
    }
    videoBuffer = Buffer.from(await upstream.arrayBuffer());
  } else {
    throw new Error(`No video output returned (status: ${interaction.status ?? 'unknown'})`);
  }

  return {
    videoBuffer,
    mimeType: videoPart?.mime_type || 'video/mp4',
    model: 'gemini-omni-1.2-flash',
  };
}
