import type {
  LocalizedText,
  PromoAspectRatio,
  PromoChannelId,
  PromoScheduleRecord,
  PromoThemeId,
  PromoVideoScene,
} from './types';

export interface PromoThemeSpec {
  id: PromoThemeId;
  label: LocalizedText;
  bgStart: string;
  bgEnd: string;
  accent: string;
  accentSoft: string;
  textPrimary: string;
  textSecondary: string;
  badgeBg: string;
  badgeText: string;
  ctaBg: string;
  ctaText: string;
}

export const PROMO_THEMES: Record<PromoThemeId, PromoThemeSpec> = {
  royal_blue: {
    id: 'royal_blue',
    label: { en: 'Royal Executive', ar: 'أزرق ملكي تنفيذي' },
    bgStart: '#0b1936',
    bgEnd: '#1e3a8a',
    accent: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.16)',
    textPrimary: '#f8fafc',
    textSecondary: '#cbd5e1',
    badgeBg: 'rgba(56, 189, 248, 0.2)',
    badgeText: '#e0f2fe',
    ctaBg: '#f8fafc',
    ctaText: '#0b1936',
  },
  emerald_trust: {
    id: 'emerald_trust',
    label: { en: 'Emerald Global', ar: 'زمردي عالمي' },
    bgStart: '#052e2b',
    bgEnd: '#065f46',
    accent: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.16)',
    textPrimary: '#f0fdfa',
    textSecondary: '#a7f3d0',
    badgeBg: 'rgba(52, 211, 153, 0.2)',
    badgeText: '#d1fae5',
    ctaBg: '#f0fdfa',
    ctaText: '#052e2b',
  },
  obsidian_gold: {
    id: 'obsidian_gold',
    label: { en: 'Obsidian Gold', ar: 'أسود وذهبي فاخر' },
    bgStart: '#0f172a',
    bgEnd: '#1e293b',
    accent: '#f59e0b',
    accentSoft: 'rgba(245, 158, 11, 0.16)',
    textPrimary: '#fefce8',
    textSecondary: '#cbd5e1',
    badgeBg: 'rgba(245, 158, 11, 0.22)',
    badgeText: '#fef3c7',
    ctaBg: '#f59e0b',
    ctaText: '#0f172a',
  },
  sunset_launch: {
    id: 'sunset_launch',
    label: { en: 'Global Launch', ar: 'إطلاق عالمي جريء' },
    bgStart: '#31102f',
    bgEnd: '#9a3412',
    accent: '#fb923c',
    accentSoft: 'rgba(251, 146, 60, 0.18)',
    textPrimary: '#fff7ed',
    textSecondary: '#fed7aa',
    badgeBg: 'rgba(251, 146, 60, 0.24)',
    badgeText: '#ffedd5',
    ctaBg: '#ffffff',
    ctaText: '#31102f',
  },
  clean_light: {
    id: 'clean_light',
    label: { en: 'Minimal Ivory', ar: 'أبيض تحريري نظيف' },
    bgStart: '#f8fafc',
    bgEnd: '#e2e8f0',
    accent: '#1e40af',
    accentSoft: 'rgba(30, 64, 175, 0.08)',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    badgeBg: '#1e3a8a',
    badgeText: '#ffffff',
    ctaBg: '#0f172a',
    ctaText: '#ffffff',
  },
};

export const ASPECT_RATIO_SPECS: Record<PromoAspectRatio, { label: LocalizedText; width: number; height: number; usage: LocalizedText }> = {
  '16:9': {
    label: { en: '16:9 Landscape', ar: '16:9 أفقي' },
    width: 1280,
    height: 720,
    usage: { en: 'YouTube, Web, X, LinkedIn', ar: 'يوتيوب، ويب، إكس، لينكدإن' },
  },
  '9:16': {
    label: { en: '9:16 Vertical', ar: '9:16 عمودي' },
    width: 720,
    height: 1280,
    usage: { en: 'TikTok, Reels, Shorts, Stories', ar: 'تيك توك، ريلز، شورتس، ستوري' },
  },
  '1:1': {
    label: { en: '1:1 Square', ar: '1:1 مربع' },
    width: 1080,
    height: 1080,
    usage: { en: 'Instagram, Facebook, Telegram', ar: 'إنستغرام، فيسبوك، تيليجرام' },
  },
  '4:5': {
    label: { en: '4:5 Portrait', ar: '4:5 طولي' },
    width: 1080,
    height: 1350,
    usage: { en: 'Instagram & LinkedIn Feed', ar: 'منشورات إنستغرام ولينكدإن' },
  },
};

