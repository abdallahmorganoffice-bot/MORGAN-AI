import { useState } from 'react';
import { ArrowLeft, Check, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { calculateOrderPricing, formatMoney } from '../shared/engine';
import { EmptyState, StatusText } from './UiHelpers';

export function ServiceDetailView() {
  const {
    lang,
    worldLocale,
    currency,
    user,
    services,
    categories,
    selectedServiceId,
    navigate,
    openChatWithOrder,
    tr,
  } = useApp();

  const [previewSample, setPreviewSample] = useState('');
  const [previewResult, setPreviewResult] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  const service = services.find((s) => s.id === selectedServiceId);
  if (!service) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <EmptyState
          title={lang === 'ar' ? 'الخدمة غير موجودة' : 'Service not found'}
          description={lang === 'ar' ? 'اختر خدمة من السوق.' : 'Select a service from the marketplace.'}
          actionLabel={tr('navMarketplace')}
          onAction={() => navigate('marketplace')}
        />
      </div>
    );
  }

  const category = categories.find((c) => c.id === service.categoryId);
  const pricing = calculateOrderPricing(service, currency, 1);
  const isActive = service.availability === 'ACTIVE';

  const checklistRows = [
    { key: 'workflowDefined', label: lang === 'ar' ? 'تحديد سير العمل' : 'Workflow defined', ok: service.activationChecklist.workflowDefined },
    { key: 'providerConfigured', label: lang === 'ar' ? 'تهيئة المزود' : 'Provider configured', ok: service.activationChecklist.providerConfigured },
    { key: 'pricingValidated', label: lang === 'ar' ? 'اعتماد التسعير' : 'Pricing validated', ok: service.activationChecklist.pricingValidated },
    { key: 'executionCostDefined', label: lang === 'ar' ? 'تحديد تكلفة التنفيذ' : 'Execution cost defined', ok: service.activationChecklist.executionCostDefined },
    { key: 'qualityChecksDefined', label: lang === 'ar' ? 'تعريف فحوصات الجودة' : 'Quality checks defined', ok: service.activationChecklist.qualityChecksDefined },
    { key: 'failureHandlingImplemented', label: lang === 'ar' ? 'معالجة الأعطال' : 'Failure handling implemented', ok: service.activationChecklist.failureHandlingImplemented },
    { key: 'legalSafetyReviewed', label: lang === 'ar' ? 'مراجعة الأمان والقانونية' : 'Legal & safety reviewed', ok: service.activationChecklist.legalSafetyReviewed },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <button
        type="button"
        onClick={() => navigate('marketplace')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-8 cursor-pointer"
      >
        <ArrowLeft className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
        <span>{tr('back')}</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 space-y-8">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {service.itemType === 'digital_product' ? tr('itemTypeProduct') : tr('itemTypeService')}
              </span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{category?.name[lang]}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono">{service.id}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <StatusText
                label={isActive ? (lang === 'ar' ? 'مفعل وجاهز للشراء' : 'Active & purchasable') : tr('unavailableGated')}
                tone={isActive ? 'success' : 'warning'}
              />
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
              {service.name[lang]}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {service.description[lang]}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-5 border-t border-b border-slate-200 dark:border-slate-800 text-sm">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{tr('deliveryTime')}</div>
              <div className="mt-1 font-mono tabular-nums font-medium">{service.estimatedDeliveryHours} {tr('hours')}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{tr('formatLabel')}</div>
              <div className="mt-1 font-medium">{service.deliveryFormat}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{tr('riskLabel')}</div>
              <div className="mt-1 font-medium">{service.riskClassification}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'اللغات' : 'Languages'}</div>
              <div className="mt-1 font-medium uppercase">{service.supportedLanguages.join(', ')}</div>
            </div>
          </div>

          <section>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-3">
              {lang === 'ar' ? 'المدخلات المطلوبة من العميل' : 'Required customer inputs'}
            </h2>
            <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
              {service.requiredInputs.map((inp) => (
                <li key={inp.key} className="flex items-baseline justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-800">
                  <span>{inp.label[lang]}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {inp.required ? (lang === 'ar' ? 'مطلوب' : 'Required') : (lang === 'ar' ? 'اختياري' : 'Optional')}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-3">
              {lang === 'ar' ? 'متطلبات الجودة وقواعد الإلغاء والاسترداد' : 'Quality checks & policies'}
            </h2>
            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              {service.qualityRequirements.map((q, i) => (
                <p key={i}>• {q[lang]}</p>
              ))}
              <p className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <strong className="text-slate-900 dark:text-white">{lang === 'ar' ? 'الإلغاء: ' : 'Cancellation: '}</strong>
                {service.cancellationRules[lang]}
              </p>
              <p>
                <strong className="text-slate-900 dark:text-white">{lang === 'ar' ? 'الاسترداد: ' : 'Refunds: '}</strong>
                {service.refundRules[lang]}
              </p>
            </div>
          </section>
        </div>

        {/* Sticky Order Summary Card */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5 lg:sticky lg:top-24">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{lang === 'ar' ? 'السعر الإجمالي التقديري' : 'Estimated total'}</div>
              <div className="mt-1 font-mono tabular-nums text-3xl font-bold text-slate-900 dark:text-white">
                {formatMoney(pricing.totalChargedCentsUsd, currency)}
              </div>
              <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex justify-between">
                  <span>{lang === 'ar' ? 'سعر الخدمة' : 'Service subtotal'}</span>
                  <span className="font-mono tabular-nums">{formatMoney(pricing.subtotalCentsUsd, currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{lang === 'ar' ? 'رسوم الدفع' : 'Processing fee'} ({service.paymentFeePercent}%)</span>
                  <span className="font-mono tabular-nums">{formatMoney(pricing.paymentFeeCentsUsd, currency)}</span>
                </div>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'المبالغ تُحسب أساساً بعملة USD وتُعرض بالعملة المختارة وفق سعر مرجعي. لا ترسل بيانات حساسة ضمن طلبك.'
                  : 'Charged base unit is USD; alternate currencies use displayed reference rates. Do not include sensitive secrets in order inputs.'}
              </p>
            </div>

            {isActive ? (
              <button
                type="button"
                onClick={() => navigate('order-create', { serviceId: service.id })}
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 transition-colors cursor-pointer"
              >
                {tr('orderService')}
              </button>
            ) : (
              <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <div className="font-semibold">
                  {lang === 'ar'
                    ? 'غير متاح للشراء حالياً'
                    : 'Purchase currently disabled'}
                </div>
                <p>
                  {service.unavailableReason?.[lang] ??
                    (lang === 'ar'
                      ? 'لا يمكن شراء هذا العنصر حتى يستوفي جميع متطلبات التفعيل السبعة.'
                      : 'Purchase disabled until all 7 operational activation checks pass.')}
                </p>
              </div>
            )}

            {isActive && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {lang === 'ar'
                      ? 'جرّب الخدمة مجاناً قبل الدفع (1×)'
                      : 'Try free before you pay (1×)'}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'ar'
                      ? 'شاهد معاينة قصيرة أولاً، وإذا أعجبتك ادفع لإكمال الطلب واستلام النتيجة الكاملة.'
                      : 'Preview a short snippet first. Love it? Pay to continue and unlock the full deliverable.'}
                  </p>
                </div>

                {!previewResult && (
                  <>
                    <input
                      type="text"
                      value={previewSample}
                      onChange={(e) => setPreviewSample(e.target.value)}
                      maxLength={240}
                      placeholder={lang === 'ar' ? 'اكتب فكرة أو اسم منتج لتجربته...' : 'Enter a product or topic to test...'}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={previewLoading}
                      onClick={async () => {
                        setPreviewError('');
                        setPreviewResult('');
                        setPreviewLoading(true);
                        try {
                          const res = await apiRequest<{ previewText: string; sampleInput?: string }>(
                            `/api/services/${service.id}/preview`,
                            {
                              method: 'POST',
                              body: JSON.stringify({ sampleInput: previewSample, locale: worldLocale }),
                            },
                          );
                          setPreviewResult(res.previewText);
                          try {
                            sessionStorage.setItem(
                              `morgan_preview_draft_${service.id}`,
                              res.sampleInput || previewSample,
                            );
                          } catch {
                            // Ignore storage restrictions
                          }
                        } catch (err) {
                          setPreviewError(err instanceof Error ? err.message : 'Preview unavailable.');
                        } finally {
                          setPreviewLoading(false);
                        }
                      }}
                      className="w-full py-2.5 px-3 text-xs font-semibold border border-blue-700/50 text-blue-800 dark:text-blue-300 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer disabled:opacity-60"
                    >
                      {previewLoading
                        ? lang === 'ar' ? 'جارٍ إنشاء المعاينة...' : 'Generating preview...'
                        : lang === 'ar' ? 'جرّب معاينة مجانية الآن' : 'Try free preview now'}
                    </button>
                  </>
                )}

                {previewError && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-red-700 dark:text-red-400">{previewError}</p>
                    <button
                      type="button"
                      onClick={() => navigate(user ? 'order-create' : 'auth', { serviceId: service.id })}
                      className="w-full py-2 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                    >
                      {lang === 'ar' ? 'متابعة الدفع لاستلام النتيجة الكاملة' : 'Pay & unlock full result'}
                    </button>
                  </div>
                )}

                {previewResult && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 overflow-hidden">
                    <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300 border-b border-emerald-200/70 dark:border-emerald-900/70">
                      {lang === 'ar' ? 'معاينة مجانية جزئية' : 'Free partial preview'}
                    </div>
                    <div className="p-3 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                      {previewResult}
                    </div>
                    <div className="px-3 pb-3 pt-1 space-y-2.5">
                      <div className="p-2 rounded bg-slate-200/70 dark:bg-slate-800/80 text-[11px] text-slate-600 dark:text-slate-300 select-none">
                        {lang === 'ar'
                          ? '🔒 بقية النتيجة الكاملة والتفاصيل ومراجعة الجودة مقفولة حتى تأكيد الدفع.'
                          : '🔒 The full deliverable, details, and QA check remain locked until payment is verified.'}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            sessionStorage.setItem(`morgan_preview_draft_${service.id}`, previewSample);
                          } catch {
                            // Ignore
                          }
                          navigate(user ? 'order-create' : 'auth', { serviceId: service.id });
                        }}
                        className="w-full py-2.5 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded-md cursor-pointer"
                      >
                        {user
                          ? lang === 'ar'
                            ? `أعجبتني! ادفع وأكمل (${formatMoney(pricing.totalChargedCentsUsd, currency)})`
                            : `Love it! Pay & Continue (${formatMoney(pricing.totalChargedCentsUsd, currency)})`
                          : lang === 'ar'
                          ? 'أعجبتني! سجّل الدخول وادفع لاستلامها كاملة'
                          : 'Love it! Sign in & pay to get the full result'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => openChatWithOrder()}
              className="w-full py-2.5 px-4 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {lang === 'ar' ? 'اسأل عن هذه الخدمة في الشات' : 'Ask about this service'}
            </button>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-900 dark:text-white mb-2.5">
                {lang === 'ar' ? 'بوابة التفعيل (7 نقاط)' : '7-point activation gate'}
              </div>
              <ul className="space-y-1.5 text-xs">
                {checklistRows.map((row) => (
                  <li key={row.key} className="flex items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                    <span>{row.label}</span>
                    {row.ok ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <X className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
