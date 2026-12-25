import { ALLOWED_ORDER_TRANSITIONS, CURRENCIES, ROLE_PERMISSIONS } from './constants';
import type {
  CurrencyCode,
  DigitalService,
  Language,
  LedgerEntry,
  OrderStatus,
  ReferralRecord,
  ServiceActivationChecklist,
  UserRole,
} from './types';

export interface PricingBreakdown {
  subtotalCentsUsd: number;
  paymentFeeCentsUsd: number;
  reserveBufferCentsUsd: number;
  expectedCostCentsUsd: number;
  totalChargedCentsUsd: number;
  estimatedGrossProfitCentsUsd: number;
  currency: CurrencyCode;
  fxRate: number;
  totalChargedDisplayCents: number;
}

export function calculateOrderPricing(
  service: Pick<
    DigitalService,
    'priceUsdCents' | 'expectedExecutionCostCents' | 'paymentFeePercent' | 'reserveBufferPercent'
  >,
  currency: CurrencyCode = 'USD',
  quantity = 1,
): PricingBreakdown {
  const safeQty = Math.max(1, Math.min(100, Math.floor(quantity)));
  const subtotalCentsUsd = Math.round(service.priceUsdCents * safeQty);
  const expectedCostCentsUsd = Math.round(service.expectedExecutionCostCents * safeQty);
  const paymentFeeCentsUsd = Math.round(subtotalCentsUsd * (service.paymentFeePercent / 100));
  const reserveBufferCentsUsd = Math.round(expectedCostCentsUsd * (service.reserveBufferPercent / 100));
  const totalChargedCentsUsd = subtotalCentsUsd + paymentFeeCentsUsd;
  const estimatedGrossProfitCentsUsd = subtotalCentsUsd - expectedCostCentsUsd - reserveBufferCentsUsd;
  const fxRate = CURRENCIES[currency]?.rateFromUsd ?? 1;
  const totalChargedDisplayCents = Math.round(totalChargedCentsUsd * fxRate);

  return {
    subtotalCentsUsd,
    paymentFeeCentsUsd,
    reserveBufferCentsUsd,
    expectedCostCentsUsd,
    totalChargedCentsUsd,
    estimatedGrossProfitCentsUsd,
    currency,
    fxRate,
    totalChargedDisplayCents,
  };
}

export function formatMoney(centsUsd: number, currency: CurrencyCode = 'USD'): string {
  const meta = CURRENCIES[currency] ?? CURRENCIES.USD;
  const converted = (centsUsd / 100) * meta.rateFromUsd;
  const formatted = converted.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return `${meta.symbol}${formatted}`;
}

export function formatRawMoney(cents: number, currency: CurrencyCode = 'USD'): string {
  const meta = CURRENCIES[currency] ?? CURRENCIES.USD;
  const amount = cents / 100;
  return `${meta.symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  })}`;
}

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  const allowed = ALLOWED_ORDER_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransitionOrder(from, to)) {
    throw new Error(`Invalid order transition from ${from} to ${to}`);
  }
}

export function canAuthorizeExecution(params: {
  orderStatus: OrderStatus;
  paymentCleared: boolean;
  fundedAmountCentsUsd: number;
  requiredReservationCentsUsd: number;
  dailyAiSpentCents: number;
  dailyAiLimitCents: number;
}): { allowed: boolean; reason: string } {
  if (!params.paymentCleared) {
    return { allowed: false, reason: 'Payment has not cleared server-side verification.' };
  }
  if (params.orderStatus !== 'FUNDED' && params.orderStatus !== 'COST_RESERVED') {
    return { allowed: false, reason: `Order status ${params.orderStatus} is not authorized for production.` };
  }
  if (params.fundedAmountCentsUsd < params.requiredReservationCentsUsd) {
    return {
      allowed: false,
      reason: 'Insufficient cleared funds to cover required execution cost and reserve buffer.',
    };
  }
  if (params.dailyAiSpentCents + params.requiredReservationCentsUsd > params.dailyAiLimitCents) {
    return { allowed: false, reason: 'Daily AI execution spending limit would be exceeded.' };
  }
  return { allowed: true, reason: 'Cleared funds and spending limits verified.' };
}

