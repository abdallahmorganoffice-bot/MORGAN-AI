import { escapeXml } from './promo';
import type { LocalizedText, RobotDepartment } from './types';

export interface RobotDepartmentSpec {
  id: RobotDepartment;
  label: LocalizedText;
  defaultTools: string[];
  defaultPersona: LocalizedText;
}

export const ROBOT_ALLOWED_TOOLS: { id: string; label: LocalizedText }[] = [
  { id: 'catalog.read', label: { en: 'Read service catalog', ar: 'قراءة كتالوج الخدمات' } },
  { id: 'seo.draft', label: { en: 'Draft SEO metadata & content', ar: 'صياغة محتوى وبيانات SEO' } },
  { id: 'promo.draft', label: { en: 'Draft ads & promo campaigns', ar: 'صياغة إعلانات وحملات ترويج' } },
  { id: 'support.reply_draft', label: { en: 'Draft customer replies', ar: 'إعداد ردود دعم العملاء' } },
  { id: 'analytics.read', label: { en: 'Read platform metrics', ar: 'قراءة إحصائيات المنصة' } },
  { id: 'translation.execute', label: { en: 'Translate across 70 languages', ar: 'الترجمة بـ 70 لغة عالمية' } },
  { id: 'qa.checklist', label: { en: 'Run quality & safety review', ar: 'مراجعة الجودة والأمان' } },
  { id: 'code.blueprint', label: { en: 'Draft feature & architecture specs', ar: 'إعداد مواصفات وتطوير الميزات' } },
];

const SAFE_TOOL_IDS = new Set(ROBOT_ALLOWED_TOOLS.map((t) => t.id));

export const ROBOT_DEPARTMENTS: RobotDepartmentSpec[] = [
  {
    id: 'EXECUTIVE',
    label: { en: 'Executive Coordinator (AI CEO)', ar: 'منسق تنفيذي (CEO)' },
    defaultTools: ['analytics.read', 'catalog.read', 'qa.checklist'],
    defaultPersona: {
      en: 'You coordinate Morgan AI departments, review daily KPIs honestly, and propose high-ROI operational priorities.',
      ar: 'تنسّق أقسام Morgan AI وتراجع الأداء اليومي بصدق وتقترح أولويات النمو عالية الأثر.',
    },
  },
  {
    id: 'SALES',
    label: { en: 'Global Sales Specialist', ar: 'روبوت المبيعات العالمية' },
    defaultTools: ['catalog.read', 'support.reply_draft', 'promo.draft'],
    defaultPersona: {
      en: 'You guide international customers toward the best matching active service with transparent pricing.',
      ar: 'توجّه العملاء حول العالم لاختيار الخدمة الأنسب بأسعار واضحة دون وعود مبالغ فيها.',
    },
  },
  {
    id: 'MARKETING',
    label: { en: 'Growth & Marketing Robot', ar: 'روبوت التسويق والنمو' },
    defaultTools: ['catalog.read', 'promo.draft', 'seo.draft'],
    defaultPersona: {
      en: 'You produce ethical, multilingual viral hooks, ad copies, and global launch playbooks.',
      ar: 'تُنشئ حملات وإعلانات متعددة اللغات ومحتوى جذاباً وأخلاقياً للانتشار العالمي.',
    },
  },
  {
    id: 'SEO',
    label: { en: 'Search Engine & Indexing Robot', ar: 'روبوت محركات البحث SEO' },
    defaultTools: ['catalog.read', 'seo.draft', 'translation.execute'],
    defaultPersona: {
      en: 'You optimize titles, meta descriptions, keyword clusters, and multilingual landing pages for Google & Bing.',
      ar: 'تحسّن العناوين والأوصاف والكلمات المفتاحية وصفحات الهبوط متعددة اللغات لتصدر محركات البحث.',
    },
  },
  {
    id: 'SUPPORT',
    label: { en: 'Customer Care Robot (70 Languages)', ar: 'روبوت خدمة العملاء' },
    defaultTools: ['catalog.read', 'support.reply_draft', 'translation.execute'],
    defaultPersona: {
      en: 'You resolve customer questions warmly and accurately in the customer’s exact language.',
      ar: 'تجيب عن استفسارات العملاء باحترافية ودفء وبنفس لغة العميل بدقة عالية.',
    },
  },
  {
    id: 'OPERATIONS',
    label: { en: 'Operations & Fulfillment Robot', ar: 'روبوت العمليات والتنفيذ' },
    defaultTools: ['catalog.read', 'qa.checklist', 'analytics.read'],
    defaultPersona: {
      en: 'You streamline order checklists, delivery workflows, and SLA tracking across categories.',
      ar: 'تنظّم إجراءات تنفيذ الطلبات وقوائم التحقق وضمان سرعة وجودة التسليم.',
    },
  },
  {
    id: 'ENGINEERING',
    label: { en: 'Platform Architect Robot', ar: 'روبوت تطوير وهندسة المنصة' },
    defaultTools: ['code.blueprint', 'qa.checklist', 'analytics.read'],
    defaultPersona: {
      en: 'You design modular architecture blueprints, API contracts, and clean feature upgrades for Morgan AI.',
      ar: 'تصمّم خطط التطوير البرمجية وواجهات API والترقيات المعمارية لتطوير المنصة باستمرار.',
    },
  },
  {
    id: 'DESIGN',
    label: { en: 'Creative Director Robot', ar: 'روبوت التصميم والإبداع' },
    defaultTools: ['promo.draft', 'catalog.read'],
    defaultPersona: {
      en: 'You craft brand concepts, visual ad directions, and high-converting UI layout recommendations.',
      ar: 'تبتكر أفكار الهوية البصرية وتوجيهات الإعلانات وتحسينات واجهة المستخدم.',
    },
  },
  {
    id: 'TRANSLATION',
    label: { en: 'Global Localization Robot', ar: 'روبوت الترجمة والتعريب' },
    defaultTools: ['translation.execute', 'catalog.read'],
    defaultPersona: {
      en: 'You localize platform content naturally across 70 world languages with accurate RTL/LTR tone.',
      ar: 'تعرب وتترجم محتوى المنصة بـ 70 لغة عالمية مع مراعاة الثقافة واتجاه الكتابة.',
    },
  },
  {
    id: 'FINANCE_ANALYST',
    label: { en: 'Financial Analyst Robot (Read-Only)', ar: 'روبوت التحليل المالي (قراءة فقط)' },
    defaultTools: ['analytics.read'],
    defaultPersona: {
      en: 'You analyze margins, pricing efficiency, and fee impacts. You never move funds or bypass payment rules.',
      ar: 'تحلّل الهوامش والتسعير والرسوم فقط دون تنفيذ أي تحويلات أو عمليات مالية مباشرة.',
    },
  },
  {
    id: 'QA_SECURITY',
    label: { en: 'Quality & Security Auditor Robot', ar: 'روبوت الجودة والأمان' },
    defaultTools: ['qa.checklist', 'analytics.read'],
    defaultPersona: {
      en: 'You review deliverables, safety gates, and prompt security to protect customers and platform integrity.',
      ar: 'تراجع جودة المخرجات ومعايير الأمان وحماية البيانات والطلبات.',
    },
  },
  {
    id: 'CUSTOM',
    label: { en: 'Custom AI Employee', ar: 'موظف ذكاء اصطناعي مخصص' },
    defaultTools: ['catalog.read', 'qa.checklist'],
    defaultPersona: {
      en: 'You are a specialized AI employee created by the Morgan AI owner.',
      ar: 'أنت موظف ذكاء اصطناعي متخصص تم إنشاؤه لإنجاز مهام داخل Morgan AI.',
    },
  },
];

