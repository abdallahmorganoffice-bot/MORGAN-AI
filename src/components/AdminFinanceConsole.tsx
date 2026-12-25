import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Wallet,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, getAuthToken } from '../lib/api';
import { formatMoney } from '../shared/engine';
import type {
  CurrencyCode,
  LedgerEntry,
  ManualPaymentSubmissionRecord,
  PaymentRecord,
  PayoutDestinationType,
  PayoutRequestRecord,
  RefundRecord,
} from '../shared/types';
import { StatusText } from './UiHelpers';

interface FinanceOverviewData {
  summary: {
    totalClearedCreditsCents: number;
    totalReservedCents: number;
    totalExecutionSpentCents: number;
    totalPaymentFeesCents: number;
    totalRefundsCents: number;
    totalReferralRewardsCents: number;
    totalPayoutsCents: number;
    availableOwnerBalanceCents: number;
    pendingPayoutsCents: number;
    withdrawableBalanceCents: number;
    netBalanceCents: number;
    isBalanced: boolean;
  };
  ledgerIntegrity: { valid: boolean; checkedCount: number; brokenAtId?: string };
  ledger: LedgerEntry[];
  payments: PaymentRecord[];
  manualPayments: ManualPaymentSubmissionRecord[];
  refunds: RefundRecord[];
  payoutRequests: PayoutRequestRecord[];
}

