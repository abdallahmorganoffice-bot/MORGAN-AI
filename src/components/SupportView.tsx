import { useApp } from '../context/AppContext';
import { CHAT_AGENTS } from '../shared/constants';

export function SupportView() {
  const { lang, openChatWithOrder, navigate, tr } = useApp();

  const faqs = [
    {
      q: lang === 'ar' ? 'هل أحتاج إلى واتساب أو رقم هاتف للتواصل؟' : 'Do I need WhatsApp or a phone number to use support?',
      a:
        lang === 'ar'
          ? 'لا. تعمل محادثة مورغان AI بالكامل داخل المنصة وتدعم العربية والإنجليزية وإرفاق الملفات والتصعيد البشري.'
          : 'No. Morgan AI Live Chat runs natively inside the platform with Arabic/English support, validated file attachments, and human escalation.',
    },
    {
      q: lang === 'ar' ? 'متى يبدأ تنفيذ طلبي؟' : 'When does production start on my order?',
      a:
        lang === 'ar'
          ? 'بعد تحقق الخادم من تحصيل الدفعة بالكامل وحجز تكاليف التنفيذ في السجل المالي الثابت فقط.'
          : 'Only after server-side payment verification confirms cleared funds and reserves execution costs in the immutable ledger.',
    },
    {
      q: lang === 'ar' ? 'هل الدفع الحقيقي مفعل حالياً؟' : 'Are live card payments active right now?',
      a:
        lang === 'ar'
          ? 'المنصة تعمل حالياً في الوضع التجريبي الآمن (Sandbox) حتى يتم ربط مزود دفع معتمد والتحقق من الحساب البنكي.'
          : 'No. Payments operate strictly in Sandbox mode until a supported live payment gateway and payout bank account are verified.',
    },
    {
      q: lang === 'ar' ? 'كيف يتم التعامل مع الخصوصية وملاحظات الدعم؟' : 'Are internal support notes ever visible to customers?',
      a:
        lang === 'ar'
          ? 'لا. يفصل الخادم ملاحظات فريق الدعم الداخلية تماماً عن استجابات واجهة العميل.'
          : 'No. Internal support notes are strictly separated on the server and never returned to customer-facing endpoints.',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white">
            {tr('supportTitle')}
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            {tr('supportSubtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openChatWithOrder()}
          className="px-5 py-3 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {tr('openChatBtn')}
        </button>
      </div>

      <section>
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mb-5">
          {lang === 'ar' ? 'فرق الدردشة المتخصصة' : 'Dedicated chat specialist desks'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CHAT_AGENTS.map((desk) => (
            <button
              key={desk.id}
              type="button"
              onClick={() => openChatWithOrder()}
              className="p-5 text-start bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-600 dark:hover:border-blue-500 transition-colors cursor-pointer"
            >
              <div className="font-semibold text-sm text-slate-900 dark:text-white">{desk.label[lang]}</div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">{desk.description[lang]}</div>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          {lang === 'ar' ? 'الأسئلة الشائعة' : 'Frequently asked questions'}
        </h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
          {faqs.map((f) => (
            <div key={f.q} className="p-6">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{f.q}</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="text-sm text-slate-600 dark:text-slate-400">
        {lang === 'ar' ? 'تحتاج للاطلاع على السياسات؟ ' : 'Looking for formal policies? '}
        <button type="button" onClick={() => navigate('refunds')} className="text-blue-800 dark:text-blue-400 underline cursor-pointer">
          {tr('legalRefunds')}
        </button>
      </div>
    </div>
  );
}
