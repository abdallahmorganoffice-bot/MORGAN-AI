import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { signInWithGooglePopup } from '../lib/googleAuth';
import type { PublicUser } from '../shared/types';
import { GoogleSignInButton } from './GoogleSignInButton';

type AuthMode = 'login' | 'register' | 'recover' | 'bootstrap-admin';
type RecoverChannel = 'google' | 'phone' | 'email';

export function AuthView() {
  const {
    lang,
    currency,
    setSession,
    navigate,
    notify,
    adminSetupRequired,
    refreshAuthStatus,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [recoverChannel, setRecoverChannel] = useState<RecoverChannel>('google');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [phoneOtpRequested, setPhoneOtpRequested] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [recoveryMsg, setRecoveryMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setRecoveryMsg('');
    setSubmitting(true);
    try {
      const { accessToken } = await signInWithGooglePopup(lang);
      const res = await apiRequest<{ user: PublicUser; token: string }>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ accessToken, language: lang, currency }),
      });
      setSession(res.user, res.token);
      await refreshAuthStatus();
      notify(
        lang === 'ar' ? `تم تسجيل الدخول بحساب جوجل: ${res.user.name}` : `Signed in with Google as ${res.user.name}`,
        'success',
      );
      navigate(res.user.role === 'CUSTOMER' ? 'dashboard' : 'admin');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
          ? 'تم إلغاء تسجيل الدخول بحساب جوجل أو منع النافذة المنبثقة.'
          : 'Google sign-in was cancelled or blocked. Please allow pop-ups and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleRecover = async () => {
    setError('');
    setRecoveryMsg('');
    setSubmitting(true);
    try {
      const { accessToken } = await signInWithGooglePopup(lang);
      const res = await apiRequest<{ user: PublicUser; token: string }>('/api/auth/google/recover', {
        method: 'POST',
        body: JSON.stringify({ accessToken, newPassword: password || undefined }),
      });
      setSession(res.user, res.token);
      await refreshAuthStatus();
      notify(
        lang === 'ar'
          ? 'تم استرداد حسابك بنجاح عبر جوجل وإلغاء الجلسات القديمة.'
          : 'Account recovered via verified Google account; old sessions revoked.',
        'success',
      );
      navigate(res.user.role === 'CUSTOMER' ? 'dashboard' : 'admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google account recovery failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setRecoveryMsg('');
    setSubmitting(true);

    try {
      if (mode === 'recover') {
        if (recoverChannel === 'email') {
          const res = await apiRequest<{ message: string }>('/api/auth/recover', {
            method: 'POST',
            body: JSON.stringify({ email }),
          });
          setRecoveryMsg(res.message);
          return;
        }
        if (recoverChannel === 'phone') {
          if (!phoneOtpRequested) {
            const res = await apiRequest<{ message: string; smsGatewayConfigured: boolean }>(
              '/api/auth/recover/phone/request',
              {
                method: 'POST',
                body: JSON.stringify({ phoneNumber }),
              },
            );
            setRecoveryMsg(res.message);
            if (res.smsGatewayConfigured) setPhoneOtpRequested(true);
            return;
          }
          const res = await apiRequest<{ user: PublicUser; token: string }>('/api/auth/recover/phone/verify', {
            method: 'POST',
            body: JSON.stringify({ phoneNumber, code: otpCode, newPassword: password }),
          });
          setSession(res.user, res.token);
          notify(
            lang === 'ar' ? 'تم استرداد حسابك برقم الهاتف بنجاح.' : 'Account recovered via linked phone number.',
            'success',
          );
          navigate(res.user.role === 'CUSTOMER' ? 'dashboard' : 'admin');
          return;
        }
        return;
      }

      const endpoint =
        mode === 'bootstrap-admin'
          ? '/api/auth/bootstrap-admin'
          : mode === 'register'
          ? '/api/auth/register'
          : '/api/auth/login';

      const res = await apiRequest<{ user: PublicUser; token: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          language: lang,
          currency,
          referralCode: referralCode || undefined,
          marketingConsent,
        }),
      });

      setSession(res.user, res.token);
      await refreshAuthStatus();
      notify(
        lang === 'ar' ? `مرحباً ${res.user.name}` : `Signed in as ${res.user.name}`,
        'success',
      );
      navigate(res.user.role === 'CUSTOMER' ? 'dashboard' : 'admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'login' && (lang === 'ar' ? 'تسجيل الدخول' : 'Sign in to Morgan AI')}
            {mode === 'register' && (lang === 'ar' ? 'إنشاء حساب عميل' : 'Create customer account')}
            {mode === 'recover' && (lang === 'ar' ? 'استرداد الحساب' : 'Account recovery')}
            {mode === 'bootstrap-admin' && (lang === 'ar' ? 'إعداد حساب المالك لأول مرة' : 'Claim Super Admin account')}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'bootstrap-admin'
              ? lang === 'ar'
                ? 'هذه الخطوة تُنفذ مرة واحدة فقط وتُقفل فوراً بعد إعداد كلمة مرور المالك.'
                : 'One-time setup. This route locks permanently once the owner password is saved.'
              : lang === 'ar'
              ? 'حماية متقدمة: رمز الجلسة ورمز جوجل يبقيان في الذاكرة فقط دون تخزينهما بالمتصفح.'
              : 'Protected session: access tokens stay strictly in memory with brute-force lockout.'}
          </p>
        </div>

        {/* Segmented Mode Switch */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md text-xs font-medium">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); setRecoveryMsg(''); }}
            className={`flex-1 py-1.5 rounded cursor-pointer ${
              mode === 'login' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'دخول' : 'Sign in'}
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); setRecoveryMsg(''); }}
            className={`flex-1 py-1.5 rounded cursor-pointer ${
              mode === 'register' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'تسجيل جديد' : 'Register'}
          </button>
          <button
            type="button"
            onClick={() => { setMode('recover'); setError(''); setRecoveryMsg(''); }}
            className={`flex-1 py-1.5 rounded cursor-pointer ${
              mode === 'recover' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {lang === 'ar' ? 'استرداد' : 'Recover'}
          </button>
        </div>

        {adminSetupRequired && mode !== 'bootstrap-admin' && (
          <div className="p-3.5 rounded-md border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/40 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3">
            <span>
              {lang === 'ar'
                ? 'لم يتم إعداد حساب المدير بعد.'
                : 'No admin account has been claimed yet.'}
            </span>
            <button
              type="button"
              onClick={() => { setMode('bootstrap-admin'); setError(''); }}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              {lang === 'ar' ? 'إعداد الآن' : 'Claim admin'}
            </button>
          </div>
        )}

        {/* Official Google Sign-In Gateway */}
        {(mode === 'login' || mode === 'register') && (
          <div className="space-y-3">
            <GoogleSignInButton
              onClick={handleGoogleSignIn}
              disabled={submitting}
              label={lang === 'ar' ? 'المتابعة باستخدام حساب جوجل' : 'Sign in with Google'}
            />
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>{lang === 'ar' ? 'أو بالبريد وكلمة المرور' : 'OR'}</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
        )}

        {/* Recovery Channel Switcher */}
        {mode === 'recover' && (
          <div className="space-y-4">
            <div className="flex gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => { setRecoverChannel('google'); setError(''); setRecoveryMsg(''); }}
                className={`flex-1 py-2 px-2 rounded border cursor-pointer ${
                  recoverChannel === 'google'
                    ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {lang === 'ar' ? 'حساب جوجل' : 'Google'}
              </button>
              <button
                type="button"
                onClick={() => { setRecoverChannel('phone'); setError(''); setRecoveryMsg(''); setPhoneOtpRequested(false); }}
                className={`flex-1 py-2 px-2 rounded border cursor-pointer ${
                  recoverChannel === 'phone'
                    ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {lang === 'ar' ? 'رقم الهاتف' : 'Phone'}
              </button>
              <button
                type="button"
                onClick={() => { setRecoverChannel('email'); setError(''); setRecoveryMsg(''); }}
                className={`flex-1 py-2 px-2 rounded border cursor-pointer ${
                  recoverChannel === 'email'
                    ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {lang === 'ar' ? 'البريد' : 'Email'}
              </button>
            </div>

            {recoverChannel === 'google' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'استرد حسابك فوراً عبر التحقق من حساب جوجل المرتبط. يمكنك أيضاً إدخال كلمة مرور جديدة اختيارياً لتغييرها وإلغاء كل الجلسات القديمة.'
                    : 'Recover instantly via your verified Google account. Optionally enter a new password to reset it and revoke old sessions.'}
                </p>
                <input
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={lang === 'ar' ? 'كلمة مرور جديدة (اختياري، 8+ أحرف)' : 'New password (optional, 8+ chars)'}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                />
                <GoogleSignInButton
                  onClick={handleGoogleRecover}
                  disabled={submitting}
                  label={lang === 'ar' ? 'استرداد الحساب عبر جوجل' : 'Recover with Google'}
                />
              </div>
            )}
          </div>
        )}

        {!(mode === 'recover' && recoverChannel === 'google') && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === 'register' || mode === 'bootstrap-admin') && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'ar' ? 'الاسم الكامل' : 'Full name'}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {mode === 'recover' && recoverChannel === 'phone' ? (
              <>
                <div>
                  <label htmlFor="auth-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'ar' ? 'رقم الهاتف المربوط (بالصيغة الدولية)' : 'Linked phone number (E.164)'}
                  </label>
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    dir="ltr"
                    placeholder="+966501234567"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                {phoneOtpRequested && (
                  <>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder={lang === 'ar' ? 'رمز التحقق (6 أرقام)' : '6-digit verification code'}
                      dir="ltr"
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={lang === 'ar' ? 'كلمة المرور الجديدة (8+ أحرف)' : 'New password (8+ chars)'}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                    />
                  </>
                )}
              </>
            ) : (
              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'ar' ? 'البريد الإلكتروني' : 'Email address'}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {mode !== 'recover' && (
              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'ar' ? 'كلمة المرور (8 أحرف على الأقل)' : 'Password (min 8 characters)'}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-ref" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'ar' ? 'رمز الإحالة (اختياري)' : 'Referral code (optional)'}
                  </label>
                  <input
                    id="auth-ref"
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                  />
                </div>
                <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingConsent}
                    onChange={(e) => setMarketingConsent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    {lang === 'ar'
                      ? 'أوافق اختيارياً على تلقي تحديثات المنتجات والعروض (يمكن إلغاء الاشتراك في أي وقت).'
                      : 'Optional: send me product updates and offers (consent-based, unsubscribe anytime).'}
                  </span>
                </label>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? lang === 'ar' ? 'جار التنفيذ...' : 'Processing...'
                : mode === 'login'
                ? lang === 'ar' ? 'تسجيل الدخول' : 'Sign in'
                : mode === 'register'
                ? lang === 'ar' ? 'إنشاء الحساب' : 'Create account'
                : mode === 'bootstrap-admin'
                ? lang === 'ar' ? 'تأكيد إعداد المالك' : 'Claim Super Admin'
                : recoverChannel === 'phone'
                ? phoneOtpRequested
                  ? lang === 'ar' ? 'تأكيد الرمز وتغيير كلمة المرور' : 'Verify code & reset password'
                  : lang === 'ar' ? 'طلب رمز استرداد عبر الهاتف' : 'Request phone recovery code'
                : lang === 'ar' ? 'إرسال طلب الاستعادة' : 'Request recovery link'}
            </button>
          </form>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        {recoveryMsg && (
          <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
            {recoveryMsg}
          </div>
        )}
      </div>
    </div>
  );
}