export function AdminFinanceConsole({
  onResolveRefund,
}: {
  onResolveRefund: (refundId: string, approve: boolean) => Promise<void>;
}) {
  const { lang, currency, notify } = useApp();
  const isAr = lang === 'ar';

  const [data, setData] = useState<FinanceOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [settleRefs, setSettleRefs] = useState<Record<string, string>>({});

  // New payout request form
  const [destType, setDestType] = useState<PayoutDestinationType>('BANK_WIRE');
  const [destSummary, setDestSummary] = useState('');
  const [amountUsd, setAmountUsd] = useState('');
  const [payoutCurrency, setPayoutCurrency] = useState<CurrencyCode>('USD');
  const [payoutNote, setPayoutNote] = useState('');

  const loadFinance = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<FinanceOverviewData>('/api/admin/finance');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load financial console.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const handleReviewManual = async (submissionId: string, approve: boolean) => {
    setBusyId(submissionId);
    try {
      await apiRequest(`/api/admin/payments/manual/${submissionId}/review`, {
        method: 'POST',
        body: JSON.stringify({ approve, reviewNote: reviewNotes[submissionId] || '' }),
      });
      notify(
        approve
          ? isAr
            ? 'تم التحقق من التحويل، تمويل الطلب، وإدراجه في طابور التنفيذ.'
            : 'Transfer verified. Order funded, cost reserved, and queued for production.'
          : isAr
          ? 'تم رفض الإيصال وإشعار العميل.'
          : 'Receipt rejected and customer notified.',
        approve ? 'success' : 'info',
      );
      await loadFinance();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Review failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountUsd);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      notify(isAr ? 'أدخل مبلغاً صحيحاً أكبر من صفر.' : 'Enter a valid payout amount greater than zero.', 'error');
      return;
    }
    setBusyId('payout-create');
    try {
      await apiRequest('/api/admin/payouts/request', {
        method: 'POST',
        body: JSON.stringify({
          destinationType: destType,
          destinationSummary: destSummary,
          amountUsd: numeric,
          currency: payoutCurrency,
          note: payoutNote,
        }),
      });
      setAmountUsd('');
      setDestSummary('');
      setPayoutNote('');
      notify(
        isAr ? 'تم تسجيل طلب السحب وربطه بالرصيد المتاح.' : 'Owner payout request recorded against available balance.',
        'success',
      );
      await loadFinance();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to request payout.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSettlePayout = async (payoutId: string, action: 'PAID' | 'CANCELLED') => {
    setBusyId(payoutId);
    try {
      await apiRequest(`/api/admin/payouts/${payoutId}/settle`, {
        method: 'POST',
        body: JSON.stringify({ action, externalReference: settleRefs[payoutId] || '' }),
      });
      notify(
        action === 'PAID'
          ? isAr
            ? 'تم تسجيل السحب كمدفوع وإضافته للسجل المالي الثابت.'
            : 'Payout marked PAID and recorded in the immutable ledger.'
          : isAr
          ? 'تم إلغاء طلب السحب وإرجاع الرصيد للمتاح.'
          : 'Payout request cancelled; funds remain available.',
        'success',
      );
      await loadFinance();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to settle payout.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = async () => {
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/finance/export.csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('CSV export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'morgan-ai-ledger.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to export CSV.', 'error');
    }
  };

  if (!data && loading) {
    return <div className="text-sm text-slate-500">{isAr ? 'جار تحميل المركز المالي...' : 'Loading financial console...'}</div>;
  }
  if (!data) return null;

  const { summary, ledgerIntegrity, manualPayments, payoutRequests, refunds, payments, ledger } = data;
  const pendingManual = manualPayments.filter((m) => m.status === 'PENDING_REVIEW');

  return (
    <div className="space-y-6 text-sm">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {isAr ? 'المركز المالي والمعاملات وسحب الأرباح' : 'Financial Ledger, Payment Verifications & Owner Payouts'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
            {ledgerIntegrity.valid ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {isAr
                    ? `سلامة سلسلة SHA-256 موثقة (${ledgerIntegrity.checkedCount} قيد)`
                    : `SHA-256 hash chain verified (${ledgerIntegrity.checkedCount} entries)`}
                </span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>{isAr ? 'تحذير: خلل في سلسلة السجل' : `Integrity alert at ${ledgerIntegrity.brokenAtId}`}</span>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadFinance}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Real-time KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{isAr ? 'إجمالي الإيرادات المحصّلة' : 'Total cleared revenue'}</div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(summary.totalClearedCreditsCents, currency)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
          <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
            {isAr ? 'الرصيد المتاح للسحب (المالك)' : 'Withdrawable owner balance'}
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
            {formatMoney(summary.withdrawableBalanceCents, currency)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">
            {isAr ? 'التكاليف المحجوزة والرسوم' : 'Reserved costs & fees'}
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(summary.totalReservedCents + summary.totalPaymentFeesCents, currency)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">{isAr ? 'الأرباح المسحوبة والمستردات' : 'Paid out & refunds'}</div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(summary.totalPayoutsCents + summary.totalRefundsCents, currency)}
          </div>
        </div>
      </div>

      {/* Pending Manual Payment Verifications (Bank / PayPal / Binance) */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-sm">
            {isAr
              ? `مراجعة التحويلات المباشرة (بنك / باي بال / بينانس) — قيد المراجعة: ${pendingManual.length}`
              : `Manual Transfer Verifications (Bank / PayPal / Binance) — Pending: ${pendingManual.length}`}
          </h3>
        </div>
        {manualPayments.length === 0 ? (
          <p className="text-xs text-slate-500">
            {isAr
              ? 'لا توجد إيصالات تحويل مباشر بعد. فعّل حسابك البنكي أو PayPal أو Binance Pay من تبويب الإعدادات لاستلام المدفوعات فوراً.'
              : 'No direct transfer receipts yet. Enable Bank, PayPal, or Binance Pay in Settings to accept $0/mo payments.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {manualPayments.map((m) => (
              <div key={m.id} className="py-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {m.orderNumber} · {m.method} ·{' '}
                      <span className="font-mono">{formatMoney(m.amountCentsUsd, m.currency)}</span>
                    </div>
                    <div className="text-slate-500">
                      {m.customerEmail} · Ref/TXID: <span dir="ltr" className="font-mono text-slate-800 dark:text-slate-200">{m.transferReference}</span>
                    </div>
                    {m.payerNote && <div className="text-slate-500">{isAr ? 'ملاحظة:' : 'Note:'} {m.payerNote}</div>}
                  </div>
                  <StatusText
                    label={m.status}
                    tone={m.status === 'VERIFIED' ? 'success' : m.status === 'REJECTED' ? 'danger' : 'warning'}
                  />
                </div>
                {m.status === 'PENDING_REVIEW' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={reviewNotes[m.id] || ''}
                      onChange={(e) => setReviewNotes((p) => ({ ...p, [m.id]: e.target.value }))}
                      placeholder={isAr ? 'ملاحظة التحقق (اختياري)' : 'Verification note (optional)'}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleReviewManual(m.id, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isAr ? 'تأكيد وصول المبلغ وتشغيل الطلب' : 'Verify & queue order'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleReviewManual(m.id, false)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{isAr ? 'رفض' : 'Reject'}</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Owner Payout Requests (Bank / PayPal / Binance / Wise / Payoneer) */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          <h3 className="font-semibold text-sm">
            {isAr ? 'طلبات سحب أرباح المالك (البنك / باي بال / بينانس / Wise / Payoneer)' : 'Owner Payout Requests (Bank / PayPal / Binance / Wise / Payoneer)'}
          </h3>
        </div>
        <form onSubmit={handleRequestPayout} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <select
            value={destType}
            onChange={(e) => setDestType(e.target.value as PayoutDestinationType)}
            className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
          >
            <option value="BANK_WIRE">{isAr ? 'تحويل بنكي / IBAN' : 'Bank Wire / IBAN'}</option>
            <option value="PAYPAL">PayPal</option>
            <option value="BINANCE_PAY">Binance Pay / USDT</option>
            <option value="WISE">Wise</option>
            <option value="PAYONEER">Payoneer</option>
          </select>
          <input
            required
            value={destSummary}
            onChange={(e) => setDestSummary(e.target.value)}
            placeholder={isAr ? 'الوجهة (آخر 4 من IBAN أو PayPal/Pay ID)' : 'Destination (IBAN ****1234 / PayPal / Pay ID)'}
            className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 lg:col-span-2"
          />
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={amountUsd}
            onChange={(e) => setAmountUsd(e.target.value)}
            placeholder={isAr ? 'المبلغ (USD)' : 'Amount (USD)'}
            dir="ltr"
            className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-mono"
          />
          <button
            type="submit"
            disabled={busyId === 'payout-create' || summary.withdrawableBalanceCents <= 0}
            className="px-3 py-2 font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 disabled:opacity-50 cursor-pointer"
          >
            {isAr ? 'إنشاء طلب سحب' : 'Record payout'}
          </button>
          <input
            value={payoutNote}
            onChange={(e) => setPayoutNote(e.target.value)}
            placeholder={isAr ? 'ملاحظة اختيارية' : 'Optional note'}
            className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 sm:col-span-2 lg:col-span-4"
          />
          <select
            value={payoutCurrency}
            onChange={(e) => setPayoutCurrency(e.target.value as CurrencyCode)}
            className="px-2.5 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
          >
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="GBP">GBP</option>
            <option value="SAR">SAR</option>
            <option value="AED">AED</option>
            <option value="EGP">EGP</option>
          </select>
        </form>
        <p className="text-[11px] text-slate-500">
          {isAr
            ? 'حماية الرصيد: لا يُسمح بسحب مبلغ يتجاوز الرصيد المحصّل المتاح فعلياً في السجل، ولا يتم قيد السحب كمدفوع إلا بعد إدخال رقم الحوالة الفعلي.'
            : 'Balance guard: payout requests cannot exceed the actual ledger-verified withdrawable balance and are debited only when settled with a real external transfer reference.'}
        </p>

        {payoutRequests.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {payoutRequests.map((p) => (
              <div key={p.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold">{p.destinationType}</span> · {p.destinationSummary} ·{' '}
                    <span className="font-mono font-semibold">{formatMoney(p.amountCentsUsd, 'USD')}</span>
                    {p.externalReference && (
                      <span className="text-slate-500"> · TXID: <span className="font-mono">{p.externalReference}</span></span>
                    )}
                  </div>
                  <StatusText
                    label={p.status}
                    tone={p.status === 'PAID' ? 'success' : p.status === 'CANCELLED' ? 'neutral' : 'warning'}
                  />
                </div>
                {p.status === 'REQUESTED' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={settleRefs[p.id] || ''}
                      onChange={(e) => setSettleRefs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      placeholder={isAr ? 'رقم الحوالة البنكية / PayPal / Binance TXID' : 'External Bank / PayPal / Binance TXID'}
                      className="flex-1 min-w-[200px] px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-950 font-mono"
                    />
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => handleSettlePayout(p.id, 'PAID')}
                      className="px-3 py-1.5 rounded bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      {isAr ? 'تأكيد التحويل (مدفوع)' : 'Mark Paid'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => handleSettlePayout(p.id, 'CANCELLED')}
                      className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Refunds */}
      {refunds.length > 0 && (
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
          <h3 className="text-sm font-semibold">{isAr ? 'طلبات الاسترداد' : 'Refund Requests'}</h3>
          {refunds.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 text-xs py-2 border-t border-slate-100 dark:border-slate-800">
              <span>{r.id} · {formatMoney(r.amountCentsUsd, currency)} · {r.status}</span>
              {r.status === 'PENDING' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => { await onResolveRefund(r.id, true); await loadFinance(); }}
                    className="px-2.5 py-1 bg-emerald-700 text-white rounded cursor-pointer"
                  >
                    {isAr ? 'اعتماد' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => { await onResolveRefund(r.id, false); await loadFinance(); }}
                    className="px-2.5 py-1 border border-slate-300 rounded cursor-pointer"
                  >
                    {isAr ? 'رفض' : 'Reject'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Payments Activity Table */}
      <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
          {isAr ? `سجل المدفوعات (${payments.length})` : `Payments Log (${payments.length})`}
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="text-start py-2.5 px-4">{isAr ? 'المزود' : 'Provider'}</th>
              <th className="text-start py-2.5 px-4">{isAr ? 'الوضع' : 'Mode'}</th>
              <th className="text-start py-2.5 px-4">{isAr ? 'الحالة' : 'Status'}</th>
              <th className="text-end py-2.5 px-4">{isAr ? 'المبلغ' : 'Amount'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {payments.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-slate-500">
                  {isAr ? 'لا توجد عمليات دفع مسجلة بعد.' : 'No payments recorded yet.'}
                </td>
              </tr>
            ) : (
              payments.slice(0, 50).map((p) => (
                <tr key={p.id}>
                  <td className="py-2 px-4 font-mono">{p.provider}</td>
                  <td className="py-2 px-4">{p.mode}</td>
                  <td className="py-2 px-4">
                    <StatusText
                      label={p.status}
                      tone={p.status === 'CLEARED' ? 'success' : p.status === 'FAILED' || p.status === 'REJECTED' ? 'danger' : 'warning'}
                    />
                  </td>
                  <td className="py-2 px-4 text-end font-mono tabular-nums">{formatMoney(p.amountCentsUsd, p.currency)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Immutable Ledger */}
      <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
          {isAr ? `السجل المالي الثابت المتسلسل (${ledger.length})` : `Immutable Hash-Chained Ledger (${ledger.length})`}
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="text-start py-3 px-4">{isAr ? 'النوع' : 'Type'}</th>
              <th className="text-start py-3 px-4">{isAr ? 'الوصف' : 'Description'}</th>
              <th className="text-end py-3 px-4">{isAr ? 'المبلغ' : 'Amount'}</th>
              <th className="text-start py-3 px-4">{isAr ? 'بصمة السجل' : 'Chain Hash'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ledger.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-slate-500">
                  {isAr ? 'لا توجد قيود في السجل المالي بعد.' : 'Immutable ledger has no entries yet.'}
                </td>
              </tr>
            ) : (
              ledger.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-4 font-mono">{l.entryType}</td>
                  <td className="py-2.5 px-4">{l.description}</td>
                  <td className="py-2.5 px-4 text-end font-mono tabular-nums">
                    {l.direction === 'CREDIT' ? '+' : '-'}{formatMoney(l.amountCentsUsd, currency)}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-400">{l.hash.slice(0, 12)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