export interface PromoChannelSpec {
  id: PromoChannelId;
  name: LocalizedText;
  isFreeForever: boolean;
  envKeys: string[];
  setupNote: LocalizedText;
}

export const PROMO_CHANNELS: PromoChannelSpec[] = [
  {
    id: 'seo_rss',
    name: { en: 'Global SEO & Public RSS / JSON Feed', ar: 'محركات البحث وRSS العام (مفتوح ومجاني)' },
    isFreeForever: true,
    envKeys: [],
    setupNote: {
      en: 'Active automatically — feed URLs work with Google, n8n, Make, Zapier & IFTTT free syndication.',
      ar: 'مفعّل تلقائياً ومجاني مدى الحياة — يمكن ربط رابط RSS مع أدوات الأتمتة المجانية ومحركات البحث.',
    },
  },
  {
    id: 'telegram',
    name: { en: 'Telegram Channel Bot (Free API)', ar: 'قناة تيليجرام التلقائية (API مجاني)' },
    isFreeForever: true,
    envKeys: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'],
    setupNote: {
      en: '100% free forever. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server secrets.',
      ar: 'مجاني 100% مدى الحياة. أضف مفاتيح بوت تيليجرام في أسرار الخادم للنشر المباشر.',
    },
  },
  {
    id: 'webhook',
    name: { en: 'Auto-Publish Webhook (n8n / Make / Zapier)', ar: 'ويب هوك النشر الشامل (n8n / Make / Zapier)' },
    isFreeForever: true,
    envKeys: ['PROMO_WEBHOOK_URL'],
    setupNote: {
      en: 'Fans out one campaign to Discord, Reddit, Mastodon, Bluesky, WordPress & more for free.',
      ar: 'يرسل الحملة تلقائياً إلى عشرات المنصات دفعة واحدة عبر رابط Webhook واحد مجاني.',
    },
  },
  {
    id: 'youtube',
    name: { en: 'YouTube Shorts & Video', ar: 'يوتيوب وشورتس' },
    isFreeForever: true,
    envKeys: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_REFRESH_TOKEN'],
    setupNote: {
      en: 'Requires YouTube Data API v3 OAuth channel credentials.',
      ar: 'يتطلب ربط قناة يوتيوب عبر YouTube Data API v3 OAuth.',
    },
  },
  {
    id: 'tiktok',
    name: { en: 'TikTok Content Posting', ar: 'تيك توك' },
    isFreeForever: true,
    envKeys: ['TIKTOK_ACCESS_TOKEN'],
    setupNote: {
      en: 'Requires TikTok developer app review and Content Posting API token.',
      ar: 'يتطلب رمز TikTok Content Posting API المعتمد.',
    },
  },
  {
    id: 'instagram',
    name: { en: 'Instagram Reels & Feed', ar: 'إنستغرام وريلز' },
    isFreeForever: true,
    envKeys: ['META_ACCESS_TOKEN', 'IG_BUSINESS_ACCOUNT_ID'],
    setupNote: {
      en: 'Requires Meta Graph API Business account token.',
      ar: 'يتطلب ربط حساب أعمال إنستغرام عبر Meta Graph API.',
    },
  },
  {
    id: 'facebook',
    name: { en: 'Facebook Pages', ar: 'صفحات فيسبوك' },
    isFreeForever: true,
    envKeys: ['META_PAGE_TOKEN', 'FB_PAGE_ID'],
    setupNote: {
      en: 'Requires Meta Page publishing token.',
      ar: 'يتطلب رمز نشر صفحة فيسبوك من Meta.',
    },
  },
  {
    id: 'x',
    name: { en: 'X (Twitter)', ar: 'إكس (تويتر)' },
    isFreeForever: false,
    envKeys: ['X_API_KEY', 'X_API_SECRET'],
    setupNote: {
      en: 'Requires X developer credentials (rate limits apply on free tier).',
      ar: 'يتطلب مفاتيح X API (الباقة المجانية ذات حد نشر شهري محدود).',
    },
  },
  {
    id: 'linkedin',
    name: { en: 'LinkedIn Company Page', ar: 'صفحة لينكدإن' },
    isFreeForever: true,
    envKeys: ['LINKEDIN_ACCESS_TOKEN'],
    setupNote: {
      en: 'Requires LinkedIn Marketing API OAuth token.',
      ar: 'يتطلب رمز LinkedIn Publishing API.',
    },
  },
  {
    id: 'email',
    name: { en: 'Opt-in Email Subscribers', ar: 'القائمة البريدية بالموافقة' },
    isFreeForever: true,
    envKeys: ['RESEND_API_KEY'],
    setupNote: {
      en: 'Consent-only mailing list; works on Resend/Brevo free tiers with verified SPF/DKIM.',
      ar: 'للمشتركين الموافقين فقط؛ يعمل على الباقات المجانية مثل Brevo أو Resend.',
    },
  },
];