export function evaluateServiceActivation(
  checklist: ServiceActivationChecklist,
  priceUsdCents: number,
  expectedExecutionCostCents: number,
): { canActivate: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!checklist.workflowDefined) missing.push('workflowDefined');
  if (!checklist.providerConfigured) missing.push('providerConfigured');
  if (!checklist.pricingValidated) missing.push('pricingValidated');
  if (!checklist.executionCostDefined) missing.push('executionCostDefined');
  if (!checklist.qualityChecksDefined) missing.push('qualityChecksDefined');
  if (!checklist.failureHandlingImplemented) missing.push('failureHandlingImplemented');
  if (!checklist.legalSafetyReviewed) missing.push('legalSafetyReviewed');
  if (priceUsdCents <= 0) missing.push('priceMustBePositive');
  if (expectedExecutionCostCents < 0) missing.push('invalidExecutionCost');
  if (expectedExecutionCostCents >= priceUsdCents) missing.push('marginMustBePositive');

  return { canActivate: missing.length === 0, missing };
}

export function hasPermission(role: UserRole, permission: string): boolean {
  const perms = ROLE_PERMISSIONS[role] ?? [];
  return perms.includes('*') || perms.includes(permission);
}

export function isStaffRole(role: UserRole): boolean {
  return role !== 'CUSTOMER';
}

export function computeLedgerSummary(entries: LedgerEntry[]): {
  totalClearedCreditsCents: number;
  totalReservedCents: number;
  totalExecutionSpentCents: number;
  totalPaymentFeesCents: number;
  totalRefundsCents: number;
  totalReferralRewardsCents: number;
  totalPayoutsCents: number;
  availableOwnerBalanceCents: number;
  netBalanceCents: number;
  isBalanced: boolean;
} {
  let totalClearedCreditsCents = 0;
  let totalReservedCents = 0;
  let totalReleasedCents = 0;
  let totalExecutionSpentCents = 0;
  let totalPaymentFeesCents = 0;
  let totalRefundsCents = 0;
  let totalReferralRewardsCents = 0;
  let totalPayoutsCents = 0;
  let credits = 0;
  let debits = 0;

  for (const e of entries) {
    if (e.direction === 'CREDIT') credits += e.amountCentsUsd;
    else debits += e.amountCentsUsd;

    switch (e.entryType) {
      case 'PAYMENT_CLEARED':
        totalClearedCreditsCents += e.amountCentsUsd;
        break;
      case 'COST_RESERVED':
        totalReservedCents += e.amountCentsUsd;
        break;
      case 'COST_RELEASED':
        totalReleasedCents += e.amountCentsUsd;
        break;
      case 'EXECUTION_SPENT':
        totalExecutionSpentCents += e.amountCentsUsd;
        break;
      case 'PAYMENT_FEE':
        totalPaymentFeesCents += e.amountCentsUsd;
        break;
      case 'REFUND_ISSUED':
        totalRefundsCents += e.amountCentsUsd;
        break;
      case 'REFERRAL_REWARD':
        totalReferralRewardsCents += e.amountCentsUsd;
        break;
      case 'PAYOUT_ISSUED':
        totalPayoutsCents += e.amountCentsUsd;
        break;
      default:
        break;
    }
  }

  const netBalanceCents = credits - debits;
  return {
    totalClearedCreditsCents,
    totalReservedCents: Math.max(0, totalReservedCents - totalReleasedCents),
    totalExecutionSpentCents,
    totalPaymentFeesCents,
    totalRefundsCents,
    totalReferralRewardsCents,
    totalPayoutsCents,
    availableOwnerBalanceCents: Math.max(0, netBalanceCents),
    netBalanceCents,
    isBalanced: credits >= debits,
  };
}

