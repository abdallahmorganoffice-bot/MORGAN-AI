import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useApp, type AppView } from '../context/AppContext';

type PublicPageKind = Extract<AppView, 'how-it-works' | 'faq' | 'blog' | 'affiliate-disclosure'>;

export function PublicPagesView({ page }: { page: PublicPageKind }) {
  const { lang, navigate, openChatWithOrder } = useApp();
  const isAr = lang === 'ar';
  const [openFaq, setOpenFaq] = useState<number>(0);

  if (page === 'how-it-works') {
    const steps = [
      {
        num: '01',
        titleEn: 'Browse & pick an active service',
        titleAr: 'تصفح واختر خدمة مفعّلة',
        descEn:
          'Only services passing our 7-point checklist (workflow, provider, pricing, cost, quality checks, failure handling, and safety review) are purchasable. Custom requests create a quote awaiting owner approval.',
        descAr:
          'لا يمكن شراء أي خدمة إلا بعد اجتيازها شروط التفعيل السبعة (سير العمل، المزود، التسعير، التكلفة، الجودة، معالجة الأعطال، والمراجعة القانونية). الطلبات المخصصة تُنشئ عرض سعر ينتظر موافقة المالك.',
      },
      {
        num: '02',
        titleEn: 'Try a short free preview (where available)',
        titleAr: 'جرّب معاينة قصيرة مجانية (عند توفرها)',
        descEn:
          'Verified accounts receive one limited preview per service before paying. The server sends only the preview snippet to your browser; the full deliverable stays locked until payment is verified.',
        descAr:
          'يحصل الحساب الموثّق على معاينة قصيرة واحدة لكل خدمة قبل الدفع. يرسل الخادم المعاينة فقط للمتصفح بينما يبقى المخرج الكامل محمياً حتى تأكيد الدفع.',
      },
      {
        num: '03',
        titleEn: 'Pay via TEST Sandbox or owner-verified channels',
        titleAr: 'ادفع عبر الوضع التجريبي أو قنوات المالك الموثّقة',
        descEn:
          'Version 1 runs in zero-spend Sandbox TEST mode with no live card collection. Optional direct bank transfer, PayPal.Me, or Binance Pay submissions wait in PAYMENT_VERIFICATION until the owner confirms receipt.',
        descAr:
          'تعمل النسخة الأولى بوضع الاختبار المجاني TEST دون تحصيل بيانات بطاقات. تحويلات البنك أو PayPal.Me أو Binance Pay تبقى في حالة مراجعة حتى يؤكد المالك استلام المبلغ.',
      },
      {
        num: '04',
        titleEn: 'Produce, review & deliver text results',
        titleAr: 'تنفيذ ومراجعة جودة وتسليم نصي',
        descEn:
          'Once funded and cost-reserved in the append-only ledger, our Supervisor routes work to specialized AI agents and runs QA checks. Version 1 delivers clean text/Markdown results stored safely without requiring paid file storage.',
        descAr:
          'بعد التمويل وحجز التكلفة في السجل المالي، يوجّه المشرف العمل لوكلاء الذكاء الاصطناعي مع فحص الجودة. النسخة الأولى تسلّم مخرجات نصية/Markdown منظمة بدون اشتراك تخزين مدفوع.',
      },
      {
        num: '05',
        titleEn: 'One included revision & human escalation',
        titleAr: 'تعديل واحد مشمول وتصعيد بشري',
        descEn:
          'Each delivered order includes one revision request inside the platform. Complaints, disputes, or refund requests escalate directly to the owner through our in-site live chat.',
        descAr:
          'يشمل كل طلب مسلّم تعديلاً واحداً مجانياً داخل المنصة. الشكاوى والنزاعات وطلبات الاسترداد تُصعَّد مباشرة للمالك عبر الدردشة الداخلية.',
      },
    ];

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'كيف تعمل منصة مورغان AI' : 'How Morgan AI Works'}
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            {isAr
              ? 'مسار واضح وآمن يحمي ميزانيتك ويضمن عدم بدء التنفيذ قبل التحقق من الدفع وحجز التكلفة.'
              : 'A transparent funded-before-execution workflow that protects both customers and operating margins.'}
          </p>
        </div>

        <ol className="space-y-4">
          {steps.map((s) => (
            <li
              key={s.num}
              className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex gap-5"
            >
              <span className="font-mono text-lg font-bold text-blue-800 dark:text-blue-400 shrink-0">
                {s.num}
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {isAr ? s.titleAr : s.titleEn}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {isAr ? s.descAr : s.descEn}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('marketplace')}
            className="px-5 py-2.5 text-sm font-medium text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 cursor-pointer"
          >
            {isAr ? 'تصفح الخدمات' : 'Browse services'}
          </button>
          <button
            type="button"
            onClick={() => openChatWithOrder()}
            className="px-5 py-2.5 text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {isAr ? 'افتح الدردشة الداخلية' : 'Open live support'}
          </button>
        </div>
      </div>
    );
  }

  if (page === 'faq') {
    const items = [
      {
        qEn: 'Is live card payment enabled right now?',
        qAr: 'هل الدفع بالبطاقات البنكية مفعّل حالياً؟',
        aEn: 'No. Version 1 operates in clearly labelled Sandbox TEST mode with zero card data collected. Direct bank transfer, PayPal.Me, and Binance Pay options only appear after the owner configures and enables them, and every manual transfer waits for owner verification.',
        aAr: 'لا. تعمل النسخة الأولى في وضع الاختبار TEST دون جمع أي بيانات بطاقات. خيارات التحويل البنكي وPayPal.Me وBinance Pay لا تظهر إلا بعد تفعيلها من المالك وتحتاج تأكيد وصول المبلغ يدوياً.',
      },
      {
        qEn: 'How is my text handled by AI on the free tier?',
        qAr: 'كيف تُعالج نصوصي عبر الذكاء الاصطناعي في الباقة المجانية؟',
        aEn: 'Text you submit is processed by our server-side AI provider. On free/starter provider tiers, prompts may be used by the provider to improve its products. Please do not submit passwords, national IDs, banking secrets, or confidential contracts.',
        aAr: 'تُعالج النصوص عبر مزوّد الذكاء الاصطناعي من جهة الخادم فقط. في الباقات المجانية قد يستخدم المزوّد المدخلات لتحسين منتجاته، لذلك نرجو عدم إرسال كلمات مرور أو هويات أو بيانات بنكية أو أسرار حساسة.',
      },
      {
        qEn: 'Can I upload files or attachments?',
        qAr: 'هل يمكنني رفع ملفات أو مرفقات حالياً؟',
        aEn: 'File uploads are disabled in Version 1 to keep the platform at zero hosting spend without paid Firebase Storage. All deliverables are clean text/Markdown stored inside your account.',
        aAr: 'رفع الملفات معطّل في النسخة الأولى للحفاظ على تكلفة $0 بدون تخزين سحابي مدفوع. جميع المخرجات تُسلَّم بصيغة نصية/Markdown منظمة داخل حسابك.',
      },
      {
        qEn: 'What if I am not happy with the deliverable?',
        qAr: 'ماذا لو لم أكن راضياً عن المخرج المسلّم؟',
        aEn: 'Every delivered order includes one free revision. If quality criteria are still not met or a technical failure occurs, you may request a refund review directly from your dashboard or via internal chat.',
        aAr: 'يشمل كل طلب مسلّم تعديلاً واحداً مجانياً. وإذا لم تتحقق معايير الجودة أو حدث عطل تقني، يمكنك طلب مراجعة أو استرداد مباشرة من لوحة التحكم أو الدردشة الداخلية.',
      },
      {
        qEn: 'Why are some services marked "Awaiting config"?',
        qAr: 'لماذا بعض الخدمات تظهر «بانتظار المزوّد»؟',
        aEn: 'We strictly block purchases for any service missing a configured provider, verified cost estimate, quality checklist, or failure handling. You can ask support for a custom quote.',
        aAr: 'نمنع شراء أي خدمة ينقصها مزود مفعّل أو تكلفة محسوبة أو قائمة جودة أو معالجة أعطال. يمكنك مراسلة الدعم لطلب عرض سعر مخصص.',
      },
    ];

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}
          </h1>
          <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
            {isAr
              ? 'إجابات صريحة حول الدفع، المعاينة، الخصوصية، والباقة المجانية.'
              : 'Clear answers about payments, previews, privacy, and zero-spend operation.'}
          </p>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
          {items.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.qEn}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenFaq(expanded ? -1 : idx)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-4 text-start font-medium text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                >
                  <span>{isAr ? item.qAr : item.qEn}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
                  />
                </button>
                {expanded && (
                  <p className="px-6 pb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {isAr ? item.aAr : item.aEn}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (page === 'blog') {
    const posts = [
      {
        id: 'guide-product-titles',
        date: '2026-12-25',
        titleEn: 'Writing Arabic & English Product Titles That Convert Online Buyers',
        titleAr: 'كتابة عناوين وأوصاف منتجات بالعربية والإنجليزية ترفع المبيعات',
        summaryEn:
          'Online shoppers scan titles in under two seconds. Lead with the primary product noun, include material/size/model, keep Arabic RTL phrasing natural instead of literal word-for-word translation, and pair with 5 benefit-led bullet points.',
        summaryAr:
          'يفحص المشتري العنوان في أقل من ثانيتين. ابدأ باسم المنتج الرئيسي وأضف المواصفات المهمة (الخامة/المقاس/الطراز)، واكتب عربية طبيعية بدلاً من الترجمة الحرفية مع 5 نقاط توضّح الفائدة المباشرة.',
        ctaServiceId: 'srv-ecommerce-catalog',
      },
      {
        id: 'guide-zero-spend-ai',
        date: '2026-12-25',
        titleEn: 'How to Launch a Digital Services Platform at $0/Month Safely',
        titleAr: 'كيف تطلق منصة خدمات رقمية بأمان بتكلفة 0 دولار شهرياً',
        summaryEn:
          'Avoid surprise cloud bills by disabling paid file storage in v1, capping daily AI usage, using funded-before-execution order verification, and keeping live card gateways disabled until you have an approved merchant account.',
        summaryAr:
          'تجنّب الفواتير المفاجئة عبر تعطيل التخزين السحابي المدفوع في النسخة الأولى، وتحديد سقف يومي للذكاء الاصطناعي، وتطبيق قاعدة التمويل قبل التنفيذ، وعدم تفعيل بوابات البطاقات الحية قبل امتلاك حساب تاجر معتمد.',
      },
    ];

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'المدونة والأدلة العملية' : 'Blog & Practical Guides'}
          </h1>
          <p className="mt-2 text-base text-slate-600 dark:text-slate-400">
            {isAr
              ? 'مقالات عملية أصلية لتحسين متجرك الإلكتروني وتشغيل خدماتك الرقمية بأقل تكلفة.'
              : 'Original guides on bilingual e-commerce listings and safe zero-spend AI operations.'}
          </p>
        </div>

        <div className="space-y-6">
          {posts.map((post) => (
            <article
              key={post.id}
              className="p-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3"
            >
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">{post.date}</div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {isAr ? post.titleAr : post.titleEn}
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {isAr ? post.summaryAr : post.summaryEn}
              </p>
              {post.ctaServiceId && (
                <button
                  type="button"
                  onClick={() => navigate('service-detail', { serviceId: post.ctaServiceId })}
                  className="text-sm font-medium text-blue-800 dark:text-blue-400 hover:underline cursor-pointer pt-1"
                >
                  {isAr ? 'اطّلع على الخدمة المرتبطة ←' : 'View related service →'}
                </button>
              )}
            </article>
          ))}
        </div>
      </div>
    );
  }

  // affiliate-disclosure
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
        {isAr ? 'إفصاح التسويق بالعمولة' : 'Affiliate Disclosure'}
      </h1>
      <div className="space-y-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isAr ? 'الوضع الحالي: التوصيات مخفية حتى اكتمال التصاريح' : 'Current Status: Hidden Until Configured'}
          </h2>
          <p>
            {isAr
              ? 'روابط التوصيات إلى Amazon.ae و noon تبقى مخفية وغير منشورة حتى يقوم مالك المنصة بإدخال معرّفات العمولة الخاصة به وتأكيد رقم تصريح المعلن المطلوب (مثل تصريح الإمارات عند الاستهداف الإعلاني).'
              : 'Product recommendation listings linking to Amazon.ae and noon remain hidden and unpublished until the platform owner configures valid affiliate IDs and confirms any required advertiser permit (including the UAE advertiser permit when applicable).'}
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isAr ? 'الشفافية والالتزام بقواعد البرامج' : 'Transparency & Program Compliance'}
          </h2>
          <p>
            {isAr
              ? 'عند تفعيل التوصيات مستقبلاً، قد تحصل المنصة على عمولة صغيرة من الشراء المؤهل دون أي تكلفة إضافية على المشتري. نلتزم بعدم سحب البيانات آلياً (Scraping)، وعدم نسخ صور أو مراجعات المتاجر، وعدم اختلاق أي أسعار.'
              : 'When affiliate recommendations are published, Morgan AI may earn a qualifying commission at no extra cost to you. We never scrape third-party listings, never copy store images or reviews, and never invent product prices.'}
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isAr ? 'احتساب الأرباح الحقيقية فقط' : 'Verified Earnings Only'}
          </h2>
          <p>
            {isAr
              ? 'لا تُقدّر أرباح العمولة من عدد النقرات؛ بل تُسجّل فقط من تقارير البرامج الرسمية التي يدخلها أو يستوردها المالك.'
              : 'Affiliate earnings are never guessed from click counts; only verified figures entered or imported from official program reports appear in owner reports.'}
          </p>
        </section>
      </div>
    </div>
  );
}
