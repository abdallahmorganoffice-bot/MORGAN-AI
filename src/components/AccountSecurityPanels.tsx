import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Lock, LogOut, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import {
  deleteGoogleDriveFile,
  getGoogleAccessToken,
  listGoogleDriveAppFiles,
  signInWithGooglePopup,
  uploadTextFileToGoogleDrive,
  type DriveFileSummary,
} from '../lib/googleAuth';
import { CURRENCIES, SUPPORTED_LOCALES } from '../shared/constants';
import { formatMoney } from '../shared/engine';
import type {
  CurrencyCode,
  PublicUser,
  SecurityEventRecord,
  SystemSettings,
} from '../shared/types';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmDialog, StatusText } from './UiHelpers';

export function CustomerSecurityPanel() {
  const { lang, user, setSession, notify } = useApp();
  const [phoneInput, setPhoneInput] = useState(user?.phoneNumber || '');
  const [preferredLang, setPreferredLang] = useState(user?.preferredResponseLanguage || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [events, setEvents] = useState<SecurityEventRecord[]>([]);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const [deleteDriveId, setDeleteDriveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadEvents = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiRequest<{ events: SecurityEventRecord[] }>('/api/auth/security/events');
      setEvents(data.events);
    } catch {
      // Non-blocking
    }
  }, [user]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  if (!user) return null;

  const ensureGoogleToken = async (): Promise<string> => {
    const existing = getGoogleAccessToken();
    if (existing) return existing;
    const res = await signInWithGooglePopup();
    return res.accessToken;
  };

  const handleLinkGoogle = async () => {
    setBusy(true);
    try {
      const accessToken = await ensureGoogleToken();
      const res = await apiRequest<{ user: PublicUser }>('/api/auth/google/link', {
        method: 'POST',
        body: JSON.stringify({ accessToken }),
      });
      setSession(res.user);
      setPhoneInput(res.user.phoneNumber || phoneInput);
      notify(lang === 'ar' ? 'تم ربط حساب جوجل ومزامنة رقم الهاتف (إن وُجد).' : 'Google account linked for sign-in, recovery, and Drive.', 'success');
      await loadEvents();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to link Google account.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlinkGoogle = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/auth/google/unlink', { method: 'POST' });
      setSession(res.user);
      notify(lang === 'ar' ? 'تم فك ارتباط حساب جوجل.' : 'Google account unlinked.', 'info');
      await loadEvents();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to unlink.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLinkPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser; smsGatewayConfigured: boolean }>('/api/auth/phone/link', {
        method: 'POST',
        body: JSON.stringify({ phoneNumber: phoneInput }),
      });
      setSession(res.user);
      notify(
        res.smsGatewayConfigured
          ? lang === 'ar' ? 'تم حفظ رقم الهاتف بنجاح.' : 'Phone number saved.'
          : lang === 'ar'
          ? 'تم حفظ رقم الهاتف للاسترداد. إرسال رسائل SMS يتطلب ربط مزود Twilio على الخادم.'
          : 'Phone saved. Live SMS code delivery requires configuring Twilio in server secrets.',
        'success',
      );
      await loadEvents();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid phone number.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveResponseLanguage = async () => {
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ preferredResponseLanguage: preferredLang }),
      });
      setSession(res.user);
      notify(lang === 'ar' ? 'تم حفظ لغة تنفيذ الطلبات والردود.' : 'Preferred response language saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser; token: string }>('/api/auth/security/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setSession(res.user, res.token);
      setCurrentPassword('');
      setNewPassword('');
      notify(lang === 'ar' ? 'تم تحديث كلمة المرور وإلغاء الجلسات القديمة.' : 'Password updated and other sessions revoked.', 'success');
      await loadEvents();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Password change failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser; token: string }>('/api/auth/security/revoke-sessions', {
        method: 'POST',
      });
      setSession(res.user, res.token);
      notify(lang === 'ar' ? 'تم تسجيل الخروج من جميع الأجهزة الأخرى.' : 'Signed out all other active devices.', 'success');
      await loadEvents();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Revocation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDrive = async () => {
    setDriveBusy(true);
    try {
      const token = await ensureGoogleToken();
      const files = await listGoogleDriveAppFiles(token);
      setDriveFiles(files);
      notify(lang === 'ar' ? 'تم تحديث قائمة ملفات جوجل درايف.' : 'Google Drive app files loaded.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Drive load failed.', 'error');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleBackupProfileToDrive = async () => {
    setDriveBusy(true);
    try {
      const token = await ensureGoogleToken();
      const content = [
        `# Morgan AI Account Security Summary`,
        `- Name: ${user.name}`,
        `- Email: ${user.email}`,
        `- Role: ${user.role}`,
        `- Google Linked: ${Boolean(user.googleLinked)}`,
        `- Recovery Phone: ${user.phoneNumber || 'Not linked'}`,
        `- Exported At: ${new Date().toISOString()}`,
      ].join('\n');
      const created = await uploadTextFileToGoogleDrive({
        accessToken: token,
        fileName: `morgan-ai-security-summary-${new Date().toISOString().slice(0, 10)}.md`,
        content,
      });
      setDriveFiles((prev) => [created, ...prev]);
      notify(lang === 'ar' ? 'تم حفظ الملخص في جوجل درايف.' : 'Saved summary to Google Drive.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Drive upload failed.', 'error');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleConfirmDeleteDrive = async () => {
    if (!deleteDriveId) return;
    setDriveBusy(true);
    try {
      const token = await ensureGoogleToken();
      await deleteGoogleDriveFile(token, deleteDriveId);
      setDriveFiles((prev) => prev.filter((f) => f.id !== deleteDriveId));
      notify(lang === 'ar' ? 'تم حذف الملف من جوجل درايف.' : 'Deleted file from Google Drive.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDriveBusy(false);
      setDeleteDriveId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Google Account & Drive */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-800 dark:text-blue-400" />
              <span>{lang === 'ar' ? 'ربط حساب جوجل وجوجل درايف' : 'Google Account & Google Drive'}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {lang === 'ar'
                ? 'استخدم حساب جوجل لتسجيل الدخول الآمن، واسترداد الحساب، وحفظ ملفاتك ومخرجاتك على جوجل درايف.'
                : 'Link Google for verified sign-in, instant account recovery, and exporting deliverables to Google Drive.'}
            </p>
          </div>
          <StatusText
            label={user.googleLinked ? (lang === 'ar' ? 'مربوط' : 'LINKED') : (lang === 'ar' ? 'غير مربوط' : 'UNLINKED')}
            tone={user.googleLinked ? 'success' : 'warning'}
          />
        </div>

        {user.googleLinked ? (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
            <span>{user.googleEmail || user.email}</span>
            <button
              type="button"
              disabled={busy}
              onClick={handleUnlinkGoogle}
              className="text-red-700 dark:text-red-400 font-medium hover:underline cursor-pointer"
            >
              {lang === 'ar' ? 'فك الارتباط' : 'Unlink Google'}
            </button>
          </div>
        ) : (
          <div className="max-w-sm">
            <GoogleSignInButton
              onClick={handleLinkGoogle}
              disabled={busy}
              label={lang === 'ar' ? 'ربط حساب جوجل الآن' : 'Link Google account'}
            />
          </div>
        )}

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={driveBusy}
              onClick={handleLoadDrive}
              className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {lang === 'ar' ? 'عرض ملفات جوجل درايف' : 'List Drive app files'}
            </button>
            <button
              type="button"
              disabled={driveBusy}
              onClick={handleBackupProfileToDrive}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer hover:bg-blue-900"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'حفظ ملخص الأمان في درايف' : 'Save security summary to Drive'}</span>
            </button>
          </div>
          {driveFiles.length > 0 && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
              {driveFiles.map((df) => (
                <div key={df.id} className="p-3 flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{df.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {df.webViewLink && (
                      <a href={df.webViewLink} target="_blank" rel="noreferrer" className="text-blue-700 dark:text-blue-400">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteDriveId(df.id)}
                      className="text-red-700 dark:text-red-400 cursor-pointer"
                      aria-label="Delete Drive file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Linked Phone Number & AI Response Language */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleLinkPhone} className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
          <h3 className="text-sm font-semibold">{lang === 'ar' ? 'رقم الهاتف المربوط للاسترداد' : 'Linked Recovery Phone Number'}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {lang === 'ar'
              ? 'أدخل رقمك بالصيغة الدولية (مثال: +966501234567). تتم مزامنة الأرقام الموثقة من جوجل تلقائياً عند الربط.'
              : 'International format (e.g. +14155550123). Verified Google phone numbers sync automatically on link.'}
          </p>
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="+966501234567"
            dir="ltr"
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer"
          >
            {lang === 'ar' ? 'حفظ رقم الهاتف' : 'Save recovery phone'}
          </button>
        </form>

        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
          <h3 className="text-sm font-semibold">{lang === 'ar' ? 'لغة تنفيذ الطلبات والردود (24 لغة عالمية)' : 'Order & AI Response Language (24 Languages)'}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {lang === 'ar'
              ? 'ينفذ وكلاء مورغان AI طلباتك ويسلمون المخرجات باللغة التي تختارها بدقة عالية.'
              : 'Orders and deliverables respond accurately in your chosen global language (or auto-detect your input).'}
          </p>
          <select
            value={preferredLang}
            onChange={(e) => setPreferredLang(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          >
            <option value="">{lang === 'ar' ? 'كشف تلقائي من لغة الطلب' : 'Auto-detect from order input'}</option>
            {SUPPORTED_LOCALES.map((l) => (
              <option key={l.code} value={l.name}>{l.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSaveResponseLanguage}
            className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer"
          >
            {lang === 'ar' ? 'حفظ اللغة المفضلة' : 'Save response language'}
          </button>
        </div>
      </div>

      {/* Password & Session Control */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleChangePassword} className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4" />
            <span>{lang === 'ar' ? 'تغيير كلمة المرور' : 'Change Password'}</span>
          </h3>
          {!user.googleLinked && (
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder={lang === 'ar' ? 'كلمة المرور الحالية' : 'Current password'}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          )}
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={lang === 'ar' ? 'كلمة مرور جديدة (8+ أحرف)' : 'New password (8+ chars)'}
            className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-md cursor-pointer"
          >
            {lang === 'ar' ? 'تحديث كلمة المرور' : 'Update password'}
          </button>
        </form>

        <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <LogOut className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إدارة الجلسات النشطة' : 'Active Sessions Protection'}</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {lang === 'ar'
                ? 'في حال اشتبهت بدخول غير مصرح به، يمكنك إنهاء جميع الجلسات على الأجهزة الأخرى فوراً.'
                : 'If you suspect unauthorized access, immediately revoke all sessions on other devices.'}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleRevokeAllSessions}
            className="self-start px-4 py-2 text-xs font-semibold border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
          >
            {lang === 'ar' ? 'تسجيل الخروج من كل الأجهزة الأخرى' : 'Sign out of all other devices'}
          </button>
        </div>
      </div>

      {/* Personal Security Log */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
        <h3 className="text-sm font-semibold">{lang === 'ar' ? 'سجل نشاط الأمان لحسابك' : 'Your Recent Security Activity'}</h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {events.length === 0 ? (
            <div className="py-4 text-slate-500">{lang === 'ar' ? 'لا توجد أحداث أمنية مسجلة بعد.' : 'No security events recorded yet.'}</div>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold">{ev.eventType}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="text-slate-600 dark:text-slate-400">{ev.details}</span>
                </div>
                <span className="font-mono text-slate-400">{ev.timestamp}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteDriveId)}
        title={lang === 'ar' ? 'حذف ملف من جوجل درايف' : 'Delete file from Google Drive'}
        message={lang === 'ar' ? 'هل أنت متأكد من حذف هذا الملف من حسابك في جوجل درايف؟ لا يمكن التراجع عن ذلك.' : 'Permanently delete this file from your Google Drive? This action cannot be undone.'}
        confirmLabel={lang === 'ar' ? 'حذف' : 'Delete'}
        cancelLabel={lang === 'ar' ? 'إلغاء' : 'Cancel'}
        onConfirm={handleConfirmDeleteDrive}
        onCancel={() => setDeleteDriveId(null)}
      />
    </div>
  );
}

interface SecurityOverviewData {
  stats: Record<string, number | boolean>;
  protections: Array<{ id: string; name: string; status: string; detail: string }>;
  lockedUsers: PublicUser[];
  recentEvents: SecurityEventRecord[];
}

export function AdminSecurityShieldPanel() {
  const { lang, notify } = useApp();
  const [data, setData] = useState<SecurityOverviewData | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<SecurityOverviewData>('/api/admin/security/overview');
      setData(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load security shield.', 'error');
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUnlock = async (id: string) => {
    await apiRequest(`/api/admin/security/users/${id}/unlock`, { method: 'POST' });
    notify(lang === 'ar' ? 'تم فك قفل الحساب.' : 'Account unlocked.', 'success');
    load();
  };

  const handleRevoke = async (id: string) => {
    await apiRequest(`/api/admin/security/users/${id}/revoke-sessions`, { method: 'POST' });
    notify(lang === 'ar' ? 'تم إنهاء جميع جلسات الحساب.' : 'All account sessions revoked.', 'info');
    load();
  };

  if (!data) return <div className="text-sm text-slate-500">{lang === 'ar' ? 'جار تحميل درع الحماية...' : 'Loading security shield...'}</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: lang === 'ar' ? 'حسابات مرتبطة بجوجل' : 'Google-linked users', val: String(data.stats.googleLinkedUsers) },
          { label: lang === 'ar' ? 'أرقام هواتف مرتبطة' : 'Phone-linked users', val: String(data.stats.phoneLinkedUsers) },
          { label: lang === 'ar' ? 'حسابات مقفلة مؤقتاً' : 'Locked accounts', val: String(data.stats.lockedUsersCount) },
          { label: lang === 'ar' ? 'محاولات حقن محجوبة' : 'Blocked prompt attacks', val: String(data.stats.injectionBlocksTotal) },
        ].map((m) => (
          <div key={m.label} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <div className="text-[11px] text-slate-500">{m.label}</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-bold">{m.val}</div>
          </div>
        ))}
      </div>

      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
        <h2 className="font-display text-base font-semibold">{lang === 'ar' ? 'حالة خدمات الحماية من الاختراق' : 'Anti-Hacking Protection Status'}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {data.protections.map((p) => (
            <div key={p.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{p.name}</span>
                <StatusText label={p.status} tone={p.status === 'ACTIVE' ? 'success' : 'warning'} />
              </div>
              <p className="mt-1 text-slate-500">{p.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {data.lockedUsers.length > 0 && (
        <div className="p-5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-xl space-y-3 text-xs">
          <h3 className="font-semibold text-amber-900 dark:text-amber-300">{lang === 'ar' ? 'حسابات مقفلة بسبب محاولات متكررة' : 'Temporarily Locked Accounts'}</h3>
          {data.lockedUsers.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>{u.email} ({u.failedLoginAttempts ?? 0} failed)</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => handleUnlock(u.id)} className="px-2.5 py-1 bg-emerald-700 text-white rounded cursor-pointer">
                  {lang === 'ar' ? 'فك القفل' : 'Unlock'}
                </button>
                <button type="button" onClick={() => handleRevoke(u.id)} className="px-2.5 py-1 border border-red-300 text-red-700 rounded cursor-pointer">
                  {lang === 'ar' ? 'طرد الجلسات' : 'Revoke sessions'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2 text-xs">
        <h3 className="font-semibold text-sm mb-2">{lang === 'ar' ? 'أحدث الأحداث الأمنية على المنصة' : 'Recent Platform Security Events'}</h3>
        {data.recentEvents.length === 0 ? (
          <div className="text-slate-500">No security events logged yet.</div>
        ) : (
          data.recentEvents.map((ev) => (
            <div key={ev.id} className="py-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-mono font-semibold">{ev.eventType}</span>
                <span className="mx-1.5 text-slate-400">·</span>
                <StatusText label={ev.severity} tone={ev.severity === 'CRITICAL' ? 'danger' : ev.severity === 'WARNING' ? 'warning' : 'neutral'} />
                <div className="text-slate-500 mt-0.5">{ev.emailMasked ? `${ev.emailMasked} — ` : ''}{ev.details}</div>
              </div>
              <span className="font-mono text-slate-400">{ev.timestamp}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface GatewayInfo {
  id: string;
  name: string;
  regions: string;
  currencies: string;
  status: string;
  configured: boolean;
  envKeys: string[];
  monthlyFeeUsd?: number | null;
  feeModel?: { en: string; ar: string };
  setupCost?: { en: string; ar: string };
}

export function AdminPaymentGatewaysPanel({
  settings,
  onSaved,
  onDownloadBackup,
}: {
  settings: SystemSettings;
  onSaved: (next: SystemSettings) => void;
  onDownloadBackup: () => void;
}) {
  const { lang, notify } = useApp();
  const isAr = lang === 'ar';
  const [gateways, setGateways] = useState<GatewayInfo[]>([]);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [onlyZeroMonthly, setOnlyZeroMonthly] = useState(true);
  const [saving, setSaving] = useState(false);

  const initialChannels = settings.ownerPayoutChannels;
  const [bankEnabled, setBankEnabled] = useState(Boolean(initialChannels?.bank?.enabled));
  const [bankHolder, setBankHolder] = useState(initialChannels?.bank?.accountHolder || '');
  const [bankName, setBankName] = useState(initialChannels?.bank?.bankName || settings.payoutBankName || '');
  const [bankCountry, setBankCountry] = useState(initialChannels?.bank?.country || settings.payoutCountry || '');
  const [bankCurrency, setBankCurrency] = useState<CurrencyCode>(initialChannels?.bank?.currency || settings.payoutCurrency || 'USD');
  const [bankIban, setBankIban] = useState(initialChannels?.bank?.ibanOrAccount || '');
  const [bankSwift, setBankSwift] = useState(initialChannels?.bank?.swiftBic || '');
  const [bankLocalHandle, setBankLocalHandle] = useState(initialChannels?.bank?.instapayOrLocalHandle || '');
  const [bankNote, setBankNote] = useState(initialChannels?.bank?.instructions || '');

  const [paypalEnabled, setPaypalEnabled] = useState(Boolean(initialChannels?.paypal?.enabled));
  const [paypalEmail, setPaypalEmail] = useState(initialChannels?.paypal?.paypalEmail || '');
  const [paypalMeUrl, setPaypalMeUrl] = useState(initialChannels?.paypal?.paypalMeUrl || '');
  const [paypalNote, setPaypalNote] = useState(initialChannels?.paypal?.instructions || '');

  const [binanceEnabled, setBinanceEnabled] = useState(Boolean(initialChannels?.binance?.enabled));
  const [binancePayId, setBinancePayId] = useState(initialChannels?.binance?.binancePayId || '');
  const [cryptoNetwork, setCryptoNetwork] = useState<'TRC20' | 'BEP20' | 'ERC20' | 'BINANCE_PAY'>(
    initialChannels?.binance?.cryptoNetwork || 'TRC20',
  );
  const [walletAddress, setWalletAddress] = useState(initialChannels?.binance?.walletAddress || '');
  const [binanceNote, setBinanceNote] = useState(initialChannels?.binance?.instructions || '');

  useEffect(() => {
    apiRequest<{ paymentGateways: GatewayInfo[]; geminiConfigured?: boolean }>('/api/admin/settings')
      .then((d) => {
        setGateways(d.paymentGateways || []);
        setGeminiConfigured(Boolean(d.geminiConfigured));
      })
      .catch(() => {});
  }, []);

  const visibleGateways = onlyZeroMonthly ? gateways.filter((g) => g.monthlyFeeUsd === 0) : gateways;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ settings: SystemSettings }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          payoutProvider: bankEnabled ? 'bank_wire' : paypalEnabled ? 'paypal' : binanceEnabled ? 'binance_pay' : 'bank_wire',
          payoutBankName: bankName,
          payoutCountry: bankCountry,
          payoutCurrency: bankCurrency,
          ownerPayoutChannels: {
            bank: {
              enabled: bankEnabled,
              accountHolder: bankHolder,
              bankName,
              country: bankCountry,
              currency: bankCurrency,
              ibanOrAccount: bankIban,
              swiftBic: bankSwift,
              instapayOrLocalHandle: bankLocalHandle,
              instructions: bankNote,
            },
            paypal: {
              enabled: paypalEnabled,
              paypalEmail,
              paypalMeUrl,
              instructions: paypalNote,
            },
            binance: {
              enabled: binanceEnabled,
              binancePayId,
              cryptoNetwork,
              walletAddress,
              instructions: binanceNote,
            },
          },
        }),
      });
      onSaved(res.settings);
      notify(
        isAr
          ? 'تم حفظ وتفعيل قنوات استلام الأرباح (البنك / باي بال / بينانس) للعملاء بنجاح.'
          : 'Saved owner receiving channels (Bank / PayPal / Binance) for live checkout.',
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-sm">
      {/* Free Gateways Overview */}
      <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-base">
              {isAr ? 'بوابات الدفع المجانية (0$/شهرياً) واستلام الأرباح' : 'Zero-Subscription Payment Gateways & Owner Receiving Hub'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {isAr
                ? 'اربط حسابك البنكي أو PayPal أو Binance Pay أدناه لتظهر للعملاء فوراً بدون أي اشتراك شهري. يمكنك أيضاً إضافة مفاتيح Stripe/PayPal/Binance API في Settings > Secrets لاحقاً للتحصيل الآلي.'
                : 'Enable Bank Wire/Instapay, PayPal/PayPal.Me, or Binance Pay/USDT below for instant $0/month checkout. Add API keys in Secrets anytime for automated card/webhook capture.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyZeroMonthly}
                onChange={(e) => setOnlyZeroMonthly(e.target.checked)}
              />
              <span>{isAr ? 'البوابات المجانية 0$/شهر فقط' : '$0/month gateways only'}</span>
            </label>
            <StatusText label={settings.payoutStatus} tone={settings.payoutStatus === 'VERIFIED' ? 'success' : 'warning'} />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {visibleGateways.map((g) => {
            const isManualEnabled =
              (g.id === 'bank_wire' && bankEnabled) ||
              (g.id === 'paypal' && paypalEnabled) ||
              (g.id === 'binance_pay' && binanceEnabled);
            return (
              <div key={g.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{g.name}</span>
                  <StatusText
                    label={g.configured ? 'API_LIVE' : isManualEnabled ? 'ACTIVE_DIRECT' : g.status}
                    tone={g.configured || isManualEnabled ? 'success' : 'warning'}
                  />
                </div>
                <div className="text-slate-500">{g.regions} · {g.currencies}</div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-slate-700 dark:text-slate-300">{g.feeModel?.[lang] || ''}</span>
                  {g.monthlyFeeUsd === 0 && (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {isAr ? 'اشتراك 0$' : '$0/mo'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Owner Receiving Channels Form */}
      <form onSubmit={handleSave} className="space-y-4">
        {/* BANK ACCOUNT */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-sm">
                {isAr ? '1. الحساب البنكي / IBAN / إنستاباي (0% عمولة بوابة)' : '1. Direct Bank Wire / IBAN / Instapay (0% fee)'}
              </h3>
              <p className="text-slate-500">
                {isAr ? 'تُعرض بيانات الاستلام العامة فقط للعميل عند اختيار التحويل البنكي. لا تدخل أبداً كلمة مرور بنكية أو رقم بطاقة.' : 'Only receiving details are shown to customers at checkout. Never enter bank passwords or card numbers.'}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={bankEnabled} onChange={(e) => setBankEnabled(e.target.checked)} />
              <span>{isAr ? 'تفعيل' : 'Enable'}</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <input value={bankHolder} onChange={(e) => setBankHolder(e.target.value)} placeholder={isAr ? 'اسم صاحب الحساب' : 'Account holder name'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
            <input value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder={isAr ? 'اسم البنك' : 'Bank name'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
            <input value={bankCountry} onChange={(e) => setBankCountry(e.target.value)} placeholder={isAr ? 'الدولة' : 'Country'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
            <input value={bankIban} onChange={(e) => setBankIban(e.target.value)} dir="ltr" placeholder={isAr ? 'رقم IBAN أو رقم الحساب للاستلام' : 'Receiving IBAN or account number'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-mono" />
            <input value={bankSwift} onChange={(e) => setBankSwift(e.target.value.toUpperCase())} dir="ltr" placeholder="SWIFT / BIC (optional)" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-mono" />
            <select value={bankCurrency} onChange={(e) => setBankCurrency(e.target.value as CurrencyCode)} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950">
              {Object.values(CURRENCIES).map((c) => (
                <option key={c.code} value={c.code}>{c.code} — {c.name[lang]}</option>
              ))}
            </select>
            <input value={bankLocalHandle} onChange={(e) => setBankLocalHandle(e.target.value)} dir="ltr" placeholder={isAr ? 'معرّف Instapay أو محفظة محلية (اختياري)' : 'Instapay / local transfer handle (optional)'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
            <input value={bankNote} onChange={(e) => setBankNote(e.target.value)} placeholder={isAr ? 'تعليمات إضافية للعميل' : 'Extra instructions for customer'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 sm:col-span-2" />
          </div>
        </div>

        {/* PAYPAL */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-sm">
                {isAr ? '2. باي بال (PayPal / PayPal.Me — مجاني 0$/شهر)' : '2. PayPal / PayPal.Me ($0/month)'}
              </h3>
              <p className="text-slate-500">
                {isAr ? 'يدفع العميل عبر رابط PayPal.Me أو بريد PayPal ثم يرفع رقم العملية لتؤكد وصول المبلغ.' : 'Customers pay via your PayPal.Me link or PayPal email and submit the transaction ID for your verification.'}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={paypalEnabled} onChange={(e) => setPaypalEnabled(e.target.checked)} />
              <span>{isAr ? 'تفعيل' : 'Enable'}</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <input type="email" value={paypalEmail} onChange={(e) => setPaypalEmail(e.target.value)} dir="ltr" placeholder="yourname@paypal.com" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
            <input type="url" value={paypalMeUrl} onChange={(e) => setPaypalMeUrl(e.target.value)} dir="ltr" placeholder="https://paypal.me/yourusername" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
            <input value={paypalNote} onChange={(e) => setPaypalNote(e.target.value)} placeholder={isAr ? 'ملاحظة للعميل (مثل كتابة رقم الطلب)' : 'Note (e.g. include order number)'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950" />
          </div>
        </div>

        {/* BINANCE PAY / CRYPTO */}
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-sm">
                {isAr ? '3. بينانس باي والعملات الرقمية (Binance Pay / USDT — 0$/شهر)' : '3. Binance Pay & USDT Crypto ($0/month)'}
              </h3>
              <p className="text-slate-500">
                {isAr ? 'استلم المدفوعات العالمية فوراً بدون حدود عبر Binance Pay ID أو عنوان محفظة USDT (TRC20/BEP20).' : 'Accept instant borderless payments via Binance Pay ID or USDT deposit address (TRC20/BEP20).'}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={binanceEnabled} onChange={(e) => setBinanceEnabled(e.target.checked)} />
              <span>{isAr ? 'تفعيل' : 'Enable'}</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input value={binancePayId} onChange={(e) => setBinancePayId(e.target.value)} dir="ltr" placeholder="Binance Pay ID (e.g. 123456789)" className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-mono" />
            <select value={cryptoNetwork} onChange={(e) => setCryptoNetwork(e.target.value as 'TRC20' | 'BEP20' | 'ERC20' | 'BINANCE_PAY')} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950">
              <option value="TRC20">USDT (TRC20)</option>
              <option value="BEP20">USDT (BEP20 / BSC)</option>
              <option value="ERC20">USDT / USDC (ERC20)</option>
              <option value="BINANCE_PAY">Binance Pay ID Only</option>
            </select>
            <input value={walletAddress} onChange={(e) => setWalletAddress(e.target.value)} dir="ltr" placeholder={isAr ? 'عنوان المحفظة (اختياري)' : 'Wallet address (optional)'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 font-mono lg:col-span-2" />
            <input value={binanceNote} onChange={(e) => setBinanceNote(e.target.value)} placeholder={isAr ? 'ملاحظة للعميل (مثل التحقق من الشبكة قبل الإرسال)' : 'Note (e.g. double-check network)'} className="px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950 sm:col-span-2 lg:col-span-4" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-slate-500">
            Daily AI Cap: <span className="font-mono">{formatMoney(settings.dailyAiSpendLimitCents, 'USD')}</span> · Mode: <span className="font-mono">{settings.paymentMode}</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onDownloadBackup} className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer">
              {isAr ? 'نسخة احتياطية JSON' : 'Export JSON Backup'}
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 cursor-pointer">
              {saving ? '...' : isAr ? 'حفظ وتفعيل قنوات الاستلام' : 'Save & activate channels'}
            </button>
          </div>
        </div>
      </form>

      {/* Honest Zero-Cost Stack & Free AI API Guide */}
      <div className="p-5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-sm">
            {isAr ? 'دليل التشغيل المجاني (0$/شهرياً) وحالة الذكاء الاصطناعي' : 'Zero-Cost Free-Tier Stack & AI API Status'}
          </h3>
          <StatusText label={geminiConfigured ? 'GEMINI_READY' : 'KEY_REQUIRED'} tone={geminiConfigured ? 'success' : 'warning'} />
        </div>
        <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 list-disc ps-5">
          <li>
            {isAr
              ? 'مفاتيح الـ Paid API لا يمكن تفعيلها مجاناً أو تجاوز الفوترة فيها، لكن يمكنك العمل مجاناً تماماً على الباقة المجانية من Gemini API داخل Google AI Studio وأدوات التصميم والفيديو داخل المتصفح.'
              : 'Paid-tier APIs cannot be bypassed for free, but you can operate on the official Gemini API free tier plus the built-in zero-cost browser Ad & WebM Video Studio.'}
          </li>
          <li>
            {isAr
              ? 'الاستضافة والسحابة والحماية بدون اشتراك شهري: استخدم Cloudflare Free (DNS + SSL + حماية DDoS + WAF)، مع الحماية المدمجة داخل الخادم (Rate Limiting، قفل التخمين، HMAC-SHA256، سلسلة SHA-256 للسجل المالي) وباقات البداية المجانية في الاستضافة (Render/Firebase Spark).'
              : 'Cloud & Security at $0/mo to start: pair Cloudflare Free (DNS, SSL, DDoS, WAF) with Morgan AI built-in server safeguards (rate limits, lockout, HMAC webhooks, SHA-256 ledger) and free starter hosting tiers until revenue covers scaling.'}
          </li>
        </ul>
      </div>
    </div>
  );
}
