import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import { signOutGoogle } from '../lib/googleAuth';
import { resolveLocaleMeta, updateDocumentSeo } from '../lib/seo';
import { CURRENCIES, SUPPORTED_LOCALES } from '../shared/constants';
import { t } from '../shared/i18n';
import type {
  CurrencyCode,
  DigitalService,
  Language,
  PublicUser,
  ServiceCategory,
  ThemeMode,
} from '../shared/types';

export type AppView =
  | 'home'
  | 'marketplace'
  | 'service-detail'
  | 'pricing'
  | 'auth'
  | 'dashboard'
  | 'order-create'
  | 'support'
  | 'admin'
  | 'terms'
  | 'privacy'
  | 'refunds'
  | 'contact'
  | 'how-it-works'
  | 'faq'
  | 'blog'
  | 'affiliate-disclosure';

interface PlatformSettingsPublic {
  platformName: string;
  paymentMode: 'SANDBOX' | 'LIVE';
  livePaymentsEnabled: boolean;
  referralRewardPercent: number;
  supportEmail: string;
  companyLegalName: string;
  payoutStatus: string;
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface AppContextValue {
  view: AppView;
  navigate: (view: AppView, opts?: { serviceId?: string; categoryId?: string }) => void;
  selectedServiceId: string | null;
  selectedCategoryId: string | null;
  lang: Language;
  setLang: (lang: Language) => void;
  worldLocale: string;
  setWorldLocale: (code: string) => void;
  currency: CurrencyCode;
  setCurrency: (currency: CurrencyCode) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  user: PublicUser | null;
  setSession: (user: PublicUser | null, token?: string | null) => void;
  logout: () => void;
  categories: ServiceCategory[];
  services: DigitalService[];
  platformSettings: PlatformSettingsPublic | null;
  refreshCatalog: () => Promise<void>;
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  chatContextOrderId: string | null;
  openChatWithOrder: (orderId?: string) => void;
  notify: (text: string, tone?: 'info' | 'success' | 'error') => void;
  tr: (key: string) => string;
  adminSetupRequired: boolean;
  envAdminConfigured: boolean;
  ownerEmailMasked: string | null;
  refreshAuthStatus: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [view, setView] = useState<AppView>('home');
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [lang, setLangState] = useState<Language>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('morgan_lang') : null;
    return saved === 'ar' ? 'ar' : 'en';
  });
  const [worldLocale, setWorldLocaleState] = useState<string>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('morgan_world_locale') : null;
    if (saved && SUPPORTED_LOCALES.some((l) => l.code === saved)) return saved;
    const savedLang = typeof localStorage !== 'undefined' ? localStorage.getItem('morgan_lang') : null;
    return savedLang === 'ar' ? 'ar' : 'en';
  });
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('morgan_currency') : null;
    return (saved && saved in CURRENCIES ? saved : 'USD') as CurrencyCode;
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('morgan_theme') : null;
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [user, setUser] = useState<PublicUser | null>(null);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<DigitalService[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettingsPublic | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatContextOrderId, setChatContextOrderId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [adminSetupRequired, setAdminSetupRequired] = useState(false);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [ownerEmailMasked, setOwnerEmailMasked] = useState<string | null>(null);

  const notify = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const data = await apiRequest<{
        categories: ServiceCategory[];
        services: DigitalService[];
        settings: PlatformSettingsPublic;
      }>('/api/catalog');
      setCategories(data.categories);
      setServices(data.services);
      setPlatformSettings(data.settings);
    } catch (err) {
      console.error('Failed to load catalog:', err);
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const data = await apiRequest<{
        adminSetupRequired: boolean;
        envAdminConfigured?: boolean;
        ownerEmailMasked?: string | null;
      }>('/api/auth/status');
      setAdminSetupRequired(Boolean(data.adminSetupRequired));
      setEnvAdminConfigured(Boolean(data.envAdminConfigured));
      setOwnerEmailMasked(data.ownerEmailMasked ?? null);
    } catch {
      // Ignore network hiccup on status probe
    }
  }, []);

  useEffect(() => {
    refreshCatalog();
    refreshAuthStatus();
    // Respect URL view/lang parameters on initial load
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    if (urlLang && SUPPORTED_LOCALES.some((l) => l.code === urlLang)) {
      setWorldLocaleState(urlLang);
      setLangState(urlLang === 'ar' ? 'ar' : 'en');
    }
    const urlView = params.get('view') as AppView | null;
    if (
      urlView &&
      [
        'home',
        'marketplace',
        'pricing',
        'support',
        'terms',
        'privacy',
        'refunds',
        'contact',
        'how-it-works',
        'faq',
        'blog',
        'affiliate-disclosure',
        'auth',
      ].includes(urlView)
    ) {
      setView(urlView);
    }
  }, [refreshCatalog, refreshAuthStatus]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('morgan_theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const title =
      lang === 'ar'
        ? 'مورغان AI – منصة الخدمات الرقمية العالمية بالذكاء الاصطناعي'
        : 'Morgan AI – Global AI Digital Services Marketplace';
    const desc =
      lang === 'ar'
        ? 'اكتشف واطلب الخدمات الإلكترونية والتقنية والمنتجات الرقمية العالمية متعددة اللغات مع حماية التمويل قبل التنفيذ ودردشة فورية داخل المنصة.'
        : 'Discover, fund, and receive AI-powered electronic services, technical solutions, and digital products worldwide in English and Arabic.';
    updateDocumentSeo({ title, description: desc, lang, worldLocale });
    try {
      localStorage.setItem('morgan_lang', lang);
      localStorage.setItem('morgan_world_locale', worldLocale);
    } catch {
      // Ignore
    }
  }, [lang, worldLocale, view]);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    setWorldLocaleState(next);
  }, []);

  const setWorldLocale = useCallback(
    (code: string) => {
      const meta = resolveLocaleMeta(code);
      setWorldLocaleState(meta.code);
      setLangState(meta.code === 'ar' ? 'ar' : 'en');
      if (user) {
        void apiRequest('/api/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferredResponseLanguage: meta.name }),
        }).catch(() => {});
      }
    },
    [user],
  );
  const setCurrency = useCallback((next: CurrencyCode) => {
    setCurrencyState(next);
    try {
      localStorage.setItem('morgan_currency', next);
    } catch {
      // Ignore
    }
  }, []);
  const toggleTheme = useCallback(() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light')), []);

  const setSession = useCallback((nextUser: PublicUser | null, token?: string | null) => {
    setUser(nextUser);
    if (token !== undefined) setAuthToken(token);
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    void signOutGoogle();
    setUser(null);
    setView('home');
    notify(lang === 'ar' ? 'تم تسجيل الخروج بنجاح.' : 'Signed out safely.', 'info');
  }, [lang, notify]);

  const navigate = useCallback((next: AppView, opts?: { serviceId?: string; categoryId?: string }) => {
    if (opts?.serviceId !== undefined) setSelectedServiceId(opts.serviceId);
    if (opts?.categoryId !== undefined) setSelectedCategoryId(opts.categoryId);
    else if (next === 'marketplace' && opts?.categoryId === undefined) setSelectedCategoryId(null);
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openChatWithOrder = useCallback((orderId?: string) => {
    setChatContextOrderId(orderId || null);
    setChatOpen(true);
  }, []);

  const tr = useCallback((key: string) => t(lang, key), [lang]);

  return (
    <AppContext.Provider
      value={{
        view,
        navigate,
        selectedServiceId,
        selectedCategoryId,
        lang,
        setLang,
        worldLocale,
        setWorldLocale,
        currency,
        setCurrency,
        theme,
        toggleTheme,
        user,
        setSession,
        logout,
        categories,
        services,
        platformSettings,
        refreshCatalog,
        chatOpen,
        setChatOpen,
        chatContextOrderId,
        openChatWithOrder,
        notify,
        tr,
        adminSetupRequired,
        envAdminConfigured,
        ownerEmailMasked,
        refreshAuthStatus,
      }}
    >
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[min(92vw,420px)] pointer-events-none"
        >
          {toasts.map((item) => (
            <div
              key={item.id}
              className={`pointer-events-auto px-4 py-3 text-sm rounded-lg border shadow-sm ${
                item.tone === 'error'
                  ? 'bg-red-50 dark:bg-red-950/90 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
                  : item.tone === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
              }`}
            >
              {item.text}
            </div>
          ))}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
