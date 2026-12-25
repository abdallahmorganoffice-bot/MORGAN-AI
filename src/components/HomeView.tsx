import { useState } from 'react';
import { ArrowRight, Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CURRENCIES } from '../shared/constants';
import { formatMoney } from '../shared/engine';
import { ImageWithFallback } from './UiHelpers';

export function HomeView() {
  const {
    lang,
    setLang,
    currency,
    theme,
    toggleTheme,
    categories,
    services,
    navigate,
    openChatWithOrder,
    tr,
  } = useApp();

  const [showAllCats, setShowAllCats] = useState(false);

  const activeServices = services.filter((s) => s.availability === 'ACTIVE');
  const activeProducts = activeServices.filter((s) => s.itemType === 'digital_product');
  const featuredServices = activeServices.filter((s) => s.featured).slice(0, 4);
  const displayFeatured = featuredServices.length >= 3 ? featuredServices : activeServices.slice(0, 4);
  const displayedCategories = showAllCats ? categories : categories.slice(0, 12);

  const steps = [
    { title: tr('howStep1Title'), desc: tr('howStep1Desc') },
    { title: tr('howStep2Title'), desc: tr('howStep2Desc') },
    { title: tr('howStep3Title'), desc: tr('howStep3Desc') },
    { title: tr('howStep4Title'), desc: tr('howStep4Desc') },
  ];

  return (
    <div className="space-y-20 pb-8">
      {/* Hero Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 lg:pt-14">
        {/* Compact Workspace Utility Row (outside Header 3-zone contract) */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          <span>{tr('heroTrustNote')}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
              className="px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {lang === 'en' ? 'العربية (RTL)' : 'English (LTR)'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{theme === 'light' ? tr('themeDark') : tr('themeLight')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-blue-800 dark:text-blue-400 mb-3">
              {lang === 'ar' ? 'منصة الخدمات الرقمية العالمية' : 'Global Digital Services Platform'}
            </p>
            <h1 className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-[clamp(2.25rem,3.8vw,3.5rem)] leading-[1.12]">
              {tr('heroTitle')}
            </h1>
            <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
              {tr('heroSubtitle')}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('marketplace')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{tr('heroPrimaryCta')}</span>
                <ArrowRight className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => openChatWithOrder()}
                className="inline-flex items-center px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {tr('heroSecondaryCta')}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] sm:min-h-[360px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
              <ImageWithFallback
                src="/src/assets/images/hero_morgan_global_1798136506347.jpg"
                alt={lang === 'ar' ? 'مقر منصة مورغان AI للخدمات الرقمية' : 'Morgan AI global digital services studio'}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column key figures strip below hero split */}
        <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border-t border-b border-slate-200 dark:border-slate-800 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse divide-slate-200 dark:divide-slate-800">
          <div className="py-6 pe-4">
            <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
              {categories.length > 0 ? categories.length : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'فئات تقنية ورقمية عالمية' : 'Global tech & product categories'}
            </div>
          </div>
          <div className="py-6 lg:px-6">
            <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
              {services.length > 0 ? activeServices.length : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'خدمات ومنتجات مفعلة للطلب' : 'Active services & products'}
            </div>
          </div>
          <div className="py-6 pe-4 lg:px-6">
            <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
              {services.length > 0 ? activeProducts.length : '—'}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'منتجات رقمية جاهزة للتنزيل' : 'Downloadable digital products'}
            </div>
          </div>
          <div className="py-6 lg:ps-6">
            <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
              {Object.keys(CURRENCIES).length}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {lang === 'ar' ? 'عملات عالمية مدعومة (أسعار مرجعية)' : 'Global currencies (reference FX)'}
            </div>
          </div>
        </div>
      </section>

      {/* Featured Services Asymmetric Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tr('featuredTitle')}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
              {tr('featuredSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('marketplace')}
            className="text-sm font-medium text-blue-800 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'ar' ? 'عرض كل الخدمات' : 'View full catalog'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {displayFeatured.map((srv, idx) => {
            const cat = categories.find((c) => c.id === srv.categoryId);
            const spanClass = idx === 0 || idx === 3 ? 'md:col-span-7' : 'md:col-span-5';
            return (
              <article
                key={srv.id}
                className={`${spanClass} flex flex-col justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors hover:border-slate-300 dark:hover:border-slate-700`}
              >
                {srv.imageUrl && (
                  <div className="h-48 overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <ImageWithFallback
                      src={srv.imageUrl}
                      alt={srv.name[lang]}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span>{cat?.name[lang] ?? 'Service'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{srv.estimatedDeliveryHours} {tr('hours')}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {lang === 'ar' ? 'مفعل' : 'Active'}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      {srv.name[lang]}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {srv.shortDescription[lang]}
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
                    <span className="font-mono tabular-nums text-base font-semibold text-slate-900 dark:text-white">
                      {formatMoney(srv.priceUsdCents, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('service-detail', { serviceId: srv.id })}
                      className="text-sm font-medium text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {tr('viewDetails')}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Funded-Before-Execution Lifecycle */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-8 sm:p-10">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {tr('howTitle')}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {tr('howSubtitle')}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step) => (
              <div key={step.title} className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Category Index Directory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {lang === 'ar'
              ? `استكشف جميع الفئات (${categories.length} فئة)`
              : `Explore all ${categories.length} global categories`}
          </h2>
          {categories.length > 12 && (
            <button
              type="button"
              onClick={() => setShowAllCats((prev) => !prev)}
              className="text-sm font-medium text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {showAllCats
                ? lang === 'ar' ? 'عرض أقل' : 'Show fewer'
                : lang === 'ar' ? `عرض جميع الفئات (${categories.length})` : `Show all ${categories.length} categories`}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
          {displayedCategories.map((cat) => {
            const count = services.filter((s) => s.categoryId === cat.id && s.availability === 'ACTIVE').length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate('marketplace', { categoryId: cat.id })}
                className="group flex items-baseline justify-between gap-4 py-3 border-b border-slate-200 dark:border-slate-800 text-start cursor-pointer"
              >
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-800 dark:group-hover:text-blue-400 transition-colors">
                  {cat.name[lang]}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  {count} {lang === 'ar' ? 'مفعل' : 'active'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
