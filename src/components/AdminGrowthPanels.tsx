import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Download, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, getAuthToken } from '../lib/api';
import { MARKETING_PLATFORMS, SUPPORTED_LOCALES } from '../shared/constants';
import { formatMoney } from '../shared/engine';
import type {
  DailyReportRecord,
  DigitalService,
  MarketingCampaignRecord,
  MarketingPlatform,
} from '../shared/types';
import { StatusText } from './UiHelpers';

export function AdminReportsPanel() {
  const { lang, currency, notify } = useApp();
  const [reports, setReports] = useState<DailyReportRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      const data = await apiRequest<{ reports: DailyReportRecord[] }>('/api/admin/reports/daily');
      setReports(data.reports);
      setSelectedId((prev) => prev || data.reports[0]?.id || null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load reports.', 'error');
    }
  }, [notify]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleGenerate = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ report: DailyReportRecord }>('/api/admin/reports/daily/generate', {
        method: 'POST',
        body: JSON.stringify({ reportDate }),
      });
      setReports((prev) => [res.report, ...prev]);
      setSelectedId(res.report.id);
      notify(lang === 'ar' ? 'تم إنشاء التقرير اليومي.' : 'Daily report generated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to generate report.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (id: string, format: 'md' | 'csv') => {
    const token = getAuthToken();
    const res = await fetch(`/api/admin/reports/daily/${encodeURIComponent(id)}/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      notify('Export failed.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `morgan-ai-report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const active = reports.find((r) => r.id === selectedId) || reports[0];

  return (
    <div className="space-y-6">
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {lang === 'ar' ? 'التقارير اليومية التنفيذية' : 'Daily Executive Reports'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {lang === 'ar'
              ? 'مستندة إلى السجل المالي الفعلي مع تمييز واضح بين الوضع التجريبي والحي.'
              : 'Computed strictly from persisted ledger, orders, and customers with SANDBOX/LIVE labeling.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={reportDate}
            onChange={(e) => setReportDate(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerate}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 disabled:opacity-60 cursor-pointer"
          >
            {busy ? (lang === 'ar' ? 'جار الإنشاء...' : 'Generating...') : lang === 'ar' ? 'إنشاء تقرير اليوم' : 'Generate snapshot'}
          </button>
        </div>
      </div>

      {active ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: lang === 'ar' ? 'إيرادات اليوم' : 'Revenue (day)', val: formatMoney(active.financials.clearedRevenueDayCentsUsd, currency) },
              { label: lang === 'ar' ? 'الهامش الصافي التقديري' : 'Est. net margin', val: formatMoney(active.financials.estimatedNetProfitTotalCentsUsd, currency) },
              { label: lang === 'ar' ? 'إجمالي العملاء' : 'Customers', val: String(active.metrics.customersTotal) },
              { label: lang === 'ar' ? 'الطلبات الممولة' : 'Funded orders', val: String(active.metrics.ordersFundedTotal) },
            ].map((k) => (
              <div key={k.label} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <div className="text-[11px] text-slate-500">{k.label}</div>
                <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">{k.val}</div>
              </div>
            ))}
          </div>

          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold">{active.reportDate}</span>
                <StatusText label={active.paymentMode} tone={active.paymentMode === 'LIVE' ? 'success' : 'warning'} />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleExport(active.id, 'md')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Markdown
                </button>
                <button
                  type="button"
                  onClick={() => handleExport(active.id, 'csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>
            <pre className="p-4 bg-slate-50 dark:bg-slate-950 rounded-lg text-xs whitespace-pre-wrap overflow-x-auto max-h-96 font-mono text-slate-700 dark:text-slate-300">
              {active.summaryMarkdown}
            </pre>
          </div>
        </div>
      ) : (
        <div className="p-6 text-sm text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          {lang === 'ar' ? 'لا توجد تقارير محفوظة بعد. أنشئ أول تقرير يومي.' : 'No reports saved yet. Generate your first daily snapshot.'}
        </div>
      )}
    </div>
  );
}

interface ConnectorRow {
  id: string;
  name: string;
  status: string;
  detail: string;
}

export function AdminMarketingPanel({ catalog }: { catalog: DigitalService[] }) {
  const { lang, notify } = useApp();
  const [campaigns, setCampaigns] = useState<MarketingCampaignRecord[]>([]);
  const [connectors, setConnectors] = useState<ConnectorRow[]>([]);
  const [platform, setPlatform] = useState<MarketingPlatform>('SEO_ARTICLE');
  const [targetLanguage, setTargetLanguage] = useState('Arabic');
  const [targetRegion, setTargetRegion] = useState('Global');
  const [serviceId, setServiceId] = useState('');
  const [objective, setObjective] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const data = await apiRequest<{ campaigns: MarketingCampaignRecord[]; connectors: ConnectorRow[] }>(
        '/api/admin/marketing/campaigns',
      );
      setCampaigns(data.campaigns);
      setConnectors(data.connectors);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load marketing studio.', 'error');
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ campaign: MarketingCampaignRecord }>('/api/admin/marketing/generate', {
        method: 'POST',
        body: JSON.stringify({
          platform,
          targetLanguage,
          targetRegion,
          serviceId: serviceId || undefined,
          objective,
        }),
      });
      setCampaigns((prev) => [res.campaign, ...prev]);
      setObjective('');
      notify(lang === 'ar' ? 'تم توليد مسودة الحملة بنجاح.' : 'Campaign draft generated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Generation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/admin/marketing/campaigns/${id}`, { method: 'DELETE' });
      setCampaigns((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          {lang === 'ar' ? 'جاهزية قنوات التسويق العالمية' : 'Global Channel Connector Readiness'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {connectors.map((c) => (
            <div key={c.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">{c.name}</span>
                <StatusText label={c.status} tone={c.status === 'READY_INTERNAL' ? 'success' : 'warning'} />
              </div>
              <p className="mt-1 text-slate-500">{c.detail}</p>
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleGenerate} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
        <h3 className="text-sm font-semibold">{lang === 'ar' ? 'توليد مسودة حملة بالذكاء الاصطناعي' : 'Generate AI Campaign Draft'}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as MarketingPlatform)}
            className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
          >
            {MARKETING_PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>{p.label[lang]}</option>
            ))}
          </select>
          <select
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.name}>{loc.name}</option>
            ))}
          </select>
          <input
            value={targetRegion}
            onChange={(e) => setTargetRegion(e.target.value)}
            placeholder={lang === 'ar' ? 'المنطقة المستهدفة' : 'Target region'}
            className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
          />
          <select
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
            className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
          >
            <option value="">{lang === 'ar' ? 'المنصة بالكامل' : 'Entire platform'}</option>
            {catalog.filter((s) => s.availability === 'ACTIVE').map((s) => (
              <option key={s.id} value={s.id}>{s.name[lang]}</option>
            ))}
          </select>
        </div>
        <textarea
          required
          minLength={6}
          rows={3}
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          placeholder={lang === 'ar' ? 'اكتب هدف الحملة والجمهور المستهدف...' : 'Describe the honest campaign objective and target audience...'}
          className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
        />
        <button
          type="submit"
          disabled={busy}
          className="px-5 py-2 text-xs font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer disabled:opacity-60"
        >
          {busy ? (lang === 'ar' ? 'جار التوليد...' : 'Generating...') : lang === 'ar' ? 'توليد المسودة' : 'Generate draft'}
        </button>
      </form>

      <div className="space-y-3">
        {campaigns.map((c) => (
          <div key={c.id} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">{c.title}</div>
              <div className="flex items-center gap-2 text-xs">
                <StatusText label={c.externalPublishingStatus} tone="warning" />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(c.content);
                    notify(lang === 'ar' ? 'تم النسخ.' : 'Copied.', 'success');
                  }}
                  className="p-1.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                  aria-label="Copy draft"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(c.id)}
                  className="p-1.5 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 rounded cursor-pointer"
                  aria-label="Delete draft"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <pre className="p-3 bg-slate-50 dark:bg-slate-950 rounded text-xs whitespace-pre-wrap max-h-60 overflow-y-auto font-sans text-slate-700 dark:text-slate-300">
              {c.content}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}