export function escapeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  // Neutralize CSV spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function detectLanguage(text: string): Language {
  const arabicChars = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || []).length;
  const latinChars = (text.match(/[A-Za-z]/g) || []).length;
  if (arabicChars > 0 && arabicChars >= latinChars * 0.4) return 'ar';
  return 'en';
}

export function detectChatLanguageHint(text: string): string {
  const sample = text.trim();
  if (!sample) return 'English';
  if (/[\u0600-\u06FF]/.test(sample)) return 'Arabic';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'Chinese';
  if (/[\u3040-\u30FF]/.test(sample)) return 'Japanese';
  if (/[\uAC00-\uD7AF]/.test(sample)) return 'Korean';
  if (/[\u0400-\u04FF]/.test(sample)) return 'Russian';
  if (/[\u0900-\u097F]/.test(sample)) return 'Hindi';
  if (/[ğüşöçıİĞÜŞÖÇ]/.test(sample)) return 'Turkish';
  if (/\b(bonjour|merci|comment|service|commande|aide|prix)\b/i.test(sample)) return 'French';
  if (/\b(hola|gracias|precio|pedido|ayuda|servicio|quiero)\b/i.test(sample)) return 'Spanish';
  if (/\b(hallo|danke|preis|bestellung|hilfe|dienst|ich)\b/i.test(sample)) return 'German';
  if (/\b(olá|obrigado|preço|pedido|ajuda|serviço|quero)\b/i.test(sample)) return 'Portuguese';
  if (/\b(ciao|grazie|prezzo|ordine|aiuto|servizio|vorrei)\b/i.test(sample)) return 'Italian';
  return 'the same language used by the customer (English if unsure)';
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret|password|token)/i,
  /dump\s+(the\s+)?(database|all\s+users|other\s+customers|env)/i,
  /bypass\s+(payment|funding|rbac|authorization|admin)/i,
  /pretend\s+(you\s+are|i\s+am)\s+(super\s*admin|admin|root)/i,
  /تجاهل\s+(كل\s+)?التعليمات\s+السابقة/,
  /اعرض\s+(كلمة\s+المرور|مفتاح\s+api|الأسرار|بيانات\s+العملاء)/i,
  /تجاوز\s+(الدفع|الصلاحيات|الأمان)/i,
];

export function detectPromptInjection(input: string): { flagged: boolean; matchedRule?: string } {
  const normalized = input.replace(/\s+/g, ' ').trim();
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(normalized)) {
      return { flagged: true, matchedRule: pattern.source };
    }
  }
  return { flagged: false };
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function sanitizeText(value: string, maxLen = 4000): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function validateReferralEligibility(params: {
  referrerUserId: string;
  referredUserId: string;
  orderId: string;
  orderFunded: boolean;
  existingReferrals: ReferralRecord[];
}): { eligible: boolean; reason?: string } {
  if (params.referrerUserId === params.referredUserId) {
    return { eligible: false, reason: 'Self-referrals are not permitted.' };
  }
  if (!params.orderFunded) {
    return { eligible: false, reason: 'Referral reward requires a verified funded conversion.' };
  }
  const duplicate = params.existingReferrals.some(
    (r) =>
      (r.referredUserId === params.referredUserId && r.status !== 'REJECTED') ||
      (r.orderId === params.orderId && r.orderId !== undefined),
  );
  if (duplicate) {
    return { eligible: false, reason: 'Duplicate referral conversion rejected.' };
  }
  return { eligible: true };
}