export function buildDefaultScenes(params: {
  headline: string;
  subtitle: string;
  offerText: string;
  ctaText: string;
  isArabic: boolean;
}): PromoVideoScene[] {
  if (params.isArabic) {
    return [
      {
        id: 's1',
        headline: params.headline || 'Morgan AI — منصة الخدمات الرقمية العالمية',
        subline: params.subtitle || 'أكثر من 98 خدمة ومنتج رقمي جاهز للتنفيذ الفوري بـ 24 لغة',
        durationSec: 3,
      },
      {
        id: 's2',
        headline: params.offerText || 'جودة عالية · سرعة فائقة · 20 عملة عالمية',
        subline: 'ترجمة، برمجة، تصميم، تسويق، أتمتة وذكاء اصطناعي في مكان واحد',
        durationSec: 3,
      },
      {
        id: 's3',
        headline: 'حماية مالية كاملة ودعم مباشر بلغة العميل',
        subline: 'سجل تدقيق موثق وحماية متقدمة للحسابات والطلبات',
        durationSec: 3,
      },
      {
        id: 's4',
        headline: params.ctaText || 'ابدأ الآن مع Morgan AI',
        subline: 'خدمات رقمية احترافية للعالم كله',
        durationSec: 3,
      },
    ];
  }
  return [
    {
      id: 's1',
      headline: params.headline || 'Morgan AI — Global Digital Services',
      subline: params.subtitle || '98+ active AI & digital services ready across 24 languages',
      durationSec: 3,
    },
    {
      id: 's2',
      headline: params.offerText || 'Fast Delivery · High Precision · 20 Currencies',
      subline: 'Writing, design, software, SEO, marketing, translation & automation',
      durationSec: 3,
    },
    {
      id: 's3',
      headline: 'Funded-Before-Execution Order Protection',
      subline: 'Verified audit ledger, multi-layer security & 24/7 AI support',
      durationSec: 3,
    },
    {
      id: 's4',
      headline: params.ctaText || 'Launch Your Project Today',
      subline: 'Trusted digital execution for global teams and creators',
      durationSec: 3,
    },
  ];
}

export function escapeXml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildPromoRssXml(params: {
  siteUrl: string;
  title: string;
  description: string;
  items: PromoScheduleRecord[];
}): string {
  const base = params.siteUrl.replace(/\/+$/, '');
  const itemXml = params.items
    .filter((i) => i.status !== 'CANCELLED' && i.channels.includes('seo_rss'))
    .slice(0, 50)
    .map((item) => {
      const tags = item.hashtags.length > 0 ? `\n      ${item.hashtags.map((h) => `<category>${escapeXml(h.replace(/^#/, ''))}</category>`).join('')}` : '';
      const pubDate = new Date(item.scheduledAt || item.createdAt).toUTCString();
      return `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(`${base}/?promo=${encodeURIComponent(item.id)}`)}</link>
      <guid isPermaLink="false">${escapeXml(item.id)}</guid>
      <description>${escapeXml(item.caption)}</description>
      <language>${escapeXml(item.targetLanguage)}</language>
      <pubDate>${escapeXml(pubDate)}</pubDate>${tags}
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(params.title)}</title>
    <link>${escapeXml(base)}</link>
    <description>${escapeXml(params.description)}</description>
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${itemXml}
  </channel>
</rss>`;
}

export function formatTelegramPromoMessage(params: {
  title: string;
  caption: string;
  hashtags: string[];
  siteUrl: string;
}): string {
  const tags = params.hashtags
    .map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '_')}`))
    .slice(0, 8)
    .join(' ');
  const parts = [params.title.trim(), '', params.caption.trim()];
  if (params.siteUrl.trim()) parts.push('', params.siteUrl.trim());
  if (tags) parts.push('', tags);
  return parts.join('\n').slice(0, 3900);
}

export function filterZeroSubscriptionGateways<T extends { monthlyFeeUsd: number | null }>(gateways: T[]): T[] {
  return gateways.filter((g) => g.monthlyFeeUsd === 0);
}
