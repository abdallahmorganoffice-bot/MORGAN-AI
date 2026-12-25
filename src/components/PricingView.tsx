import { useApp } from '../context/AppContext';
import { formatMoney } from '../shared/engine';

export function PricingView() {
  const { lang, currency, categories, services, navigate, tr } = useApp();
  const activeServices = services.filter((s) => s.availability === 'ACTIVE');
  const minActivePriceCents = activeServices.length > 0
    ? Math.min(...activeServices.map((s) => s.priceUsdCents))
    : 1500;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
      <div className="max-w-2xl">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          {tr('pricingTitle')}
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
          {tr('pricingSubtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            title: lang === 'ar' ? 'اكتشاف واستشارة مجانية' : 'Guest discovery',
            price: formatMoney(0, currency),
            desc:
              lang === 'ar'
                ? 'للزوار الذين يتصفحون الخدمات والمنتجات والأسعار قبل إنشاء الطلب.'
                : 'For visitors evaluating services, digital products, and requirements.',
            items: [
              lang === 'ar' ? `تصفح ${categories.length} فئة عالمية` : `Browse all ${categories.length} global categories`,
              lang === 'ar' ? 'تسعير بـ 6 عملات عالمية' : 'Live conversion across 6 currencies',
              lang === 'ar' ? 'دعم عربي وإنجليزي كامل' : 'Full Arabic RTL & English LTR UI',
            ],
            cta: tr('heroPrimaryCta'),
            action: () => navigate('marketplace'),
          },
          {
            title: lang === 'ar' ? 'الدفع لكل طلب ممول' : 'Per-order funded execution',
            price: `${lang === 'ar' ? 'يبدأ من ' : 'From '}${formatMoney(minActivePriceCents, currency)}`,
            desc:
              lang === 'ar'
                ? 'للعملاء والشركات بدون اشتراك شهري إلزامي.'
                : 'For individuals and teams paying strictly per completed scope.',
            items: [
              lang === 'ar' ? 'تحقق من الدفع قبل التنفيذ' : 'Server-side cleared funding check',
              lang === 'ar' ? 'مراجعة جودة قبل التسليم' : 'Automated QA verification before delivery',
              lang === 'ar' ? 'دردشة داخلية وتصعيد بشري' : 'Native live chat & human escalation',
            ],
            cta: tr('navMarketplace'),
            action: () => navigate('marketplace'),
          },
          {
            title: lang === 'ar' ? 'نطاقات مخصصة للمؤسسات' : 'Custom multi-agent scope',
            price: `${lang === 'ar' ? 'يبدأ من ' : 'From '}${formatMoney(11900, currency)}`,
            desc:
              lang === 'ar'
                ? 'للمشاريع المركبة التي تتطلب أكثر من وكيل ومراجعة المشرف.'
                : 'For bespoke projects coordinated by Morgan Supervisor.',
            items: [
              lang === 'ar' ? 'تخطيط نطاق متعدد الوكلاء' : 'Multi-agent production orchestration',
              lang === 'ar' ? 'سجل تدقيق وتقارير تكلفة' : 'Immutable ledger & receipt history',
              lang === 'ar' ? 'قابل للاسترداد قبل حجز التكلفة' : 'Cancelable prior to cost reservation',
            ],
            cta: tr('orderService'),
            action: () => navigate('service-detail', { serviceId: 'srv-custom-scope' }),
          },
        ].map((tier) => (
          <div
            key={tier.title}
            className="flex flex-col justify-between p-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {tier.title}
              </h2>
              <div className="mt-3 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                {tier.price}
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{tier.desc}</p>
              <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {tier.items.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={tier.action}
              className="mt-8 w-full py-2.5 px-4 text-sm font-medium bg-blue-800 dark:bg-blue-600 text-white rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 transition-colors cursor-pointer"
            >
              {tier.cta}
            </button>
          </div>
        ))}
      </div>

      {/* Transparent Rate Card Table */}
      <section>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-4">
          {lang === 'ar' ? 'جدول أسعار الخدمات المفعلة' : 'Active service rate card'}
        </h2>
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="text-start py-3 px-4 font-medium">{lang === 'ar' ? 'العنصر' : 'Item'}</th>
                <th className="text-start py-3 px-4 font-medium">{lang === 'ar' ? 'النوع' : 'Type'}</th>
                <th className="text-start py-3 px-4 font-medium">{tr('formatLabel')}</th>
                <th className="text-end py-3 px-4 font-medium">{tr('deliveryTime')}</th>
                <th className="text-end py-3 px-4 font-medium">{lang === 'ar' ? 'السعر' : 'Price'}</th>
                <th className="text-end py-3 px-4 font-medium">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeServices.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{s.name[lang]}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {s.itemType === 'digital_product' ? tr('itemTypeProduct') : tr('itemTypeService')}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400"><bdi dir="ltr">{s.deliveryFormat}</bdi></td>
                  <td className="py-3 px-4 text-end font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {s.estimatedDeliveryHours}h
                  </td>
                  <td className="py-3 px-4 text-end font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                    {formatMoney(s.priceUsdCents, currency)}
                  </td>
                  <td className="py-3 px-4 text-end">
                    <button
                      type="button"
                      onClick={() => navigate('service-detail', { serviceId: s.id })}
                      className="text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {tr('viewDetails')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