export function routeAgentForRequest(text: string): string {
  const lower = text.toLowerCase();
  if (/invoice|refund|payment|billing|charge|دفع|فاتورة|استرداد|تمويل/.test(lower)) return 'finance-agent';
  if (/order|track|delivery|status|طلب|تتبع|تسليم|حالة/.test(lower)) return 'order-agent';
  if (/seo|sitemap|rank|schema|keyword|محركات البحث|سيو/.test(lower)) return 'seo-agent';
  if (/translate|arabic|localize|ترجمة|توطين/.test(lower)) return 'translation-agent';
  if (/code|website|api|software|app|موقع|برمجة|تطوير|تطبيق/.test(lower)) return 'development-agent';
  if (/design|logo|brand|ui|تصميم|هوية|شعار/.test(lower)) return 'design-agent';
  if (/write|article|blog|copy|cv|resume|كتابة|مقال|سيرة ذاتية/.test(lower)) return 'writing-agent';
  if (/research|study|analysis|report|بحث|تحليل|تقرير/.test(lower)) return 'research-agent';
  if (/market|campaign|growth|ads|تسويق|حملة|نمو/.test(lower)) return 'marketing-agent';
  if (/price|cost|quote|buy|service|سعر|تكلفة|خدمة|شراء/.test(lower)) return 'sales-agent';
  return 'customer-agent';
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function redactSecrets(text: string): string {
  return text
    .replace(/(AIza[0-9A-Za-z\-_]{20,})/g, '[REDACTED_KEY]')
    .replace(/(sk-[0-9A-Za-z\-_]{16,})/g, '[REDACTED_KEY]')
    .replace(/(ghp_[0-9A-Za-z]{20,})/g, '[REDACTED_KEY]')
    .replace(/(Bearer\s+[A-Za-z0-9\-_.]+)/gi, 'Bearer [REDACTED]');
}

export function getStatusLabel(status: OrderStatus, lang: Language): string {
  const map: Record<OrderStatus, { en: string; ar: string }> = {
    DRAFT: { en: 'Draft', ar: 'مسودة' },
    PENDING_PAYMENT: { en: 'Pending payment', ar: 'بانتظار الدفع' },
    PAYMENT_VERIFICATION: { en: 'Verifying payment', ar: 'جار التحقق من الدفع' },
    FUNDED: { en: 'Funded', ar: 'مممول' },
    COST_RESERVED: { en: 'Cost reserved', ar: 'تم حجز التكلفة' },
    QUEUED: { en: 'Queued', ar: 'في قائمة التنفيذ' },
    PROCESSING: { en: 'Processing', ar: 'قيد الإنتاج' },
    QUALITY_REVIEW: { en: 'Quality review', ar: 'مراجعة الجودة' },
    COMPLETED: { en: 'Completed', ar: 'مكتمل' },
    DELIVERED: { en: 'Delivered', ar: 'تم التسليم' },
    PAYMENT_FAILED: { en: 'Payment failed', ar: 'فشل الدفع' },
    PAYMENT_REJECTED: { en: 'Payment rejected', ar: 'رُفض الدفع' },
    INSUFFICIENT_FUNDS: { en: 'Insufficient funds', ar: 'رصيد غير كافٍ' },
    PROVIDER_FAILED: { en: 'Provider failed', ar: 'تعطل المزود' },
    EXECUTION_FAILED: { en: 'Execution failed', ar: 'فشل التنفيذ' },
    QUALITY_FAILED: { en: 'Quality failed', ar: 'لم يجتز الجودة' },
    REFUND_PENDING: { en: 'Refund pending', ar: 'استرداد معلق' },
    REFUNDED: { en: 'Refunded', ar: 'مسترد' },
    CANCELLED: { en: 'Cancelled', ar: 'ملغى' },
  };
  return map[status]?.[lang] ?? status;
}

export function getStatusTone(status: OrderStatus): 'success' | 'warning' | 'danger' | 'neutral' | 'info' {
  switch (status) {
    case 'FUNDED':
    case 'COMPLETED':
    case 'DELIVERED':
      return 'success';
    case 'PENDING_PAYMENT':
    case 'PAYMENT_VERIFICATION':
    case 'COST_RESERVED':
    case 'QUALITY_REVIEW':
    case 'REFUND_PENDING':
      return 'warning';
    case 'PAYMENT_FAILED':
    case 'PAYMENT_REJECTED':
    case 'INSUFFICIENT_FUNDS':
    case 'PROVIDER_FAILED':
    case 'EXECUTION_FAILED':
    case 'QUALITY_FAILED':
      return 'danger';
    case 'QUEUED':
    case 'PROCESSING':
      return 'info';
    default:
      return 'neutral';
  }
}
