import React, { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useApp, type AppView } from '../context/AppContext';
import { CURRENCIES, SUPPORTED_LOCALES } from '../shared/constants';
import { isStaffRole } from '../shared/engine';
import type { CurrencyCode } from '../shared/types';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    view,
    navigate,
    lang,
    worldLocale,
    setWorldLocale,
    currency,
    setCurrency,
    theme,
    toggleTheme,
    user,
    tr,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: AppView; label: string }[] = [
    { id: 'marketplace', label: tr('navMarketplace') },
    { id: 'pricing', label: tr('navPricing') },
    { id: 'support', label: tr('navSupport') },
    { id: 'dashboard', label: tr('navDashboard') },
    ...(user && isStaffRole(user.role)
      ? [{ id: 'admin' as AppView, label: tr('navAdmin') }]
      : [{ id: 'admin' as AppView, label: tr('navAdmin') }]),
  ];

  const handleNav = (id: AppView) => {
    setMobileMenuOpen(false);
    navigate(id);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single clean wordmark */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            {tr('brand')}
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer border-b ${
                  view === item.id
                    ? 'text-slate-900 dark:text-white border-blue-800 dark:border-blue-400'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav(user ? 'marketplace' : 'auth')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? tr('getStarted') : tr('signIn')}
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-4 space-y-2 shadow-sm">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`block w-full text-start px-3 py-2.5 text-sm font-medium rounded-md cursor-pointer ${
                  view === item.id
                    ? 'bg-slate-100 dark:bg-slate-800 text-blue-800 dark:text-blue-400'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNav(user ? 'marketplace' : 'auth')}
              className="block w-full text-center mt-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer"
            >
              {user ? tr('getStarted') : tr('signIn')}
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2 space-y-3">
              <div className="font-display text-base font-bold text-slate-900 dark:text-white">
                {tr('brand')}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
                {tr('footerTagline')}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>{tr('languageLabel')}</span>
                  <select
                    aria-label="Select world language"
                    value={worldLocale}
                    onChange={(e) => setWorldLocale(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer max-w-[210px]"
                  >
                    <optgroup label={lang === 'ar' ? 'اللغات الأساسية للواجهة' : 'Full UI Languages'}>
                      <option value="en">English (LTR)</option>
                      <option value="ar">العربية (RTL)</option>
                    </optgroup>
                    <optgroup label={lang === 'ar' ? 'كل لغات العالم (اتجاه + ردود AI)' : 'World Languages (RTL/LTR + AI Replies)'}>
                      {SUPPORTED_LOCALES.filter((l) => l.code !== 'en' && l.code !== 'ar').map((loc) => (
                        <option key={loc.code} value={loc.code}>
                          {loc.name} ({loc.dir.toUpperCase()})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span>{tr('currencyLabel')}</span>
                  <select
                    aria-label="Select currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    {Object.values(CURRENCIES).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                  <span>{theme === 'light' ? tr('themeDark') : tr('themeLight')}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="font-semibold text-slate-900 dark:text-white">{tr('navMarketplace')}</div>
              <div className="flex flex-col items-start gap-2 text-slate-600 dark:text-slate-400">
                <button type="button" onClick={() => navigate('marketplace')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {tr('navMarketplace')}
                </button>
                <button type="button" onClick={() => navigate('pricing')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {tr('navPricing')}
                </button>
                <button type="button" onClick={() => navigate('support')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {tr('navSupport')}
                </button>
                <button type="button" onClick={() => navigate('dashboard')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {tr('navDashboard')}
                </button>
                <button type="button" onClick={() => navigate('how-it-works')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {lang === 'ar' ? 'كيف تعمل المنصة' : 'How it works'}
                </button>
                <button type="button" onClick={() => navigate('blog')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {lang === 'ar' ? 'المدونة' : 'Blog'}
                </button>
                <button type="button" onClick={() => navigate('faq')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {lang === 'ar' ? 'الأسئلة الشائعة' : 'FAQ'}
                </button>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="font-semibold text-slate-900 dark:text-white">{tr('policiesHeading')}</div>
              <div className="flex flex-col items-start gap-2 text-slate-600 dark:text-slate-400">
                <button type="button" onClick={() => navigate('terms')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {tr('legalTerms')}
                </button>
                <button type="button" onClick={() => navigate('privacy')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {tr('legalPrivacy')}
                </button>
                <button type="button" onClick={() => navigate('refunds')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {tr('legalRefunds')}
                </button>
                <button type="button" onClick={() => navigate('affiliate-disclosure')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {lang === 'ar' ? 'إفصاح التسويق بالعمولة' : 'Affiliate disclosure'}
                </button>
                <button type="button" onClick={() => navigate('contact')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  {tr('legalContact')}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>© 2026 Morgan AI. {tr('allRights')}</span>
            <span>{SUPPORTED_LOCALES.length} world languages · RTL/LTR · {Object.keys(CURRENCIES).length} reference currencies</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
