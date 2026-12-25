import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { CURRENCIES } from '../shared/constants';
import { formatMoney, getStatusLabel, getStatusTone } from '../shared/engine';
import type {
  CurrencyCode,
  LedgerEntry,
  NotificationRecord,
  OrderRecord,
  PaymentRecord,
  ReferralRecord,
  StoredFileRecord,
} from '../shared/types';
import { CustomerSecurityPanel } from './AccountSecurityPanels';
import { ConfirmDialog, EmptyState, StatusText } from './UiHelpers';

type TabId = 'orders' | 'deliverables' | 'billing' | 'notifications' | 'referrals' | 'security' | 'profile';

export function DashboardView() {
  const { lang, currency, setCurrency, setLang, user, setSession, logout, navigate, openChatWithOrder, notify, tr } = useApp();
  const [tab, setTab] = useState<TabId>('orders');
  const [loading, setLoading] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [files, setFiles] = useState<StoredFileRecord[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);
  const [refundOrderId, setRefundOrderId] = useState<string | null>(null);
  const [profileName, setProfileName] = useState(user?.name || '');

  const loadSummary = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await apiRequest<{
        orders: OrderRecord[];
        payments: PaymentRecord[];
        notifications: NotificationRecord[];
        referrals: ReferralRecord[];
        files: StoredFileRecord[];
        ledger: LedgerEntry[];
      }>('/api/customer/summary');
      setOrders(data.orders);
      setPayments(data.payments);
      setNotifications(data.notifications);
      setReferrals(data.referrals);
      setFiles(data.files);
      setLedger(data.ledger);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <EmptyState
          title={lang === 'ar' ? 'سجّل دخولك للوصول للوحة العميل' : 'Sign in to access your dashboard'}
          description={
            lang === 'ar'
              ? 'تابع طلباتك وحمّل الملفات واستعرض سجل الفواتير والإحالات الاختيارية.'
              : 'Track orders, download deliverables, review billing history, and manage optional referrals.'
          }
          actionLabel={tr('signIn')}
          onAction={() => navigate('auth')}
        />
      </div>
    );
  }

  const handleCancelOrder = async () => {
    if (!cancelOrderId) return;
    try {
      await apiRequest(`/api/orders/${cancelOrderId}/cancel`, { method: 'POST', body: JSON.stringify({ reason: 'Cancelled by customer' }) });
      notify(lang === 'ar' ? 'تم إلغاء الطلب.' : 'Order cancelled.', 'info');
      await loadSummary();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cancel failed.', 'error');
    } finally {
      setCancelOrderId(null);
    }
  };

  const handleRequestRefund = async () => {
    if (!refundOrderId) return;
    try {
      await apiRequest(`/api/orders/${refundOrderId}/refund`, { method: 'POST', body: JSON.stringify({ reason: 'Customer requested refund review' }) });
      notify(lang === 'ar' ? 'تم تسجيل طلب الاسترداد للمراجعة.' : 'Refund request submitted for review.', 'info');
      await loadSummary();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Refund failed.', 'error');
    } finally {
      setRefundOrderId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ user: typeof user }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: profileName, language: lang, currency }),
      });
      setSession(res.user);
      notify(lang === 'ar' ? 'تم تحديث الملف الشخصي.' : 'Profile updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    loadSummary();
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const tabs: { id: TabId; label: string }[] = [
    { id: 'orders', label: lang === 'ar' ? 'الطلبات' : 'Orders' },
    { id: 'deliverables', label: lang === 'ar' ? 'المخرجات' : 'Deliverables' },
    { id: 'billing', label: lang === 'ar' ? 'الفواتير' : 'Billing' },
    { id: 'notifications', label: `${lang === 'ar' ? 'الإشعارات' : 'Notifications'}${unreadCount ? ` (${unreadCount})` : ''}` },
    { id: 'referrals', label: lang === 'ar' ? 'الإحالات' : 'Referrals' },
    { id: 'security', label: lang === 'ar' ? 'جوجل والأمان' : 'Google & Security' },
    { id: 'profile', label: lang === 'ar' ? 'الملف الشخصي' : 'Profile' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {tr('dashboardTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {user.name} · {user.email} · {user.role}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('marketplace')}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 cursor-pointer"
          >
            {tr('getStarted')}
          </button>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2 text-sm font-medium border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {tr('signOut')}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((tItem) => (
          <button
            key={tItem.id}
            role="tab"
            type="button"
            aria-selected={tab === tItem.id}
            onClick={() => setTab(tItem.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              tab === tItem.id
                ? 'border-blue-800 dark:border-blue-400 text-blue-800 dark:text-blue-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tItem.label}
          </button>
        ))}
      </div>

      {loading && <div className="text-sm text-slate-500">{tr('loading')}</div>}

      {/* ORDERS */}
      {tab === 'orders' && (
        orders.length === 0 ? (
          <EmptyState
            title={lang === 'ar' ? 'لا توجد طلبات بعد' : 'No orders yet'}
            description={lang === 'ar' ? 'اختر خدمة مفعلة لإنشاء أول طلب محمي.' : 'Browse active services to place your first funded order.'}
            actionLabel={tr('navMarketplace')}
            onAction={() => navigate('marketplace')}
          />
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="text-start py-3 px-4 font-medium">#</th>
                  <th className="text-start py-3 px-4 font-medium">{lang === 'ar' ? 'الخدمة' : 'Service'}</th>
                  <th className="text-start py-3 px-4 font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="text-end py-3 px-4 font-medium">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                  <th className="text-end py-3 px-4 font-medium">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-3 px-4 font-mono text-xs">{ord.orderNumber}</td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{ord.serviceName[lang]}</td>
                    <td className="py-3 px-4 text-xs">
                      <StatusText label={getStatusLabel(ord.status, lang)} tone={getStatusTone(ord.status)} />
                    </td>
                    <td className="py-3 px-4 text-end font-mono tabular-nums">
                      {formatMoney(ord.totalChargedCentsUsd, ord.currency)}
                    </td>
                    <td className="py-3 px-4 text-end space-x-3 rtl:space-x-reverse text-xs">
                      <button
                        type="button"
                        onClick={() => openChatWithOrder(ord.id)}
                        className="text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {lang === 'ar' ? 'دردشة' : 'Chat'}
                      </button>
                      {ord.fundedAmountCentsUsd === 0 && (ord.status === 'DRAFT' || ord.status === 'PENDING_PAYMENT') && (
                        <button
                          type="button"
                          onClick={() => setCancelOrderId(ord.id)}
                          className="text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                        >
                          {tr('cancel')}
                        </button>
                      )}
                      {ord.fundedAmountCentsUsd > 0 && ord.status !== 'REFUNDED' && ord.status !== 'REFUND_PENDING' && (
                        <button
                          type="button"
                          onClick={() => setRefundOrderId(ord.id)}
                          className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          {lang === 'ar' ? 'طلب استرداد' : 'Refund'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* DELIVERABLES */}
      {tab === 'deliverables' && (
        files.length === 0 ? (
          <EmptyState
            title={lang === 'ar' ? 'لا توجد ملفات مسلمة بعد' : 'No deliverables available yet'}
            description={lang === 'ar' ? 'تظهر الملفات الجاهزة للتنزيل هنا فور اجتياز الطلب مراجعة الجودة.' : 'Completed order deliverables appear here once QA passes.'}
          />
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            {files.map((f) => (
              <div key={f.id} className="p-5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-white">{f.fileName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {f.scope} · {f.sizeBytes} bytes · SHA-256: {f.sha256.slice(0, 12)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadProtectedFile(f.id, f.fileName).catch((e) => notify(e.message, 'error'))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'تنزيل' : 'Download'}</span>
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {/* BILLING */}
      {tab === 'billing' && (
        <div className="space-y-6">
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="text-start py-3 px-4 font-medium">{lang === 'ar' ? 'النوع' : 'Entry'}</th>
                  <th className="text-start py-3 px-4 font-medium">{lang === 'ar' ? 'الوصف' : 'Description'}</th>
                  <th className="text-end py-3 px-4 font-medium">{lang === 'ar' ? 'المبلغ' : 'Amount'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ledger.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-sm text-slate-500">
                      {lang === 'ar' ? 'لا توجد حركات مالية بعد.' : 'No billing entries recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  ledger.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-4 font-mono text-xs">{l.entryType}</td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{l.description}</td>
                      <td className="py-3 px-4 text-end font-mono tabular-nums">
                        {l.direction === 'CREDIT' ? '+' : '-'}{formatMoney(l.amountCentsUsd, currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {payments.length} {lang === 'ar' ? 'معاملة دفع مسجلة.' : 'payment records.'}
          </div>
        </div>
      )}

      {/* NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="space-y-4">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {lang === 'ar' ? 'تحديد الكل كمقروء' : 'Mark all as read'}
            </button>
          )}
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {lang === 'ar' ? 'لا توجد إشعارات.' : 'No notifications.'}
              </div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="p-5">
                  <div className="text-sm font-medium text-slate-900 dark:text-white">{n.title}</div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{n.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* REFERRALS (OPTIONAL, ZERO SPAM) */}
      {tab === 'referrals' && (
        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'برنامج الإحالة الاختياري' : 'Optional referral program'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {lang === 'ar'
                ? 'المشاركة اختيارية تماماً. تُعتمد المكافأة فقط بعد تحقق الخادم من أول طلب ممول لعميل جديد (مع منع الإحالة الذاتية والتكرار).'
                : 'Sharing is strictly optional. Rewards approve only after a verified funded conversion by a new customer (self-referrals and duplicates blocked).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <code className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-md font-mono text-sm">
              {user.referralCode}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(user.referralCode);
                notify(lang === 'ar' ? 'تم نسخ رمز الإحالة.' : 'Referral code copied.', 'success');
              }}
              className="px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
            >
              {lang === 'ar' ? 'نسخ الرمز' : 'Copy code'}
            </button>
          </div>
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400">
            {referrals.length === 0
              ? lang === 'ar' ? 'لا توجد إحالات معتمدة بعد.' : 'No verified referral conversions yet.'
              : `${referrals.length} verified conversions recorded.`}
          </div>
        </div>
      )}

      {/* SECURITY & GOOGLE */}
      {tab === 'security' && <CustomerSecurityPanel />}

      {/* PROFILE */}
      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="max-w-lg p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {lang === 'ar' ? 'الاسم الكامل' : 'Full name'}
            </label>
            <input
              id="prof-name"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-lang" className="block text-xs font-medium mb-1">{tr('languageLabel')}</label>
              <select
                id="prof-lang"
                value={lang}
                onChange={(e) => setLang(e.target.value as 'en' | 'ar')}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                <option value="en">English (LTR)</option>
                <option value="ar">العربية (RTL)</option>
              </select>
            </div>
            <div>
              <label htmlFor="prof-curr" className="block text-xs font-medium mb-1">{tr('currencyLabel')}</label>
              <select
                id="prof-curr"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>{c.code}</option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer"
          >
            {tr('save')}
          </button>
        </form>
      )}

      <ConfirmDialog
        open={Boolean(cancelOrderId)}
        title={lang === 'ar' ? 'إلغاء الطلب غير الممول' : 'Cancel unfunded order'}
        message={lang === 'ar' ? 'هل أنت متأكد من إلغاء هذا الطلب؟' : 'Cancel this order before funding? No charge was collected.'}
        confirmLabel={tr('confirm')}
        cancelLabel={tr('back')}
        onConfirm={handleCancelOrder}
        onCancel={() => setCancelOrderId(null)}
      />

      <ConfirmDialog
        open={Boolean(refundOrderId)}
        title={lang === 'ar' ? 'طلب مراجعة استرداد' : 'Request refund review'}
        message={lang === 'ar' ? 'سيتم تسجيل الطلب لمراجعة الفريق المالي وفق سياسة الاسترداد.' : 'This marks the order REFUND_PENDING for finance review.'}
        confirmLabel={tr('submit')}
        cancelLabel={tr('cancel')}
        onConfirm={handleRequestRefund}
        onCancel={() => setRefundOrderId(null)}
      />
    </div>
  );
}