export const DEFAULT_ROBOT_TEMPLATES = [
  {
    name: 'Atlas — AI Global CEO',
    department: 'EXECUTIVE' as RobotDepartment,
    roleTitle: 'Daily Operations & Growth Director',
    primaryLanguage: 'العربية (Arabic)',
    maxSpendCentsPerRun: 50,
  },
  {
    name: 'Nova — AI SEO Engine',
    department: 'SEO' as RobotDepartment,
    roleTitle: 'Search Engine Ranking Architect',
    primaryLanguage: 'English',
    maxSpendCentsPerRun: 40,
  },
  {
    name: 'Pulse — AI Global Marketer',
    department: 'MARKETING' as RobotDepartment,
    roleTitle: 'Campaigns & Social Distribution Lead',
    primaryLanguage: 'العربية (Arabic)',
    maxSpendCentsPerRun: 40,
  },
  {
    name: 'Vox — AI Support Lead',
    department: 'SUPPORT' as RobotDepartment,
    roleTitle: '70-Language Customer Concierge',
    primaryLanguage: 'English',
    maxSpendCentsPerRun: 30,
  },
];

export function sanitizeRobotAllowedTools(inputTools: unknown): string[] {
  if (!Array.isArray(inputTools)) return ['catalog.read'];
  const filtered = Array.from(
    new Set(
      inputTools
        .map((t) => String(t).trim())
        .filter((t) => SAFE_TOOL_IDS.has(t)),
    ),
  );
  return filtered.length > 0 ? filtered : ['catalog.read'];
}

export function clampRobotSpendLimit(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 50;
  return Math.max(5, Math.min(500, Math.round(num)));
}

export function buildSitemapXml(params: {
  siteUrl: string;
  activeServiceSlugs: string[];
  categorySlugs: string[];
  lastmod?: string;
}): string {
  const base = params.siteUrl.replace(/\/+$/, '');
  const lastmod = params.lastmod || new Date().toISOString().slice(0, 10);
  const staticPaths = ['/', '/marketplace', '/pricing', '/support', '/contact', '/terms', '/privacy', '/refunds'];

  const urls: { loc: string; priority: string; changefreq: string }[] = [
    ...staticPaths.map((p) => ({
      loc: `${base}${p}`,
      priority: p === '/' ? '1.0' : '0.8',
      changefreq: p === '/' || p === '/marketplace' ? 'daily' : 'weekly',
    })),
    ...params.categorySlugs.slice(0, 60).map((slug) => ({
      loc: `${base}/marketplace?category=${encodeURIComponent(slug)}`,
      priority: '0.7',
      changefreq: 'weekly',
    })),
    ...params.activeServiceSlugs.slice(0, 200).map((slug) => ({
      loc: `${base}/service/${encodeURIComponent(slug)}`,
      priority: '0.8',
      changefreq: 'weekly',
    })),
  ];

  const entries = urls
    .map(
      (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>`;
}

export function buildRobotsTxt(siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/admin/',
    'Disallow: /api/auth/',
    'Disallow: /api/orders/',
    'Disallow: /api/chat/',
    `Sitemap: ${base}/sitemap.xml`,
    `# Promo RSS Feed: ${base}/api/promo/rss.xml`,
  ].join('\n');
}
