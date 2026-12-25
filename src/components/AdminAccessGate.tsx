import React, { useState } from 'react';
import { ShieldCheck, Lock, LogOut, ArrowRight, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { signInWithGooglePopup } from '../lib/googleAuth';
import { isStaffRole } from '../shared/engine';
import type { PublicUser } from '../shared/types';
import { GoogleSignInButton } from './GoogleSignInButton';

export function AdminAccessGate() {
  const {
    lang,
    currency,
    user,
    setSession,
    logout,
    navigate,
    notify,
    refreshAuthStatus,
    ownerEmailMasked,
    adminSetupRequired,
  } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isAr = lang === 'ar';

  const handleGoogleOwnerSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      const { accessToken } = await signInWithGooglePopup(lang);
      const res = await apiRequest<{ user: PublicUser; token: string }>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ accessToken, language: lang, currency }),
      });
      setSession(res.user, res.token);
      await refreshAuthStatus();

      if (isStaffRole(res.user.role)) {
        notify(
          isAr
            ? `تم التحقق من صلاحيات المالك: ${res.user.name}`
            : `Owner access verified for ${res.user.name}`,
          'success',
        );
      } else {
        setError(
          isAr
            ? `الحساب (${res.user.email}) غير مرتبط بصلاحيات المالك أو الإدارة. اختر حساب جوجل الخاص بالمالك.`
            : `The Google account (${res.user.email}) does not have owner or staff permissions. Please choose the owner Google account.`,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'تعذر إتمام تسجيل الدخول بجوجل. يرجى المحاولة مرة أخرى.'
          : 'Google sign-in could not be completed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOwnerPasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: PublicUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSession(res.user, res.token);
      await refreshAuthStatus();

      if (isStaffRole(res.user.role)) {
        notify(
          isAr ? `مرحباً بمالك المنصة: ${res.user.name}` : `Signed in to admin console as ${res.user.name}`,
          'success',
        );
      } else {
        setError(
          isAr
            ? `الحساب (${res.user.email}) مسجل كعميل ولا يملك صلاحيات لوحة الإدارة.`
            : `The account (${res.user.email}) is a customer account without admin console permissions.`,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'بيانات الدخول غير صحيحة.'
          : 'Invalid email or password.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="max-w-lg mx-auto px-4 py-14">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 space-y-6">
        <div className="space-y-2.5">
          <div className="w-11 h-11 rounded-lg bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {isAr ? 'وصول مقيد — لوحة تحكم المالك' : 'Restricted admin console'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {isAr
              ? 'هذه اللوحة مربوطة أمنياً من الخادم بحساب المالك الموثق فقط. سجّل الدخول بحساب جوجل المرتبط بالمالك أو بالبريد الإلكتروني وكلمة المرور لفتح الإدارة فوراً.'
              : 'Server-side RBAC binds this console strictly to the verified platform owner account and authorized staff. Sign in with the owner Google account or email and password to continue.'}
          </p>
        </div>

        {ownerEmailMasked && (
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
            <Lock className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
            <span>
              {isAr ? 'بريد المالك المربوط بالمنصة:' : 'Bound owner account:'}{' '}
              <span dir="ltr" className="font-mono font-semibold text-slate-900 dark:text-white">
                {ownerEmailMasked}
              </span>
            </span>
          </div>
        )}

        {user && !isStaffRole(user.role) && (
          <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-semibold">
                {isAr ? 'الحساب الحالي ليس حساب المالك' : 'Current session lacks admin access'}
              </div>
              <div>
                {isAr
                  ? `أنت مسجل حالياً بحساب ${user.email}. استخدم زر جوجل أدناه للتبديل إلى حساب المالك.`
                  : `You are signed in as ${user.email}. Use Google sign-in below to switch to the owner account.`}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/50 shrink-0 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>{isAr ? 'خروج' : 'Sign out'}</span>
            </button>
          </div>
        )}

        {/* Primary Owner Access: Official Google Sign-In */}
        <div className="space-y-3">
          <GoogleSignInButton
            onClick={handleGoogleOwnerSignIn}
            disabled={submitting}
            label={isAr ? 'تسجيل الدخول بجوجل (حساب المالك)' : 'Sign in with Google (Owner)'}
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
            {isAr
              ? 'يتم التحقق من هوية جوجل من الخادم مباشرة ومنح صلاحيات SUPER_ADMIN لحساب المالك فقط.'
              : 'Google identity is verified server-side and grants SUPER_ADMIN access strictly to the owner email.'}
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span>{isAr ? 'أو بالبريد وكلمة المرور' : 'OR WITH EMAIL & PASSWORD'}</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <form onSubmit={handleOwnerPasswordSignIn} className="space-y-3.5">
          <div>
            <label
              htmlFor="admin-gate-email"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {isAr ? 'البريد الإلكتروني للمالك أو الموظف' : 'Owner or staff email'}
            </label>
            <input
              id="admin-gate-email"
              type="email"
              required
              autoComplete="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@domain.com"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="admin-gate-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {isAr ? 'كلمة المرور' : 'Password'}
            </label>
            <input
              id="admin-gate-password"
              type="password"
              required
              minLength={8}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? isAr
                ? 'جار التحقق من الصلاحيات...'
                : 'Verifying access...'
              : isAr
              ? 'فتح لوحة الإدارة'
              : 'Unlock admin console'}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 leading-relaxed"
          >
            {error}
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-xs">
          <button
            type="button"
            onClick={() => navigate('auth')}
            className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
          >
            {adminSetupRequired
              ? isAr
                ? 'إعداد المالك لأول مرة أو الاسترداد'
                : 'First-run owner setup or recovery'
              : isAr
              ? 'استرداد الحساب عبر جوجل أو الهاتف'
              : 'Recover account via Google or phone'}
          </button>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <BackIcon className="w-3.5 h-3.5" />
            <span>{isAr ? 'العودة للرئيسية' : 'Back home'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
