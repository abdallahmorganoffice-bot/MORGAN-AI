import { useApp, type AppView } from '../context/AppContext';

export function LegalView({ page }: { page: Extract<AppView, 'terms' | 'privacy' | 'refunds' | 'contact'> }) {
  const { lang, platformSettings, openChatWithOrder } = useApp();

  const content: Record<typeof page, { titleEn: string; titleAr: string; sections: { hEn: string; hAr: string; bEn: string; bAr: string }[] }> = {
    terms: {
      titleEn: 'Terms & Conditions',
      titleAr: 'الشروط والأحكام',
      sections: [
        {
          hEn: '1. Platform Scope',
          hAr: '1. نطاق المنصة',
          bEn: 'Morgan AI provides digital services executed through specialized AI workflows with optional human review. Only services marked Active after passing all 7 operational checks may be ordered.',
          bAr: 'تقدم منصة مورغان AI خدمات رقمية عبر مسارات ذكاء اصطناعي متخصصة مع مراجعة بشرية اختيارية. لا يمكن طلب أي خدمة قبل اجتيازها شروط التفعيل السبعة.',
        },
        {
          hEn: '2. Funded-Before-Execution',
          hAr: '2. سياسة التمويل قبل التنفيذ',
          bEn: 'Production never starts until cleared payment is confirmed server-side and required execution costs are reserved in our internal ledger. Internal reservations are accounting controls, not legally regulated escrow.',
          bAr: 'لا يبدأ الإنتاج قبل التحقق من الدفع المُحصّل عبر الخادم وحجز التكاليف في السجل الداخلي. هذا الحجز إجراء محاسبي داخلي وليس ضماناً مصرفياً منظماً قانونياً.',
        },
        {
          hEn: '3. Acceptable Use & Optional Referrals',
          hAr: '3. الاستخدام المقبول والإحالات الاختيارية',
          bEn: 'Self-referrals, spam, automated abuse, and prompt injection attempts are prohibited. Sharing referral links is completely optional and never required to receive a purchased service.',
          bAr: 'يُحظر التلاعب بالإحالات أو الرسائل المزعجة أو محاولات الاختراق. مشاركة روابط الإحالة اختيارية تماماً ولا يُشترط نشرها لاستلام الخدمة.',
        },
      ],
    },
    privacy: {
      titleEn: 'Privacy Policy',
      titleAr: 'سياسة الخصوصية',
      sections: [
        {
          hEn: '1. Customer Data Isolation',
          hAr: '1. عزل بيانات العملاء',
          bEn: 'Each customer’s orders, files, notifications, and chat history are isolated by authenticated account ID on the server. AI agents are restricted to read-only access for the active customer only.',
          bAr: 'تُعزل طلبات وملفات ومحادثات كل عميل وفق معرّف حسابه الموثق على الخادم ولا يُسمح لأي وكيل بالوصول لبيانات عملاء آخرين.',
        },
        {
          hEn: '2. Credentials & Secrets',
          hAr: '2. حماية كلمات المرور والمفاتيح',
          bEn: 'Passwords are hashed with scrypt and unique random salts. Session bearer tokens remain in memory during active sessions, and external API credentials remain strictly server-side.',
          bAr: 'تُشفر كلمات المرور باستخدام scrypt وتبقى مفاتيح الخدمات الخارجية على الخادم فقط دون أي وصول من المتصفح.',
        },
        {
          hEn: '3. AI Provider & Free-Tier Notice',
          hAr: '3. تنويه معالجة الذكاء الاصطناعي في الباقة المجانية',
          bEn: 'Text you submit is processed by a server-side AI provider. On free-tier provider plans, submitted text may be used by the provider to improve its products. Please do not send passwords, IDs, financial secrets, or sensitive personal data. No web application can claim to be unhackable.',
          bAr: 'تُعالج النصوص التي ترسلها عبر مزوّد ذكاء اصطناعي من جهة الخادم. في الباقات المجانية قد يستخدم المزوّد النصوص لتحسين منتجاته؛ لذلك نرجو عدم إرسال كلمات المرور أو الهويات أو البيانات البنكية أو المعلومات الحساسة. لا يمكن لأي منصة رقمية أن تدّعي استحالة اختراقها.',
        },
      ],
    },
    refunds: {
      titleEn: 'Refund & Cancellation Policy',
      titleAr: 'سياسة الاسترداد والإلغاء',
      sections: [
        {
          hEn: '1. Unfunded Cancellation',
          hAr: '1. الإلغاء قبل التمويل',
          bEn: 'Orders in DRAFT or PENDING_PAYMENT may be cancelled immediately at zero cost.',
          bAr: 'يمكن إلغاء الطلبات التي لم تُمول بعد فوراً ودون أي رسوم.',
        },
        {
          hEn: '2. Funded Orders & Quality Failures',
          hAr: '2. الطلبات الممولة وفشل الجودة',
          bEn: 'If a deliverable fails verified quality criteria or experiences an unrecoverable provider outage, customers may request a refund directly from the dashboard. All approved refunds are logged permanently in the ledger.',
          bAr: 'إذا فشل المخرج في اجتياز معايير الجودة أو حدث تعطل غير قابل للاسترداد، يحق للعميل طلب الاسترداد مباشرة من لوحة التحكم ويوثق ذلك في السجل المالي.',
        },
      ],
    },
    contact: {
      titleEn: 'Contact & Company Information',
      titleAr: 'التواصل ومعلومات الشركة',
      sections: [
        {
          hEn: 'Operator',
          hAr: 'الجهة المشغلة',
          bEn: `${platformSettings?.companyLegalName || 'Morgan AI Digital Services'} · Native Support Email: ${platformSettings?.supportEmail || 'support@morgan-ai.local'}`,
          bAr: `${platformSettings?.companyLegalName || 'Morgan AI Digital Services'} · البريد: ${platformSettings?.supportEmail || 'support@morgan-ai.local'}`,
        },
        {
          hEn: 'Payment & Free-Tier Transparency',
          hAr: 'شفافية المدفوعات والاستضافة',
          bEn: 'This workspace runs with zero required paid subscriptions in sandbox/local mode. Real-world production hosting, custom domains, payment processing fees, and high-volume AI usage beyond provider free tiers depend on external providers selected by the owner.',
          bAr: 'تعمل النسخة الحالية بدون اشتراكات مدفوعة إلزامية في الوضع التجريبي. عند التوسع التجاري الفعلي تعتمد تكاليف النطاق ورسوم بوابات الدفع والاستخدام الكثيف على المزودين الخارجيين.',
        },
      ],
    },
  };

  const doc = content[page];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
        {lang === 'ar' ? doc.titleAr : doc.titleEn}
      </h1>
      <div className="space-y-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
        {doc.sections.map((s) => (
          <section key={s.hEn}>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {lang === 'ar' ? s.hAr : s.hEn}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {lang === 'ar' ? s.bAr : s.bEn}
            </p>
          </section>
        ))}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => openChatWithOrder()}
            className="text-sm font-medium text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
          >
            {lang === 'ar' ? 'تواصل مع فريق الدعم عبر الشات الداخلي' : 'Contact support via native live chat'}
          </button>
        </div>
      </div>
    </div>
  );
}
