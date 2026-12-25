import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Play,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, getAuthToken } from '../lib/api';
import { drawAdCreative, drawVideoFrame, renderFreePromoVideo } from '../lib/promoRenderer';
import { SUPPORTED_LOCALES } from '../shared/constants';
import {
  ASPECT_RATIO_SPECS,
  buildDefaultScenes,
  PROMO_CHANNELS,
  PROMO_THEMES,
} from '../shared/promo';
import type {
  DigitalService,
  PromoAspectRatio,
  PromoAssetRecord,
  PromoChannelId,
  PromoScheduleRecord,
  PromoThemeId,
  PromoVideoScene,
} from '../shared/types';
import { StatusText } from './UiHelpers';

type StudioTab = 'designer' | 'video' | 'library' | 'publish';

interface ConnectorRow {
  id: PromoChannelId;
  name: { en: string; ar: string };
  isFreeForever: boolean;
  configured: boolean;
  status: 'READY_LIVE' | 'CONNECTOR_REQUIRED';
  setupNote: { en: string; ar: string };
  envKeys: string[];
}

export function AdminPromoStudio({ catalog }: { catalog: DigitalService[] }) {
  const { lang, notify } = useApp();
  const isAr = lang === 'ar';

  const [tab, setTab] = useState<StudioTab>('designer');
  const [assets, setAssets] = useState<PromoAssetRecord[]>([]);
  const [schedules, setSchedules] = useState<PromoScheduleRecord[]>([]);
  const [connectors, setConnectors] = useState<ConnectorRow[]>([]);
  const [feedUrls, setFeedUrls] = useState<{ rssUrl: string; jsonUrl: string }>({ rssUrl: '', jsonUrl: '' });
  const [aiConfigured, setAiConfigured] = useState(false);

  // Designer state
  const [localeCode, setLocaleCode] = useState<string>(isAr ? 'ar' : 'en');
  const [direction, setDirection] = useState<'rtl' | 'ltr'>(isAr ? 'rtl' : 'ltr');
  const [aspectRatio, setAspectRatio] = useState<PromoAspectRatio>('1:1');
  const [themeId, setThemeId] = useState<PromoThemeId>('royal_blue');
  const [serviceId, setServiceId] = useState('');
  const [badgeText, setBadgeText] = useState(isAr ? 'منصة عالمية متكاملة' : 'GLOBAL AI MARKETPLACE');
  const [headline, setHeadline] = useState(
    isAr ? 'أنجز جميع خدماتك الرقمية مع Morgan AI' : 'Build & Scale Faster with Morgan AI',
  );
  const [subtitle, setSubtitle] = useState(
    isAr
      ? '98+ خدمة ومنتج رقمي جاهز بـ 24 لغة و20 عملة عالمية وحماية كاملة للطلبات.'
      : '98+ active AI & digital services across 24 languages and 20 currencies.',
  );
  const [offerText, setOfferText] = useState(isAr ? 'تنفيذ فوري · جودة احترافية · دعم بلغة العميل' : 'Fast Delivery · High Precision · 24/7 Support');
  const [ctaText, setCtaText] = useState(isAr ? 'اكتشف الخدمات الآن' : 'Explore Marketplace');
  const [footerUrl, setFooterUrl] = useState('morgan-ai.global');
  const [aiObjective, setAiObjective] = useState('');
  const [hashtags, setHashtags] = useState<string[]>(['MorganAI', 'DigitalServices', 'AI', 'Global']);
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const [busyAiCopy, setBusyAiCopy] = useState(false);
  const [busyAiImg, setBusyAiImg] = useState(false);
  const [savingAsset, setSavingAsset] = useState(false);

  // Video Studio state
  const [videoRatio, setVideoRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [includeAudio, setIncludeAudio] = useState(true);
  const [scenes, setScenes] = useState<PromoVideoScene[]>(() =>
    buildDefaultScenes({
      headline,
      subtitle,
      offerText,
      ctaText,
      isArabic: isAr,
    }),
  );
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [renderedVideoUrl, setRenderedVideoUrl] = useState<string | null>(null);
  const [renderedVideoMime, setRenderedVideoMime] = useState<string>('video/webm');
  const [cloudVideoPrompt, setCloudVideoPrompt] = useState('');
  const [busyCloudVideo, setBusyCloudVideo] = useState(false);
  const [cloudVideoNotice, setCloudVideoNotice] = useState<string | null>(null);

  // Global Auto-Publish state
  const [pubTitle, setPubTitle] = useState(headline);
  const [pubCaption, setPubCaption] = useState(subtitle);
  const [pubRegion, setPubRegion] = useState('Global');
  const [pubAssetId, setPubAssetId] = useState('');
  const [pubChannels, setPubChannels] = useState<PromoChannelId[]>(['seo_rss', 'telegram', 'webhook']);
  const [pubScheduledAt, setPubScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [busySchedule, setBusySchedule] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<{
        assets: PromoAssetRecord[];
        schedules: PromoScheduleRecord[];
        connectors: ConnectorRow[];
        feedUrls: { rssUrl: string; jsonUrl: string };
        aiConfigured: boolean;
      }>('/api/admin/promo/overview');
      setAssets(data.assets || []);
      setSchedules(data.schedules || []);
      setConnectors(data.connectors || []);
      setFeedUrls(data.feedUrls || { rssUrl: '', jsonUrl: '' });
      setAiConfigured(Boolean(data.aiConfigured));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load promo studio.', 'error');
    }
  }, [notify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Redraw Ad Designer Canvas
  useEffect(() => {
    if (tab !== 'designer' || !canvasRef.current) return;
    drawAdCreative(canvasRef.current, {
      aspectRatio,
      themeId,
      direction,
      badgeText,
      headline,
      subtitle,
      offerText,
      ctaText,
      footerUrl,
      backgroundImage: bgImage,
    });
  }, [tab, aspectRatio, themeId, direction, badgeText, headline, subtitle, offerText, ctaText, footerUrl, bgImage]);

  // Redraw Video Preview Canvas (frame 0 snapshot)
  useEffect(() => {
    if (tab !== 'video' || !videoPreviewCanvasRef.current) return;
    const spec = ASPECT_RATIO_SPECS[videoRatio];
    const c = videoPreviewCanvasRef.current;
    c.width = Math.round(spec.width * 0.6);
    c.height = Math.round(spec.height * 0.6);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const totalSec = scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec), 0);
    drawVideoFrame(
      ctx,
      c.width,
      c.height,
      {
        aspectRatio: videoRatio,
        themeId,
        direction,
        brandLabel: 'MORGAN AI',
        ctaUrl: footerUrl,
        scenes,
        includeAudio,
        backgroundImage: bgImage,
      },
      0.7,
      totalSec,
    );
  }, [tab, videoRatio, themeId, direction, footerUrl, scenes, includeAudio, bgImage]);

  useEffect(() => {
    return () => {
      if (renderedVideoUrl) URL.revokeObjectURL(renderedVideoUrl);
    };
  }, [renderedVideoUrl]);

  const handleSelectLocale = (code: string) => {
    setLocaleCode(code);
    const found = SUPPORTED_LOCALES.find((l) => l.code === code);
    if (found) setDirection(found.dir === 'rtl' ? 'rtl' : 'ltr');
  };

  const handleSelectService = (id: string) => {
    setServiceId(id);
    const srv = catalog.find((s) => s.id === id);
    if (srv) {
      setHeadline(srv.name[isAr ? 'ar' : 'en']);
      setSubtitle(srv.shortDescription[isAr ? 'ar' : 'en']);
      setPubTitle(srv.name[isAr ? 'ar' : 'en']);
      setPubCaption(srv.description[isAr ? 'ar' : 'en'].slice(0, 260));
    }
  };

  const handleUploadBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setBgImage(img);
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateAiCopy = async () => {
    const objective = aiObjective.trim() || headline.trim();
    if (objective.length < 4) {
      notify(isAr ? 'اكتب فكرة أو هدف الحملة أولاً.' : 'Enter a short campaign idea first.', 'error');
      return;
    }
    setBusyAiCopy(true);
    try {
      const loc = SUPPORTED_LOCALES.find((l) => l.code === localeCode);
      const res = await apiRequest<{
        script: {
          badgeText: string;
          headline: string;
          subtitle: string;
          offerText: string;
          ctaText: string;
          caption: string;
          hashtags: string[];
          scenes: PromoVideoScene[];
        };
      }>('/api/admin/promo/ai-script', {
        method: 'POST',
        body: JSON.stringify({
          languageName: loc?.name || 'Arabic',
          isArabic: direction === 'rtl',
          objective,
          serviceId: serviceId || undefined,
        }),
      });
      const s = res.script;
      setBadgeText(s.badgeText || badgeText);
      setHeadline(s.headline || headline);
      setSubtitle(s.subtitle || subtitle);
      setOfferText(s.offerText || offerText);
      setCtaText(s.ctaText || ctaText);
      setPubTitle(s.headline || pubTitle);
      setPubCaption(s.caption || s.subtitle || pubCaption);
      if (s.hashtags?.length) setHashtags(s.hashtags);
      if (s.scenes?.length) setScenes(s.scenes);
      notify(isAr ? 'تم توليد نصوص الإعلان وسيناريو الفيديو بالذكاء الاصطناعي.' : 'AI ad copy and 4-scene video script generated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI generation failed.', 'error');
    } finally {
      setBusyAiCopy(false);
    }
  };

  const handleGenerateCloudBg = async () => {
    setBusyAiImg(true);
    try {
      const res = await apiRequest<{ dataUrl: string }>('/api/admin/promo/ai-image', {
        method: 'POST',
        body: JSON.stringify({
          prompt: aiObjective.trim() || `${headline} modern abstract global technology backdrop`,
          aspectRatio,
        }),
      });
      const img = new Image();
      img.onload = () => setBgImage(img);
      img.src = res.dataUrl;
      notify(isAr ? 'تم توليد الخلفية بالذكاء الاصطناعي.' : 'Cloud AI background applied.', 'success');
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : isAr
            ? 'يتطلب التوليد السحابي مفتاحاً مدفوعاً — يمكنك استخدام المصمم المجاني أو رفع صورة.'
            : 'Cloud image requires a paid billing key. You can use the free designer themes or upload your own image.',
        'info',
      );
    } finally {
      setBusyAiImg(false);
    }
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `morgan-ai-ad-${aspectRatio.replace(':', 'x')}.png`;
    a.click();
  };

  const handleSaveAsset = async (kind: 'AD_IMAGE' | 'PROMO_VIDEO') => {
    setSavingAsset(true);
    try {
      let thumb: string | undefined;
      const sourceCanvas = kind === 'AD_IMAGE' ? canvasRef.current : videoPreviewCanvasRef.current;
      if (sourceCanvas) {
        const tmp = document.createElement('canvas');
        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
        tmp.width = Math.round(sourceCanvas.width * scale);
        tmp.height = Math.round(sourceCanvas.height * scale);
        const tctx = tmp.getContext('2d');
        if (tctx) {
          tctx.drawImage(sourceCanvas, 0, 0, tmp.width, tmp.height);
          thumb = tmp.toDataURL('image/jpeg', 0.72);
        }
      }
      const res = await apiRequest<{ asset: PromoAssetRecord }>('/api/admin/promo/assets', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          title: headline,
          languageCode: localeCode,
          direction,
          aspectRatio: kind === 'PROMO_VIDEO' ? videoRatio : aspectRatio,
          themeId,
          badgeText,
          headline,
          subtitle,
          offerText,
          ctaText,
          footerUrl,
          serviceId: serviceId || undefined,
          thumbnailDataUrl: thumb,
          scenes: kind === 'PROMO_VIDEO' ? scenes : undefined,
          hashtags,
        }),
      });
      setAssets((prev) => [res.asset, ...prev]);
      setPubAssetId(res.asset.id);
      notify(isAr ? 'تم حفظ الإعلان في المكتبة.' : 'Creative saved to library.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save asset.', 'error');
    } finally {
      setSavingAsset(false);
    }
  };

  const handleRenderFreeVideo = async () => {
    setVideoProgress(0);
    setCloudVideoNotice(null);
    if (renderedVideoUrl) {
      URL.revokeObjectURL(renderedVideoUrl);
      setRenderedVideoUrl(null);
    }
    try {
      const result = await renderFreePromoVideo(
        {
          aspectRatio: videoRatio,
          themeId,
          direction,
          brandLabel: 'MORGAN AI',
          ctaUrl: footerUrl,
          scenes,
          includeAudio,
          backgroundImage: bgImage,
        },
        (pct) => setVideoProgress(pct),
      );
      setRenderedVideoUrl(result.url);
      setRenderedVideoMime(result.mimeType);
      setVideoProgress(null);
      notify(isAr ? 'تم إنشاء الفيديو الترويجي المجاني بنجاح!' : 'Free promo video rendered and ready to download!', 'success');
    } catch (err) {
      setVideoProgress(null);
      notify(err instanceof Error ? err.message : 'Video rendering failed.', 'error');
    }
  };

  const handleRenderCloudVideo = async () => {
    const prompt = cloudVideoPrompt.trim() || `${headline}. ${subtitle}. Clean modern global technology commercial, smooth cinematic motion.`;
    setBusyCloudVideo(true);
    setCloudVideoNotice(null);
    try {
      const token = getAuthToken();
      const resp = await fetch('/api/admin/promo/ai-video', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          prompt,
          aspectRatio: videoRatio === '9:16' ? '9:16' : '16:9',
          durationSec: 6,
        }),
      });
      if (!resp.ok) {
        const payload = await resp.json().catch(() => ({ error: 'Cloud video requires a paid billing key.' }));
        setCloudVideoNotice(
          isAr
            ? `الفيديو السحابي (Omni Flash) يتطلب مفتاح Gemini مدفوعاً ومفعّل عليه الفوترة. يمكنك حالياً إنشاء وتحميل الفيديو الترويجي مجاناً من الزر الأخضر أعلاه دون أي اشتراك.`
            : payload.error || 'Cloud Omni Flash video requires a billing-enabled Gemini API key. Use the free built-in Motion Video Studio above.',
        );
        return;
      }
      const blob = await resp.blob();
      if (renderedVideoUrl) URL.revokeObjectURL(renderedVideoUrl);
      const url = URL.createObjectURL(blob);
      setRenderedVideoUrl(url);
      setRenderedVideoMime(blob.type || 'video/mp4');
      notify(isAr ? 'تم إنشاء الفيديو السحابي عبر Omni Flash.' : 'Cloud Omni Flash video generated.', 'success');
    } catch (err) {
      setCloudVideoNotice(err instanceof Error ? err.message : 'Cloud video request failed.');
    } finally {
      setBusyCloudVideo(false);
    }
  };

  const handleToggleChannel = (id: PromoChannelId) => {
    setPubChannels((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pubChannels.length === 0) {
      notify(isAr ? 'اختر منصة واحدة على الأقل.' : 'Select at least one publishing channel.', 'error');
      return;
    }
    setBusySchedule(true);
    try {
      const res = await apiRequest<{ schedule: PromoScheduleRecord }>('/api/admin/promo/schedules', {
        method: 'POST',
        body: JSON.stringify({
          assetId: pubAssetId || undefined,
          title: pubTitle,
          caption: pubCaption,
          hashtags,
          targetLanguage: localeCode,
          targetRegion: pubRegion,
          channels: pubChannels,
          scheduledAt: pubScheduledAt ? new Date(pubScheduledAt).toISOString() : new Date().toISOString(),
        }),
      });
      setSchedules((prev) => [res.schedule, ...prev]);
      notify(isAr ? 'تمت جدولة الحملة العالمية بنجاح.' : 'Global promo campaign scheduled.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Schedule creation failed.', 'error');
    } finally {
      setBusySchedule(false);
    }
  };

  const handlePublishNow = async (id: string) => {
    setPublishingId(id);
    try {
      const res = await apiRequest<{ schedule: PromoScheduleRecord }>(`/api/admin/promo/schedules/${id}/publish`, {
        method: 'POST',
      });
      setSchedules((prev) => prev.map((s) => (s.id === id ? res.schedule : s)));
      notify(
        res.schedule.status === 'PUBLISHED_LIVE'
          ? isAr ? 'تم النشر الحي على القنوات المتصلة!' : 'Published live to connected channels!'
          : isAr ? 'تم التحديث — راجع حالة كل قناة بالأسفل.' : 'Updated — inspect per-channel delivery status below.',
        'info',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setPublishingId(null);
    }
  };

  const handleDeleteAsset = async (id: string) => {
    await apiRequest(`/api/admin/promo/assets/${id}`, { method: 'DELETE' });
    setAssets((prev) => prev.filter((a) => a.id !== id));
  };

  const handleDeleteSchedule = async (id: string) => {
    await apiRequest(`/api/admin/promo/schedules/${id}`, { method: 'DELETE' });
    setSchedules((prev) => prev.filter((s) => s.id !== id));
  };

  const loadAssetIntoEditor = (a: PromoAssetRecord) => {
    setLocaleCode(a.languageCode);
    setDirection(a.direction);
    setAspectRatio(a.aspectRatio);
    setThemeId(a.themeId);
    setBadgeText(a.badgeText);
    setHeadline(a.headline);
    setSubtitle(a.subtitle);
    setOfferText(a.offerText);
    setCtaText(a.ctaText);
    setFooterUrl(a.footerUrl);
    if (a.hashtags?.length) setHashtags(a.hashtags);
    if (a.scenes?.length) {
      setScenes(a.scenes);
      setVideoRatio(a.aspectRatio === '4:5' ? '1:1' : a.aspectRatio);
      setTab('video');
    } else {
      setTab('designer');
    }
  };

  const updateScene = (idx: number, field: keyof PromoVideoScene, value: string | number) => {
    setScenes((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: value } : s)));
  };

  const totalVideoSec = scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec), 0);

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <span>{isAr ? 'استوديو الترويج وتصميم الإعلانات والفيديو AI' : 'Global Promo, Ad & AI Video Studio'}</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {isAr
              ? 'صمم إعلاناتك وأنشئ فيديوهات ترويجية مجانية بالكامل (بدون اشتراكات) وانشرها عبر خلاصة RSS العامة وبوت تيليجرام وويب هوك الأتمتة لكل العالم.'
              : 'Design ads and render promo videos 100% free in-browser, then distribute worldwide via public RSS/JSON feeds, free Telegram Bot API, and automation webhooks.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <StatusText label={isAr ? 'المصمم والفيديو المدمج: مجاني' : 'Built-in Designer & Video: FREE'} tone="success" />
          <StatusText label={aiConfigured ? (isAr ? 'كاتب AI متصل' : 'AI Script Writer: READY') : 'AI Script: UNCONFIGURED'} tone={aiConfigured ? 'success' : 'warning'} />
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'designer' as const, icon: ImageIcon, label: isAr ? 'مصمم الإعلانات' : 'Ad Designer' },
          { id: 'video' as const, icon: Film, label: isAr ? 'استوديو الفيديو الترويجي' : 'Promo Video Studio' },
          { id: 'library' as const, icon: Layers, label: `${isAr ? 'المكتبة' : 'Library'} (${assets.length})` },
          { id: 'publish' as const, icon: Globe, label: `${isAr ? 'النشر التلقائي العالمي' : 'Global Auto-Publish'} (${schedules.length})` },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-blue-800 text-white dark:bg-blue-600'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: AD DESIGNER */}
      {tab === 'designer' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="xl:col-span-5 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4 text-xs">
            <div className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <label className="font-semibold text-slate-800 dark:text-slate-200 block">
                {isAr ? 'توليد نصوص الإعلان وسيناريو الفيديو بالذكاء الاصطناعي' : 'AI Copywriter & Storyboard Helper'}
              </label>
              <div className="flex gap-2">
                <input
                  value={aiObjective}
                  onChange={(e) => setAiObjective(e.target.value)}
                  placeholder={isAr ? 'مثال: إعلان إطلاق خدمات تصميم المتاجر والترجمة...' : 'e.g. Launch ad for AI web dev & translation services'}
                  className="flex-1 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                />
                <button
                  type="button"
                  disabled={busyAiCopy}
                  onClick={handleGenerateAiCopy}
                  className="px-3 py-2 bg-slate-900 dark:bg-blue-600 text-white font-semibold rounded-md whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {busyAiCopy ? '...' : isAr ? 'توليد AI' : 'Generate AI'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'اللغة (24 لغة)' : 'Language (24)'}</label>
                <select
                  value={localeCode}
                  onChange={(e) => handleSelectLocale(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                >
                  {SUPPORTED_LOCALES.map((l) => (
                    <option key={l.code} value={l.code}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'المقاس' : 'Aspect Ratio'}</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as PromoAspectRatio)}
                  className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                >
                  {(Object.keys(ASPECT_RATIO_SPECS) as PromoAspectRatio[]).map((r) => (
                    <option key={r} value={r}>{ASPECT_RATIO_SPECS[r].label[lang]}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-slate-500 block mb-1">{isAr ? 'ترويج خدمة معينة أو المنصة بالكامل' : 'Promote Service or Full Platform'}</label>
              <select
                value={serviceId}
                onChange={(e) => handleSelectService(e.target.value)}
                className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
              >
                <option value="">{isAr ? 'منصة Morgan AI بالكامل' : 'Entire Morgan AI Platform'}</option>
                {catalog.filter((s) => s.availability === 'ACTIVE').slice(0, 60).map((s) => (
                  <option key={s.id} value={s.id}>{s.name[lang]}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-500 block mb-1.5">{isAr ? 'الهوية اللونية' : 'Visual Theme'}</label>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(PROMO_THEMES) as PromoThemeId[]).map((id) => {
                  const t = PROMO_THEMES[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setThemeId(id)}
                      className={`px-2.5 py-1.5 rounded-md border flex items-center gap-1.5 cursor-pointer ${
                        themeId === id
                          ? 'border-blue-700 ring-1 ring-blue-700 bg-blue-50/50 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="w-3 h-3 rounded-full border border-white/30" style={{ background: t.bgEnd }} />
                      <span>{t.label[lang]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'الشارة العلوية' : 'Badge Label'}</label>
                <input value={badgeText} onChange={(e) => setBadgeText(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'العنوان الرئيسي' : 'Headline'}</label>
                <input value={headline} onChange={(e) => setHeadline(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'الوصف المختصر' : 'Subtitle'}</label>
                <textarea rows={2} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-500 block mb-1">{isAr ? 'شريط الميزة' : 'Offer Highlight'}</label>
                  <input value={offerText} onChange={(e) => setOfferText(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label className="text-slate-500 block mb-1">{isAr ? 'زر الدعوة (CTA)' : 'CTA Button'}</label>
                  <input value={ctaText} onChange={(e) => setCtaText(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
                </div>
              </div>
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'رابط المنصة' : 'Footer URL'}</label>
                <input dir="ltr" value={footerUrl} onChange={(e) => setFooterUrl(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-mono" />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="w-3.5 h-3.5" />
                <span>{isAr ? 'رفع خلفية' : 'Upload BG'}</span>
                <input type="file" accept="image/*" onChange={handleUploadBg} className="hidden" />
              </label>
              <button
                type="button"
                disabled={busyAiImg}
                onClick={handleGenerateCloudBg}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{busyAiImg ? '...' : isAr ? 'خلفية AI (يتطلب مفتاح مدفوع)' : 'Cloud AI BG (paid key)'}</span>
              </button>
              {bgImage && (
                <button type="button" onClick={() => setBgImage(null)} className="px-2.5 py-1.5 text-red-700 dark:text-red-400 cursor-pointer">
                  {isAr ? 'إزالة الخلفية' : 'Clear BG'}
                </button>
              )}
            </div>
          </div>

          {/* Live Canvas Preview */}
          <div className="xl:col-span-7 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {ASPECT_RATIO_SPECS[aspectRatio].width} × {ASPECT_RATIO_SPECS[aspectRatio].height} px · {ASPECT_RATIO_SPECS[aspectRatio].usage[lang]}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحميل PNG' : 'Download PNG'}</span>
                </button>
                <button
                  type="button"
                  disabled={savingAsset}
                  onClick={() => handleSaveAsset('AD_IMAGE')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer hover:bg-blue-900 disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{savingAsset ? '...' : isAr ? 'حفظ في المكتبة' : 'Save to library'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScenes(buildDefaultScenes({ headline, subtitle, offerText, ctaText, isArabic: direction === 'rtl' }));
                    setTab('video');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-md cursor-pointer hover:bg-emerald-800"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحويل إلى فيديو' : 'Make video'}</span>
                </button>
              </div>
            </div>
            <div className="bg-slate-100 dark:bg-slate-950 rounded-lg p-4 flex items-center justify-center min-h-[360px]">
              <canvas
                ref={canvasRef}
                data-testid="promo-ad-canvas"
                className="max-w-full max-h-[540px] rounded-lg shadow-sm border border-slate-200 dark:border-slate-800"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROMO VIDEO STUDIO */}
      {tab === 'video' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-5 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{isAr ? 'مشاهد الفيديو الترويجي' : 'Promo Video Storyboard'}</h3>
              <span className="font-mono text-slate-500">{totalVideoSec}s</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'أبعاد الفيديو' : 'Video Format'}</label>
                <select
                  value={videoRatio}
                  onChange={(e) => setVideoRatio(e.target.value as '16:9' | '9:16' | '1:1')}
                  className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                >
                  <option value="16:9">{isAr ? '16:9 يوتيوب / ويب' : '16:9 YouTube / Web'}</option>
                  <option value="9:16">{isAr ? '9:16 تيك توك / ريلز' : '9:16 TikTok / Reels'}</option>
                  <option value="1:1">{isAr ? '1:1 إنستغرام / تيليجرام' : '1:1 Square Social'}</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={includeAudio} onChange={(e) => setIncludeAudio(e.target.checked)} />
                  <span>{isAr ? 'موسيقى خلفية مجانية هادئة' : 'Include free ambient audio'}</span>
                </label>
              </div>
            </div>

            <div className="space-y-3">
              {scenes.map((sc, idx) => (
                <div key={sc.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-blue-800 dark:text-blue-400">
                      {isAr ? `المشهد ${idx + 1}` : `Scene ${idx + 1}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500">{isAr ? 'المدة:' : 'Sec:'}</span>
                      <input
                        type="number"
                        min={2}
                        max={6}
                        value={sc.durationSec}
                        onChange={(e) => updateScene(idx, 'durationSec', Math.max(2, Math.min(6, Number(e.target.value) || 3)))}
                        className="w-14 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                      />
                    </div>
                  </div>
                  <input
                    value={sc.headline}
                    onChange={(e) => updateScene(idx, 'headline', e.target.value)}
                    placeholder={isAr ? 'عنوان المشهد' : 'Scene headline'}
                    className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                  <input
                    value={sc.subline}
                    onChange={(e) => updateScene(idx, 'subline', e.target.value)}
                    placeholder={isAr ? 'النص الفرعي للمشهد' : 'Scene subline'}
                    className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={videoProgress !== null}
                onClick={handleRenderFreeVideo}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {videoProgress !== null
                    ? `${isAr ? 'جارٍ التصيير المجاني...' : 'Rendering free video...'} ${videoProgress}%`
                    : isAr ? 'إنشاء فيديو ترويجي مجاني (WebM)' : 'Render Free Promo Video (WebM)'}
                </span>
              </button>
              <button
                type="button"
                disabled={savingAsset}
                onClick={() => handleSaveAsset('PROMO_VIDEO')}
                className="px-3.5 py-2.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
              >
                {isAr ? 'حفظ المشروع' : 'Save'}
              </button>
            </div>

            {/* Optional Cloud AI Video (honest billing notice) */}
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                {isAr ? 'خيار إضافي: توليد فيديو سينمائي عبر Gemini Omni Flash' : 'Optional: Cloud AI Video (Gemini Omni Flash)'}
              </div>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'يعمل الفيديو المدمج أعلاه مجاناً مدى الحياة بدون أي مفتاح مدفوع. للتوليد السحابي السينمائي، يلزم تفعيل الفوترة على مفتاح GEMINI_API_KEY في الإعدادات.'
                  : 'The built-in renderer above is 100% free forever. Cloud Omni Flash requires a billing-enabled Gemini API key in Settings > Secrets.'}
              </p>
              <textarea
                rows={2}
                value={cloudVideoPrompt}
                onChange={(e) => setCloudVideoPrompt(e.target.value)}
                placeholder={isAr ? 'وصف المشهد السينمائي بالذكاء الاصطناعي...' : 'Describe cinematic scene prompt...'}
                className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900"
              />
              <button
                type="button"
                disabled={busyCloudVideo}
                onClick={handleRenderCloudVideo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 dark:bg-blue-600 text-white rounded-md cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{busyCloudVideo ? (isAr ? 'جارٍ الاتصال...' : 'Generating...') : isAr ? 'محاولة التوليد السحابي' : 'Try Omni Flash'}</span>
              </button>
              {cloudVideoNotice && (
                <div className="p-2.5 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-[11px]">
                  {cloudVideoNotice}
                </div>
              )}
            </div>
          </div>

          <div className="xl:col-span-7 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {renderedVideoUrl
                  ? isAr ? 'الفيديو الترويجي جاهز للمعاينة والتحميل' : 'Rendered video ready for preview & download'
                  : isAr ? 'معاينة أول إطار من الفيديو' : 'Video frame preview'}
              </span>
              {renderedVideoUrl && (
                <a
                  href={renderedVideoUrl}
                  download={renderedVideoMime.includes('mp4') ? 'morgan-ai-promo.mp4' : 'morgan-ai-promo.webm'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحميل الفيديو' : 'Download video'}</span>
                </a>
              )}
            </div>

            {videoProgress !== null && (
              <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-600 transition-all" style={{ width: `${videoProgress}%` }} />
              </div>
            )}

            <div className="bg-slate-100 dark:bg-slate-950 rounded-lg p-4 flex items-center justify-center min-h-[340px]">
              {renderedVideoUrl ? (
                <video
                  src={renderedVideoUrl}
                  controls
                  className="max-w-full max-h-[500px] rounded-lg border border-slate-200 dark:border-slate-800"
                />
              ) : (
                <canvas
                  ref={videoPreviewCanvasRef}
                  data-testid="promo-video-canvas"
                  className="max-w-full max-h-[500px] rounded-lg border border-slate-200 dark:border-slate-800"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LIBRARY */}
      {tab === 'library' && (
        <div className="space-y-4">
          {assets.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              {isAr ? 'لا توجد إعلانات أو مشاريع فيديو محفوظة بعد. ابدأ بتصميم أول إعلان!' : 'No saved ad creatives or video projects yet. Design your first ad to save it here.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {assets.map((a) => (
                <div key={a.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
                  {a.thumbnailDataUrl ? (
                    <img src={a.thumbnailDataUrl} alt={a.title} className="w-full h-44 object-cover bg-slate-100 dark:bg-slate-950" />
                  ) : (
                    <div className="w-full h-44 bg-slate-100 dark:bg-slate-950 flex items-center justify-center text-slate-400">
                      {a.kind === 'PROMO_VIDEO' ? <Film className="w-8 h-8" /> : <ImageIcon className="w-8 h-8" />}
                    </div>
                  )}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <StatusText label={a.kind === 'PROMO_VIDEO' ? 'VIDEO' : 'AD IMAGE'} tone="neutral" />
                        <span className="font-mono text-slate-500">{a.aspectRatio} · {a.languageCode}</span>
                      </div>
                      <div className="font-semibold text-sm text-slate-900 dark:text-white line-clamp-1">{a.title}</div>
                      <div className="text-slate-500 line-clamp-2 mt-0.5">{a.subtitle}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => loadAssetIntoEditor(a)}
                        className="flex-1 py-1.5 px-2.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer font-medium"
                      >
                        {isAr ? 'تعديل' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPubAssetId(a.id);
                          setPubTitle(a.headline);
                          setPubCaption(`${a.subtitle}\n${a.offerText}`.trim());
                          setTab('publish');
                        }}
                        className="flex-1 py-1.5 px-2.5 bg-blue-800 dark:bg-blue-600 text-white rounded cursor-pointer font-medium"
                      >
                        {isAr ? 'نشر عالمي' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(a.id)}
                        aria-label={`Delete ${a.title}`}
                        className="p-1.5 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: GLOBAL AUTO-PUBLISH HUB */}
      {tab === 'publish' && (
        <div className="space-y-6">
          {/* Free Syndication Feed URLs */}
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{isAr ? 'روابط النشر والأتمتة العالمية المجانية (مفعّلة الآن 100%)' : 'Free Live Global Syndication Feeds (Active Now)'}</span>
              </h3>
              <StatusText label={isAr ? '0$ مدى الحياة' : '$0 FOREVER'} tone="success" />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isAr
                ? 'اربط رابط RSS العام بأي أداة أتمتة مجانية مثل n8n أو IFTTT أو Zapier ليتم النشر التلقائي في كل منصات العالم فور جدولة أي حملة.'
                : 'Connect the public RSS/JSON feed to free automation tools (n8n, IFTTT, Make, Zapier) to fan out every approved campaign globally.'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {[
                { label: 'Public RSS 2.0 Feed', url: feedUrls.rssUrl },
                { label: 'Public JSON Promo Feed', url: feedUrls.jsonUrl },
              ].map((item) => (
                <div key={item.label} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500">{item.label}</div>
                    <div dir="ltr" className="font-mono text-[11px] truncate text-slate-800 dark:text-slate-200">{item.url}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(item.url);
                      notify(isAr ? 'تم نسخ الرابط.' : 'Feed URL copied.', 'success');
                    }}
                    aria-label={`Copy ${item.label}`}
                    className="p-1.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Schedule Form */}
          <form onSubmit={handleCreateSchedule} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4 text-xs">
            <h3 className="text-sm font-semibold">{isAr ? 'جدولة حملة ونشرها في جميع أنحاء العالم' : 'Schedule Global Campaign Distribution'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'العنوان' : 'Campaign Title'}</label>
                <input required value={pubTitle} onChange={(e) => setPubTitle(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'المنطقة المستهدفة' : 'Target Region'}</label>
                <input value={pubRegion} onChange={(e) => setPubRegion(e.target.value)} placeholder="Global / MENA / Europe / US" className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'وقت النشر' : 'Scheduled At'}</label>
                <input type="datetime-local" value={pubScheduledAt} onChange={(e) => setPubScheduledAt(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="text-slate-500 block mb-1">{isAr ? 'التصميم المرفق' : 'Linked Creative'}</label>
                <select value={pubAssetId} onChange={(e) => setPubAssetId(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950">
                  <option value="">{isAr ? 'بدون مرفق' : 'None'}</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>{a.title} ({a.kind === 'PROMO_VIDEO' ? 'Video' : 'Ad'})</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-slate-500 block mb-1">{isAr ? 'نص المنشور الترويجي' : 'Post Caption'}</label>
              <textarea required minLength={6} rows={3} value={pubCaption} onChange={(e) => setPubCaption(e.target.value)} className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
            </div>

            <div>
              <div className="text-slate-500 mb-2">{isAr ? 'اختر القنوات العالمية للنشر:' : 'Select Global Channels:'}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(connectors.length > 0 ? connectors : PROMO_CHANNELS.map((c) => ({ ...c, configured: c.id === 'seo_rss', status: c.id === 'seo_rss' ? 'READY_LIVE' as const : 'CONNECTOR_REQUIRED' as const }))).map((c) => (
                  <label
                    key={c.id}
                    className={`p-2.5 rounded-lg border flex items-start gap-2 cursor-pointer ${
                      pubChannels.includes(c.id)
                        ? 'border-blue-700 bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={pubChannels.includes(c.id)}
                      onChange={() => handleToggleChannel(c.id)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{c.name[lang]}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <StatusText label={c.status === 'READY_LIVE' ? 'READY LIVE' : 'CONNECTOR REQUIRED'} tone={c.status === 'READY_LIVE' ? 'success' : 'warning'} />
                        {c.isFreeForever && <span className="text-emerald-700 dark:text-emerald-400 font-semibold">{isAr ? 'مجاني' : 'Free API'}</span>}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busySchedule}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{busySchedule ? '...' : isAr ? 'حفظ وجدولة الحملة' : 'Schedule global campaign'}</span>
            </button>
          </form>

          {/* Scheduled Campaigns Queue */}
          <div className="space-y-3">
            {schedules.map((s) => (
              <div key={s.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">{s.title}</div>
                    <div className="text-slate-500 mt-0.5">{s.targetRegion} · {s.targetLanguage} · {s.channels.join(', ')}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusText
                      label={s.status}
                      tone={s.status === 'PUBLISHED_LIVE' ? 'success' : s.status === 'FAILED' ? 'danger' : 'warning'}
                    />
                    <button
                      type="button"
                      disabled={publishingId === s.id}
                      onClick={() => handlePublishNow(s.id)}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded cursor-pointer disabled:opacity-60"
                    >
                      {publishingId === s.id ? '...' : isAr ? 'نشر الآن' : 'Publish now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSchedule(s.id)}
                      aria-label={`Delete ${s.title}`}
                      className="p-1.5 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{s.caption}</p>
                {s.deliveries.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-1.5">
                    {s.deliveries.map((d) => (
                      <div key={`${s.id}-${d.channel}`} className="flex items-center justify-between gap-2 p-2 rounded bg-slate-50 dark:bg-slate-950">
                        <span className="font-mono font-semibold">{d.channel}</span>
                        <span className="truncate text-slate-500 flex-1 mx-2">{d.detail}</span>
                        <StatusText label={d.status} tone={d.status === 'PUBLISHED' ? 'success' : d.status === 'FAILED' ? 'danger' : 'warning'} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
