import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Copy,
  Globe,
  Play,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { SUPPORTED_LOCALES } from '../shared/constants';
import { formatMoney } from '../shared/engine';
import { ROBOT_ALLOWED_TOOLS, ROBOT_DEPARTMENTS } from '../shared/workforce';
import type {
  CustomRobotRecord,
  EvolutionProposalRecord,
  RobotDepartment,
  RobotMissionRecord,
} from '../shared/types';
import { StatusText } from './UiHelpers';

type WorkforceTab = 'robots' | 'evolve' | 'seo';

interface OverviewPayload {
  robots: CustomRobotRecord[];
  missions: RobotMissionRecord[];
  proposals: EvolutionProposalRecord[];
  stats: {
    activeServices: number;
    totalServices: number;
    categories: number;
    totalRobots: number;
    customRobots: number;
    missionsCompleted: number;
  };
  seoUrls: {
    sitemapUrl: string;
    robotsUrl: string;
    rssUrl: string;
    jsonFeedUrl: string;
  };
}

export function AdminWorkforceStudio() {
  const { lang, currency, notify, refreshCatalog } = useApp();
  const isAr = lang === 'ar';

  const [tab, setTab] = useState<WorkforceTab>('robots');
  const [data, setData] = useState<OverviewPayload | null>(null);

  // Robot builder form
  const [name, setName] = useState('');
  const [department, setDepartment] = useState<RobotDepartment>('MARKETING');
  const [roleTitle, setRoleTitle] = useState('');
  const [personaPrompt, setPersonaPrompt] = useState('');
  const [primaryLanguage, setPrimaryLanguage] = useState(isAr ? 'العربية (Arabic)' : 'English');
  const [allowedTools, setAllowedTools] = useState<string[]>(['catalog.read', 'promo.draft', 'seo.draft']);
  const [maxSpendCentsPerRun, setMaxSpendCentsPerRun] = useState(40);
  const [creating, setCreating] = useState(false);

  // Run mission state
  const [selectedRobotId, setSelectedRobotId] = useState<string | null>(null);
  const [missionPrompt, setMissionPrompt] = useState('');
  const [missionLang, setMissionLang] = useState(isAr ? 'العربية (Arabic)' : 'English');
  const [runningMission, setRunningMission] = useState(false);

  // Evolution Architect state
  const [focusArea, setFocusArea] = useState(
    isAr
      ? 'إضافة خدمات عالية الطلب عالمياً وزيادة الظهور في محركات البحث وتحسين معدل التحويل'
      : 'High-demand new services, global SEO indexing, and conversion optimization',
  );
  const [evolveLang, setEvolveLang] = useState(isAr ? 'العربية (Arabic)' : 'English');
  const [evolving, setEvolving] = useState(false);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiRequest<OverviewPayload>('/api/admin/workforce/overview');
      setData(res);
      setSelectedRobotId((prev) => prev || res.robots[0]?.id || null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load AI workforce.', 'error');
    }
  }, [notify]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSelectDept = (next: RobotDepartment) => {
    setDepartment(next);
    const spec = ROBOT_DEPARTMENTS.find((d) => d.id === next);
    if (spec) {
      setAllowedTools(spec.defaultTools);
      if (!personaPrompt.trim()) setPersonaPrompt(spec.defaultPersona[lang]);
    }
  };

  const toggleTool = (id: string) => {
    setAllowedTools((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  };

  const handleCreateRobot = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await apiRequest<{ robot: CustomRobotRecord }>('/api/admin/workforce/robots', {
        method: 'POST',
        body: JSON.stringify({
          name,
          department,
          roleTitle: roleTitle || undefined,
          personaPrompt: personaPrompt || undefined,
          primaryLanguage,
          allowedTools,
          maxSpendCentsPerRun,
          requiresHumanApproval: true,
        }),
      });
      setName('');
      setRoleTitle('');
      setPersonaPrompt('');
      setSelectedRobotId(res.robot.id);
      await loadOverview();
      notify(isAr ? `تم تعيين الروبوت "${res.robot.name}" بنجاح.` : `AI employee "${res.robot.name}" created.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create robot.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleBootstrapTeam = async () => {
    try {
      const res = await apiRequest<{ created: CustomRobotRecord[] }>('/api/admin/workforce/robots/bootstrap', {
        method: 'POST',
      });
      await loadOverview();
      notify(
        isAr
          ? `تم تجهيز الفريق التنفيذي (${res.created.length} روبوتات جديدة).`
          : `Bootstrapped executive AI team (${res.created.length} new robots).`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Bootstrap failed.', 'error');
    }
  };

  const handleToggleRobot = async (r: CustomRobotRecord) => {
    await apiRequest(`/api/admin/workforce/robots/${r.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !r.enabled }),
    });
    loadOverview();
  };

  const handleDeleteRobot = async (id: string) => {
    await apiRequest(`/api/admin/workforce/robots/${id}`, { method: 'DELETE' });
    if (selectedRobotId === id) setSelectedRobotId(null);
    loadOverview();
  };

  const handleRunMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRobotId) {
      notify(isAr ? 'اختر روبوتاً موظفاً أولاً.' : 'Select an AI employee robot first.', 'error');
      return;
    }
    setRunningMission(true);
    try {
      await apiRequest<{ mission: RobotMissionRecord }>(`/api/admin/workforce/robots/${selectedRobotId}/run`, {
        method: 'POST',
        body: JSON.stringify({
          taskPrompt: missionPrompt,
          outputLanguage: missionLang,
        }),
      });
      setMissionPrompt('');
      await loadOverview();
      notify(isAr ? 'أنجز الروبوت المهمة وحفظ المخرج بالأسفل.' : 'Robot completed mission and logged deliverable.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mission failed.', 'error');
    } finally {
      setRunningMission(false);
    }
  };

  const handleEvolve = async () => {
    setEvolving(true);
    try {
      await apiRequest<{ proposals: EvolutionProposalRecord[] }>('/api/admin/workforce/evolve', {
        method: 'POST',
        body: JSON.stringify({ focusArea, languageName: evolveLang }),
      });
      await loadOverview();
      notify(isAr ? 'تم توليد مقترحات تطوير المنصة بنجاح.' : 'AI Architect generated new evolution proposals.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Evolution run failed.', 'error');
    } finally {
      setEvolving(false);
    }
  };

  const handleApplyProposalDraft = async (id: string) => {
    try {
      await apiRequest(`/api/admin/workforce/proposals/${id}/apply-draft`, { method: 'POST' });
      await loadOverview();
      await refreshCatalog();
      notify(
        isAr
          ? 'تمت إضافة المقترح كمسودة خدمة (DRAFT) لمراجعتها قبل التفعيل.'
          : 'Added proposal as a DRAFT service in catalog for review before activation.',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to apply proposal.', 'error');
    }
  };

  if (!data) {
    return <div className="text-sm text-slate-500">{isAr ? 'جارٍ تحميل استوديو فريق الذكاء الاصطناعي...' : 'Loading AI workforce studio...'}</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header & KPI Strip */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bot className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <span>{isAr ? 'فريق موظفي الذكاء الاصطناعي ومختبر التطوير الذاتي' : 'AI Employee Robot Studio & Platform Evolution'}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {isAr
                ? `صمّم روبوتات موظفين بذكاء اصطناعي يعملون بـ ${SUPPORTED_LOCALES.length} لغة عالمية مع صلاحيات آمنة ومحددة، وفعّل مختبر التطوير الذاتي لاقتراح خدمات وميزات جديدة باستمرار.`
                : `Design least-privilege AI employee robots operating in ${SUPPORTED_LOCALES.length} world languages, execute live missions, and evolve the catalog with AI proposals.`}
            </p>
          </div>
          <button
            type="button"
            onClick={handleBootstrapTeam}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'تجهيز الفريق التنفيذي (4 روبوتات)' : 'Hire Default Team (4 Robots)'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { label: isAr ? 'لغات العالم المدعومة (AI)' : 'Global AI Languages', val: String(SUPPORTED_LOCALES.length) },
            { label: isAr ? 'إجمالي الوكلاء والروبوتات' : 'Total AI Staff', val: String(data.stats.totalRobots) },
            { label: isAr ? 'مهام منجزة' : 'Missions Completed', val: String(data.stats.missionsCompleted) },
            { label: isAr ? 'خدمات مفهرسة لمحركات البحث' : 'Active SEO Services', val: String(data.stats.activeServices) },
          ].map((k) => (
            <div key={k.label} className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">{k.label}</div>
              <div className="mt-1 font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white">{k.val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'robots' as const, icon: Bot, label: `${isAr ? 'الروبوتات الموظفون' : 'AI Employee Robots'} (${data.robots.length})` },
          { id: 'evolve' as const, icon: Rocket, label: `${isAr ? 'مختبر تطوير المنصة AI' : 'AI Evolution Lab'} (${data.proposals.length})` },
          { id: 'seo' as const, icon: Search, label: isAr ? 'محركات البحث وSitemap (70 لغة)' : 'SEO & Search Indexing' },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                tab === t.id
                  ? 'bg-blue-800 text-white dark:bg-blue-600'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CUSTOM AI ROBOTS */}
      {tab === 'robots' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Create Robot Form */}
          <form onSubmit={handleCreateRobot} className="xl:col-span-5 p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs">
            <h3 className="text-sm font-semibold">{isAr ? 'تصميم وإنشاء روبوت موظف جديد' : 'Design New AI Employee Robot'}</h3>
            <input
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isAr ? 'اسم الروبوت (مثال: خالد - مدير المبيعات)' : 'Robot name (e.g. Atlas — Growth Lead)'}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={department}
                onChange={(e) => handleSelectDept(e.target.value as RobotDepartment)}
                className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
              >
                {ROBOT_DEPARTMENTS.map((d) => (
                  <option key={d.id} value={d.id}>{d.label[lang]}</option>
                ))}
              </select>
              <select
                value={primaryLanguage}
                onChange={(e) => setPrimaryLanguage(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
              >
                {SUPPORTED_LOCALES.map((l) => (
                  <option key={l.code} value={l.name}>{l.name}</option>
                ))}
              </select>
            </div>
            <input
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder={isAr ? 'المسمى الوظيفي' : 'Role title'}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
            />
            <textarea
              rows={3}
              value={personaPrompt}
              onChange={(e) => setPersonaPrompt(e.target.value)}
              placeholder={isAr ? 'تعليمات ومهام الروبوت وأسلوب عمله...' : 'Persona instructions & operating responsibilities...'}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
            />
            <div>
              <div className="text-slate-500 mb-1.5">{isAr ? 'الأدوات المصرح بها (أقل صلاحية آمنة):' : 'Allowed Least-Privilege Tools:'}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {ROBOT_ALLOWED_TOOLS.map((t) => (
                  <label key={t.id} className="inline-flex items-center gap-1.5 p-1.5 rounded border border-slate-200 dark:border-slate-800 cursor-pointer">
                    <input type="checkbox" checked={allowedTools.includes(t.id)} onChange={() => toggleTool(t.id)} />
                    <span className="truncate">{t.label[lang]}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <label className="text-slate-500">
                {isAr ? 'الحد الأقصى للمهمة (سنت):' : 'Max spend/run (¢):'}{' '}
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={maxSpendCentsPerRun}
                  onChange={(e) => setMaxSpendCentsPerRun(Number(e.target.value) || 50)}
                  className="w-16 px-2 py-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                />
              </label>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer disabled:opacity-60"
              >
                {creating ? '...' : isAr ? 'إنشاء الروبوت' : 'Create robot'}
              </button>
            </div>
          </form>

          {/* Team List + Mission Runner */}
          <div className="xl:col-span-7 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {data.robots.length === 0 ? (
                <div className="md:col-span-2 p-6 text-center text-slate-500 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {isAr ? 'لا يوجد روبوتات مخصصة بعد. اضغط "تجهيز الفريق التنفيذي" أو صمم أول موظف ذكي.' : 'No custom AI robots yet. Click "Hire Default Team" or design your first robot.'}
                </div>
              ) : (
                data.robots.map((r) => (
                  <div
                    key={r.id}
                    className={`p-4 bg-white dark:bg-slate-900 border rounded-xl space-y-2 ${
                      selectedRobotId === r.id ? 'border-blue-700 ring-1 ring-blue-700' : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-slate-900 dark:text-white">{r.name}</div>
                        <div className="text-slate-500">{r.roleTitle} · {r.primaryLanguage}</div>
                      </div>
                      <StatusText label={r.enabled ? 'ACTIVE' : 'PAUSED'} tone={r.enabled ? 'success' : 'warning'} />
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {r.department} · {r.totalMissions} runs · cap {formatMoney(r.maxSpendCentsPerRun, currency)}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedRobotId(r.id)}
                        className="px-2.5 py-1 bg-blue-800 dark:bg-blue-600 text-white rounded cursor-pointer font-medium"
                      >
                        {isAr ? 'إسناد مهمة' : 'Assign mission'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleRobot(r)}
                        className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                      >
                        {r.enabled ? (isAr ? 'إيقاف' : 'Pause') : isAr ? 'تفعيل' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRobot(r.id)}
                        aria-label={`Delete ${r.name}`}
                        className="p-1 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Live Mission Dispatcher */}
            <form onSubmit={handleRunMission} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Play className="w-4 h-4 text-emerald-600" />
                <span>{isAr ? 'تكليف روبوت بمهمة حقيقية وتنفيذها فوراً' : 'Dispatch Live Mission to Selected Robot'}</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={selectedRobotId || ''}
                  onChange={(e) => setSelectedRobotId(e.target.value)}
                  className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                >
                  <option value="">{isAr ? 'اختر الروبوت...' : 'Select AI employee...'}</option>
                  {data.robots.filter((r) => r.enabled).map((r) => (
                    <option key={r.id} value={r.id}>{r.name} ({r.department})</option>
                  ))}
                </select>
                <select
                  value={missionLang}
                  onChange={(e) => setMissionLang(e.target.value)}
                  className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                >
                  {SUPPORTED_LOCALES.map((l) => (
                    <option key={l.code} value={l.name}>{l.name}</option>
                  ))}
                </select>
              </div>
              <textarea
                required
                minLength={5}
                rows={3}
                value={missionPrompt}
                onChange={(e) => setMissionPrompt(e.target.value)}
                placeholder={isAr ? 'اكتب المهمة المطلوبة (مثال: اكتب خطة إطلاق أسبوعية لجلب عملاء دوليين في 5 لغات)...' : 'Assign a concrete mission (e.g. draft a 7-day international launch plan)...'}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={runningMission || !selectedRobotId}
                className="px-5 py-2 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
              >
                {runningMission ? (isAr ? 'جارٍ التنفيذ...' : 'Executing...') : isAr ? 'تنفيذ المهمة الآن' : 'Execute mission'}
              </button>
            </form>

            {/* Mission History */}
            {data.missions.length > 0 && (
              <div className="space-y-3 text-xs">
                <h4 className="font-semibold text-slate-700 dark:text-slate-300">{isAr ? 'سجل مهام ومخرجات الفريق' : 'Completed Team Mission Outputs'}</h4>
                {data.missions.slice(0, 8).map((m) => (
                  <div key={m.id} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{m.robotName} · {m.outputLanguage}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-400">{m.durationMs}ms</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(m.outputText);
                            notify(isAr ? 'تم نسخ المخرج.' : 'Copied output.', 'success');
                          }}
                          className="p-1 border border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                          aria-label="Copy mission output"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-slate-500">{m.taskPrompt}</div>
                    <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 whitespace-pre-wrap font-sans max-h-60 overflow-y-auto text-slate-800 dark:text-slate-200">
                      {m.outputText}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AI PLATFORM EVOLUTION LAB */}
      {tab === 'evolve' && (
        <div className="space-y-5">
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>{isAr ? 'مختبر تطوير المنصة الذاتي بالذكاء الاصطناعي' : 'AI Platform Self-Evolution Architect'}</span>
            </h3>
            <p className="text-slate-600 dark:text-slate-400">
              {isAr
                ? 'يحلل مهندس الذكاء الاصطناعي بيانات المنصة الحقيقية ويقترح خدمات جديدة وتحسينات SEO وأتمتة يمكنك تحويلها بضغطة واحدة إلى مسودات خدمات داخل الكتالوج (تخضع لبوابة الفحص الأمني قبل النشر).'
                : 'Analyzes real catalog, language, and order telemetry to propose new services, SEO upgrades, and automation workflows. Convert any service idea into a DRAFT catalog item with one click.'}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                value={focusArea}
                onChange={(e) => setFocusArea(e.target.value)}
                className="md:col-span-2 px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
              />
              <select
                value={evolveLang}
                onChange={(e) => setEvolveLang(e.target.value)}
                className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
              >
                {SUPPORTED_LOCALES.map((l) => (
                  <option key={l.code} value={l.name}>{l.name}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={evolving}
              onClick={handleEvolve}
              className="px-5 py-2 font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer disabled:opacity-60"
            >
              {evolving ? (isAr ? 'جارٍ التحليل والتخطيط...' : 'Analyzing platform...') : isAr ? 'توليد خطة تطوير جديدة بالذكاء الاصطناعي' : 'Generate AI evolution proposals'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {data.proposals.map((p) => (
              <div key={p.id} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusText label={p.impact} tone={p.impact === 'HIGH' ? 'success' : 'neutral'} />
                    <StatusText label={p.status} tone={p.status === 'APPLIED_DRAFT' ? 'success' : 'warning'} />
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</div>
                  <p className="text-slate-600 dark:text-slate-400">{p.summary}</p>
                  {p.actionSteps.length > 0 && (
                    <ul className="list-disc ps-4 space-y-1 text-slate-600 dark:text-slate-300">
                      {p.actionSteps.map((st, idx) => (
                        <li key={idx}>{st}</li>
                      ))}
                    </ul>
                  )}
                </div>
                {p.status !== 'APPLIED_DRAFT' && (
                  <button
                    type="button"
                    onClick={() => handleApplyProposalDraft(p.id)}
                    className="self-start mt-2 px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded cursor-pointer"
                  >
                    {isAr ? 'إضافة كمسودة خدمة في الكتالوج' : 'Add as DRAFT service'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL SEO & SEARCH INDEXING */}
      {tab === 'seo' && (
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5 text-xs">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" />
              <span>{isAr ? 'الظهور العالمي في محركات البحث (Google / Bing / Yandex)' : 'Global Search Engine Indexing & Discovery'}</span>
            </h3>
            <p className="text-slate-600 dark:text-slate-400 mt-1">
              {isAr
                ? `جميع خدمات المنصة (${data.stats.activeServices} خدمة ومنتج رقمي نشط عبر ${data.stats.categories} تصنيفاً) مُدرجة تلقائياً داخل خريطة الموقع sitemap.xml الديناميكية وملف robots.txt وخلاصة RSS المجانية.`
                : `All ${data.stats.activeServices} active services across ${data.stats.categories} categories are automatically published in your live dynamic sitemap.xml, robots.txt, and public RSS feed.`}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { label: 'Dynamic XML Sitemap (Google / Bing)', url: data.seoUrls.sitemapUrl },
              { label: 'Robots.txt Directives', url: data.seoUrls.robotsUrl },
              { label: 'Public Promo RSS 2.0 Feed', url: data.seoUrls.rssUrl },
              { label: 'Public Promo JSON Feed', url: data.seoUrls.jsonFeedUrl },
            ].map((item) => (
              <div key={item.label} className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{item.label}</div>
                  <div dir="ltr" className="font-mono text-[11px] truncate text-slate-500 mt-0.5">{item.url}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(item.url);
                    notify(isAr ? 'تم نسخ الرابط.' : 'Copied URL.', 'success');
                  }}
                  aria-label={`Copy ${item.label}`}
                  className="p-1.5 border border-slate-300 dark:border-slate-700 rounded cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-1.5 text-slate-700 dark:text-slate-300">
            <div className="font-semibold">{isAr ? 'خطوات الأرشفة المجانية في كل محركات البحث:' : 'Free Global Indexing Steps:'}</div>
            <ol className="list-decimal ps-4 space-y-1">
              <li>{isAr ? 'أرسل رابط sitemap.xml مجاناً إلى Google Search Console.' : 'Submit sitemap.xml for free to Google Search Console.'}</li>
              <li>{isAr ? 'أرسل نفس الرابط إلى Bing Webmaster Tools (يغذي أيضاً DuckDuckGo وYahoo وCopilot).' : 'Submit the same sitemap to Bing Webmaster Tools (also feeds DuckDuckGo & Yahoo).'}</li>
              <li>{isAr ? 'اربط خلاصة RSS المجانية بأداة أتمتة مثل n8n أو IFTTT لنشر كل إعلان تلقائياً.' : 'Connect the free RSS feed to n8n/IFTTT/Make for automatic cross-platform syndication.'}</li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
