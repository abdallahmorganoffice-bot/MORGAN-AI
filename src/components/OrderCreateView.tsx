import React, { useEffect, useState } from 'react';
import { ArrowLeft, Copy, ExternalLink } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { ORDER_HAPPY_PATH } from '../shared/constants';
import { calculateOrderPricing, formatMoney, getStatusLabel, getStatusTone } from '../shared/engine';
import type { ManualPaymentMethod, OrderRecord } from '../shared/types';
import { EmptyState, StatusText } from './UiHelpers';

interface PaymentMethodOption {
  id: string;
  type: 'SANDBOX' | ManualPaymentMethod;
  enabled: boolean;
  label: { en: string; ar: string };
  feeNote: { en: string; ar: string };
  instructions?: Record<string, string>;
}

interface CheckoutResponse {
  payment: { id: string; status: string; mode: string; providerSessionId: string };
  session: {
    sessionId: string;
    mode: string;
    message: string;
    webhookPayloadPreview?: Record<string, unknown>;
    webhookSignaturePreview?: string;
  };
}

export function OrderCreateView() {
  const {
    lang,
    currency,
    user,
    services,
    selectedServiceId,
    navigate,
    notify,
    tr,
  } = useApp();

  const service = services.find((s) => s.id === selectedServiceId);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [checkoutData, setCheckoutData] = useState<CheckoutResponse | null>(null);
  const [methods, setMethods] = useState<PaymentMethodOption[]>([]);
  const [selectedMethod, setSelectedMethod] = useState<'SANDBOX' | ManualPaymentMethod>('SANDBOX');
  const [transferRef, setTransferRef] = useState('');
  const [payerNote, setPayerNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prefilledFromPreview, setPrefilledFromPreview] = useState(false);

  useEffect(() => {
    apiRequest<{ methods: PaymentMethodOption[] }>('/api/payments/methods')
      .then((res) => {
        if (res.methods?.length) {
          setMethods(res.methods);
          const firstReal = res.methods.find((m) => m.type !== 'SANDBOX');
          if (firstReal) setSelectedMethod(firstReal.type);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!service) return;
    try {
      const savedDraft = sessionStorage.getItem(`morgan_preview_draft_${service.id}`);
      if (!savedDraft || !savedDraft.trim()) return;
      const targetField =
        service.requiredInputs.find((f) => f.type === 'textarea') ||
        service.requiredInputs.find((f) => f.type === 'text');
      if (targetField) {
        setInputs((prev) => (prev[targetField.key] ? prev : { ...prev, [targetField.key]: savedDraft }));
        setPrefilledFromPreview(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [service]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <EmptyState
          title={lang === 'ar' ? 'تسجيل الدخول مطلوب لإنشاء طلب' : 'Sign in required to place an order'}
          description={
            lang === 'ar'
              ? 'يرجى تسجيل الدخول أو إنشاء حساب عميل لحماية طلبك وعزل بياناتك.'
              : 'Please sign in or register so your orders, ledger entries, and deliverables remain strictly isolated to your account.'
          }
          actionLabel={tr('signIn')}
          onAction={() => navigate('auth')}
        />
      </div>
    );
  }

  if (!service || service.availability !== 'ACTIVE') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <EmptyState
          title={lang === 'ar' ? 'الخدمة غير متاحة للطلب' : 'Service unavailable for ordering'}
          description={
            lang === 'ar'
              ? 'اختر خدمة مفعلة من سوق الخدمات.'
              : 'Select an active service that has passed the 7-point activation checklist.'
          }
          actionLabel={tr('navMarketplace')}
          onAction={() => navigate('marketplace')}
        />
      </div>
    );
  }

  const pricing = calculateOrderPricing(service, currency, 1);
  const activeMethodObj = methods.find((m) => m.type === selectedMethod);

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val).then(
      () => notify(lang === 'ar' ? 'تم النسخ للحافظة.' : 'Copied to clipboard.', 'success'),
      () => {},
    );
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ order: OrderRecord }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({ serviceId: service.id, currency, inputs }),
      });
      setCreatedOrder(res.order);
      notify(lang === 'ar' ? `تم إنشاء الطلب ${res.order.orderNumber}` : `Order ${res.order.orderNumber} created.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create order.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartCheckout = async () => {
    if (!createdOrder) return;
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<CheckoutResponse>(`/api/orders/${createdOrder.id}/checkout`, {
        method: 'POST',
      });
      setCheckoutData(res);
      const updated = await apiRequest<{ order: OrderRecord }>(`/api/orders/${createdOrder.id}`);
      setCreatedOrder(updated.order);
      notify(lang === 'ar' ? 'تم إنشاء جلسة الدفع التجريبية.' : 'Sandbox checkout session created.', 'info');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout initiation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitManualPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdOrder || selectedMethod === 'SANDBOX') return;
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ order: OrderRecord }>(`/api/orders/${createdOrder.id}/manual-payment`, {
        method: 'POST',
        body: JSON.stringify({
          method: selectedMethod,
          transferReference: transferRef,
          payerNote,
        }),
      });
      setCreatedOrder(res.order);
      notify(
        lang === 'ar'
          ? 'تم استلام رقم العملية وإرسال إشعار للمالك للمراجعة والاعتماد.'
          : 'Transfer reference submitted and awaiting owner verification.',
        'success',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payment receipt.');
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateVerifiedWebhook = async () => {
    if (!checkoutData?.session.webhookPayloadPreview || !checkoutData.session.webhookSignaturePreview) return;
    setError('');
    setBusy(true);
    try {
      const rawPayload = JSON.stringify(checkoutData.session.webhookPayloadPreview);
      await apiRequest('/api/webhooks/payment', {
        method: 'POST',
        headers: { 'x-morgan-signature': checkoutData.session.webhookSignaturePreview },
        body: rawPayload,
      });
      const updated = await apiRequest<{ order: OrderRecord }>(`/api/orders/${createdOrder!.id}`);
      setCreatedOrder(updated.order);
      notify(
        lang === 'ar'
          ? 'تم التحقق من التوقيع وتمويل الطلب وحجز التكلفة بنجاح.'
          : 'Webhook verified. Order funded, cost reserved, and queued for production.',
        'success',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Webhook verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerProduction = async () => {
    if (!createdOrder) return;
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ order: OrderRecord }>(`/api/orders/${createdOrder.id}/produce`, {
        method: 'POST',
      });
      setCreatedOrder(res.order);
      notify(lang === 'ar' ? 'تم الإنتاج والمراجعة والتسليم!' : 'Order produced, QA-reviewed, and delivered.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Production could not complete.');
    } finally {
      setBusy(false);
    }
  };

  const canPay =
    createdOrder &&
    (createdOrder.status === 'DRAFT' ||
      createdOrder.status === 'PENDING_PAYMENT' ||
      createdOrder.status === 'PAYMENT_FAILED' ||
      createdOrder.status === 'INSUFFICIENT_FUNDS');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <button
        type="button"
        onClick={() => navigate('service-detail', { serviceId: service.id })}
        className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
        <span>{tr('back')}</span>
      </button>

      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
          {createdOrder
            ? `${lang === 'ar' ? 'الطلب ' : 'Order '} ${createdOrder.orderNumber}`
            : `${lang === 'ar' ? 'طلب جديد: ' : 'New order: '} ${service.name[lang]}`}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {methods.some((m) => m.type !== 'SANDBOX')
            ? lang === 'ar'
              ? 'اختر الدفع المباشر (بنك / PayPal / Binance Pay) بدون اشتراك شهري أو وضع الاختبار التجريبي.'
              : 'Pay directly via Bank Wire, PayPal, or Binance Pay ($0/mo channels) or use Sandbox test verification.'
            : tr('sandboxNotice')}
        </p>
      </div>

      {!createdOrder ? (
        <form onSubmit={handleCreateOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
            {prefilledFromPreview && (
              <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200">
                {lang === 'ar'
                  ? 'تم نقل فكرتك من التجربة المجانية تلقائياً — أكمل البيانات ثم ادفع لاستلام النتيجة الكاملة.'
                  : 'Your sample topic from the free preview was pre-filled automatically — complete payment to unlock the full deliverable.'}
              </div>
            )}
            {service.requiredInputs.map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={`inp-${field.key}`}
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  {field.label[lang]} {field.required && <span className="text-red-600">*</span>}
                </label>
                {field.type === 'textarea' ? (
                  <textarea
                    id={`inp-${field.key}`}
                    required={field.required}
                    rows={4}
                    value={inputs[field.key] || ''}
                    onChange={(e) => setInputs((p) => ({ ...p, [field.key]: e.target.value }))}
                    placeholder={field.placeholder?.[lang] || ''}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                ) : field.type === 'select' ? (
                  <select
                    id={`inp-${field.key}`}
                    required={field.required}
                    value={inputs[field.key] || field.options?.[0]?.value || ''}
                    onChange={(e) => setInputs((p) => ({ ...p, [field.key]: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  >
                    <option value="">{lang === 'ar' ? 'اختر...' : 'Select...'}</option>
                    {field.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label[lang]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`inp-${field.key}`}
                    type={field.type === 'url' ? 'url' : field.type === 'number' ? 'number' : 'text'}
                    required={field.required}
                    value={inputs[field.key] || ''}
                    onChange={(e) => setInputs((p) => ({ ...p, [field.key]: e.target.value }))}
                    placeholder={field.placeholder?.[lang] || ''}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
            ))}

            {error && (
              <div role="alert" className="p-3 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
            >
              {busy ? tr('loading') : lang === 'ar' ? 'إنشاء الطلب ومتابعة الدفع' : 'Create order & proceed to checkout'}
            </button>
          </div>

          <aside className="lg:col-span-5 p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl h-fit space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'ملخص التسعير المحسوب' : 'Server-calculated quote'}
            </h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>{lang === 'ar' ? 'سعر الخدمة' : 'Subtotal'}</span>
                <span className="font-mono tabular-nums">{formatMoney(pricing.subtotalCentsUsd, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>{lang === 'ar' ? 'رسوم الدفع' : 'Processing fee'}</span>
                <span className="font-mono tabular-nums">{formatMoney(pricing.paymentFeeCentsUsd, currency)}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-slate-200 dark:border-slate-800 font-semibold text-slate-900 dark:text-white">
                <span>{lang === 'ar' ? 'الإجمالي' : 'Total due'}</span>
                <span className="font-mono tabular-nums">{formatMoney(pricing.totalChargedCentsUsd, currency)}</span>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'لا يبدأ أي تنفيذ قبل التحقق من الدفع المُحصّل عبر الخادم وحجز التكلفة.'
                : 'No production job is authorized until cleared funds pass server-side verification.'}
            </p>
          </aside>
        </form>
      ) : (
        <div className="space-y-6">
          {/* State Progress Bar */}
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm text-slate-600 dark:text-slate-400">
                {lang === 'ar' ? 'الحالة الحالية: ' : 'Current state: '}
                <StatusText label={getStatusLabel(createdOrder.status, lang)} tone={getStatusTone(createdOrder.status)} />
              </div>
              <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                {formatMoney(createdOrder.totalChargedCentsUsd, createdOrder.currency)}
              </div>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
              {ORDER_HAPPY_PATH.map((st) => {
                const reached = createdOrder.stateHistory.some((h) => h.to === st);
                const isCurrent = createdOrder.status === st;
                return (
                  <span
                    key={st}
                    className={`font-mono ${
                      isCurrent
                        ? 'text-blue-800 dark:text-blue-400 font-semibold underline'
                        : reached
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {st}
                  </span>
                );
              })}
            </div>
          </div>

          {error && (
            <div role="alert" className="p-4 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-sm text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          {/* Payment Method Selection & Settlement */}
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
            {canPay && (
              <div className="space-y-4">
                <h2 className="font-semibold text-sm">
                  {lang === 'ar' ? 'اختر طريقة الدفع' : 'Select payment method'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {methods.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => { setSelectedMethod(m.type); setError(''); }}
                      className={`p-3 rounded-lg border text-start cursor-pointer transition-colors ${
                        selectedMethod === m.type
                          ? 'border-blue-700 bg-blue-50/70 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="font-semibold text-slate-900 dark:text-white">{m.label[lang]}</div>
                      <div className="text-slate-500 mt-0.5">{m.feeNote[lang]}</div>
                    </button>
                  ))}
                </div>

                {/* Direct Bank / PayPal / Binance Payment Instructions + Receipt Form */}
                {selectedMethod !== 'SANDBOX' && activeMethodObj?.instructions && (
                  <form onSubmit={handleSubmitManualPayment} className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {lang === 'ar' ? 'بيانات التحويل للاستلام:' : 'Receiving instructions:'}
                      </div>
                      {Object.entries(activeMethodObj.instructions)
                        .filter(([, v]) => Boolean(v))
                        .map(([k, v]) => (
                          <div key={k} className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-slate-500">{k}:</span>
                            <div className="flex items-center gap-2">
                              {k === 'paypalMeUrl' && v.startsWith('https://') ? (
                                <a
                                  href={v}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono text-blue-700 dark:text-blue-400 underline"
                                >
                                  <span>{v}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : (
                                <span dir="ltr" className="font-mono font-semibold text-slate-900 dark:text-white break-all">{v}</span>
                              )}
                              <button
                                type="button"
                                onClick={() => copyText(v)}
                                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                                aria-label="Copy value"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <input
                        required
                        minLength={4}
                        value={transferRef}
                        onChange={(e) => setTransferRef(e.target.value)}
                        dir="ltr"
                        placeholder={
                          lang === 'ar'
                            ? 'رقم الحوالة / PayPal Transaction ID / Binance TXID'
                            : 'Bank reference / PayPal TXN ID / Binance TXID'
                        }
                        className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-mono"
                      />
                      <input
                        value={payerNote}
                        onChange={(e) => setPayerNote(e.target.value)}
                        placeholder={lang === 'ar' ? 'ملاحظة اختيارية (اسم المرسل)' : 'Optional note (sender name)'}
                        className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer"
                    >
                      {busy
                        ? tr('loading')
                        : lang === 'ar'
                        ? 'إرسال رقم العملية للمراجعة وتأكيد الدفع'
                        : 'Submit transfer receipt for verification'}
                    </button>
                  </form>
                )}

                {/* Sandbox Flow */}
                {selectedMethod === 'SANDBOX' && (
                  <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    {!checkoutData?.session.webhookSignaturePreview ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleStartCheckout}
                        className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 cursor-pointer"
                      >
                        {lang === 'ar' ? 'بدء الدفع التجريبي (Sandbox Checkout)' : 'Initiate sandbox checkout'}
                      </button>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          {lang === 'ar'
                            ? 'تم إنشاء جلسة دفع تجريبية. لمحاكاة تأكيد التحصيل الموقّع بـ HMAC-SHA256، اضغط الزر أدناه.'
                            : 'Sandbox session ready. Dispatch the signed HMAC-SHA256 webhook below to simulate verified server-side payment clearing.'}
                        </p>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleSimulateVerifiedWebhook}
                          className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer"
                        >
                          {lang === 'ar' ? 'إرسال webhook موقّع وتأكيد التمويل' : 'Verify signed sandbox webhook'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {createdOrder.status === 'PAYMENT_VERIFICATION' && (
              <div className="space-y-2 text-sm text-amber-800 dark:text-amber-300">
                <div className="font-semibold">
                  {lang === 'ar'
                    ? 'إيصال الدفع قيد مراجعة مالك المنصة'
                    : 'Payment receipt awaiting owner verification'}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'بمجرد تأكيد وصول التحويل إلى الحساب البنكي أو PayPal أو Binance Pay، سيتم تمويل الطلب وتشغيل التنفيذ تلقائياً.'
                    : 'Once the owner confirms receipt in their Bank, PayPal, or Binance account, your order will be funded and queued automatically.'}
                </p>
              </div>
            )}

            {(createdOrder.status === 'QUEUED' || createdOrder.status === 'PROVIDER_FAILED') && (
              <div className="space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'ar'
                    ? 'تم تمويل الطلب وحجز التكلفة. يمكنك الآن تشغيل المشرف مورغان لإنتاج المخرج.'
                    : 'Funds cleared and execution cost reserved. Authorize Morgan Supervisor to run production.'}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleTriggerProduction}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 cursor-pointer"
                >
                  {busy
                    ? lang === 'ar' ? 'جار الإنتاج...' : 'Running production...'
                    : lang === 'ar' ? 'تشغيل الإنتاج عبر المشرف مورغان' : 'Run Morgan Supervisor production'}
                </button>
              </div>
            )}

            {createdOrder.status === 'DELIVERED' && (
              <div className="space-y-4">
                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  {lang === 'ar'
                    ? 'تم التسليم واجتياز مراجعة الجودة!'
                    : 'Delivered and QA-verified.'}
                </p>
                {createdOrder.outputContent && (
                  <pre className="p-4 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto whitespace-pre-wrap max-h-80">
                    {createdOrder.outputContent}
                  </pre>
                )}
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className="px-5 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white cursor-pointer"
                >
                  {lang === 'ar' ? 'عرض في لوحة العميل' : 'Open customer dashboard'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
