import crypto from 'crypto';
import {
  computeLedgerSummary,
  detectPromptInjection,
  redactSecrets,
  sanitizeText,
} from '../../src/shared/engine';
import type {
  DailyReportRecord,
  MarketingCampaignRecord,
  MarketingPlatform,
} from '../../src/shared/types';
import type { AIProviderAdapter, DatabaseAdapter } from '../adapters/types';
import { appendAuditLog } from '../security';

const VALID_PLATFORMS: MarketingPlatform[] = [
  'SEO_ARTICLE',
  'LINKEDIN',
  'X_THREAD',
  'INSTAGRAM',
  'YOUTUBE_SCRIPT',
  'TIKTOK_SCRIPT',
  'EMAIL_NEWSLETTER',
  'AD_COPY',
  'PRESS_RELEASE',
  'GLOBAL_LAUNCH',
];

function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function buildDailyReportSnapshot(params: {
  db: DatabaseAdapter;
  dateStr?: string;
  actorId: string;
}): DailyReportRecord {
  const reportDate =
    params.dateStr && /^\d{4}-\d{2}-\d{2}$/.test(params.dateStr)
      ? params.dateStr
      : new Date().toISOString().slice(0, 10);

  const state = params.db.read();
  const ledgerSummary = computeLedgerSummary(state.ledger);
  const campaigns = state.marketingCampaigns ?? [];
  const isToday = (iso?: string) => Boolean(iso && iso.startsWith(reportDate));

  const ordersCreatedToday = state.orders.filter((o) => isToday(o.createdAt)).length;
  const customersNewToday = state.users.filter((u) => u.role === 'CUSTOMER' && isToday(u.createdAt)).length;
  const clearedRevenueDayCentsUsd = state.ledger
    .filter((l) => l.entryType === 'PAYMENT_CLEARED' && isToday(l.timestamp))
    .reduce((acc, l) => acc + l.amountCentsUsd, 0);

  const estimatedNetProfitTotalCentsUsd =
    ledgerSummary.totalClearedCreditsCents -
    ledgerSummary.totalPaymentFeesCents -
    ledgerSummary.totalExecutionSpentCents -
    ledgerSummary.totalRefundsCents -
    ledgerSummary.totalReferralRewardsCents;

  const activeServicesCount = state.services.filter((s) => s.availability === 'ACTIVE').length;
  const gatedServicesCount = state.services.length - activeServicesCount;
  const modeLabel = state.settings.paymentMode;
  const notes: string[] = [];

  if (modeLabel === 'SANDBOX' || !state.settings.livePaymentsEnabled) {
    notes.push('Payment mode is SANDBOX. Revenue and profit figures reflect simulated/test ledger entries only.');
  }
  if (state.settings.payoutStatus !== 'VERIFIED') {
    notes.push('Bank payout settlement requires merchant KYC verification and live payment gateway credentials.');
  }
  if (gatedServicesCount > 0) {
    notes.push(`${gatedServicesCount} catalog items remain gated until external provider credentials are configured.`);
  }

  const summaryMarkdown = [
    `# Morgan AI — Daily Executive Report (${reportDate})`,
    ``,
    `**Payment Mode:** \`${modeLabel}\` | **Live Payments Enabled:** \`${String(state.settings.livePaymentsEnabled)}\``,
    ``,
    `## Financial Summary (Verified Ledger)`,
    `- Cleared Revenue (${reportDate}): ${formatUsd(clearedRevenueDayCentsUsd)}`,
    `- Cumulative Cleared Revenue: ${formatUsd(ledgerSummary.totalClearedCreditsCents)}`,
    `- Payment Fees: ${formatUsd(ledgerSummary.totalPaymentFeesCents)}`,
    `- Active Cost Reserves: ${formatUsd(ledgerSummary.totalReservedCents)}`,
    `- Actual AI Execution Spend: ${formatUsd(ledgerSummary.totalExecutionSpentCents)}`,
    `- Refunds Issued: ${formatUsd(ledgerSummary.totalRefundsCents)}`,
    `- Referral Rewards: ${formatUsd(ledgerSummary.totalReferralRewardsCents)}`,
    `- Estimated Net Margin (Total): ${formatUsd(estimatedNetProfitTotalCentsUsd)}`,
    `- Ledger Balanced: ${ledgerSummary.isBalanced ? 'YES' : 'REVIEW_REQUIRED'}`,
    ``,
    `## Operations & Growth`,
    `- Orders Created (${reportDate}) / Total: ${ordersCreatedToday} / ${state.orders.length}`,
    `- Funded Orders / Delivered Orders: ${state.orders.filter((o) => o.fundedAmountCentsUsd > 0).length} / ${state.orders.filter((o) => o.status === 'DELIVERED').length}`,
    `- New Customers (${reportDate}) / Total: ${customersNewToday} / ${state.users.filter((u) => u.role === 'CUSTOMER').length}`,
    `- Open / Escalated Chats: ${state.conversations.filter((c) => c.status === 'OPEN' || c.status === 'ESCALATED').length} / ${state.conversations.filter((c) => c.status === 'ESCALATED').length}`,
    `- Active / Gated Catalog Items: ${activeServicesCount} / ${gatedServicesCount}`,
    `- AI Agent Runs (OK / Failed): ${state.agentRuns.filter((r) => r.status === 'SUCCESS').length} / ${state.agentRuns.filter((r) => r.status === 'FAILED').length}`,
    `- Marketing Drafts (${reportDate}) / Total: ${campaigns.filter((c) => isToday(c.createdAt)).length} / ${campaigns.length}`,
    ``,
    `## Operational Notes`,
    ...notes.map((n) => `- ${n}`),
  ].join('\n');

  const record: DailyReportRecord = {
    id: `rpt_${crypto.randomBytes(8).toString('hex')}`,
    reportDate,
    generatedAt: new Date().toISOString(),
    generatedBy: params.actorId,
    paymentMode: state.settings.paymentMode,
    livePaymentsEnabled: state.settings.livePaymentsEnabled,
    metrics: {
      ordersCreatedToday,
      ordersTotal: state.orders.length,
      ordersDeliveredTotal: state.orders.filter((o) => o.status === 'DELIVERED').length,
      ordersFundedTotal: state.orders.filter((o) => o.fundedAmountCentsUsd > 0).length,
      ordersPendingPaymentTotal: state.orders.filter((o) => o.status === 'PENDING_PAYMENT').length,
      ordersFailedTotal: state.orders.filter((o) =>
        ['PAYMENT_FAILED', 'PAYMENT_REJECTED', 'PROVIDER_FAILED', 'EXECUTION_FAILED', 'QUALITY_FAILED'].includes(o.status),
      ).length,
      customersNewToday,
      customersTotal: state.users.filter((u) => u.role === 'CUSTOMER').length,
      openConversations: state.conversations.filter((c) => c.status === 'OPEN' || c.status === 'ESCALATED').length,
      escalatedConversations: state.conversations.filter((c) => c.status === 'ESCALATED').length,
      activeServicesCount,
      gatedServicesCount,
      agentRunsTotal: state.agentRuns.length,
      agentRunsSuccess: state.agentRuns.filter((r) => r.status === 'SUCCESS').length,
      agentRunsFailed: state.agentRuns.filter((r) => r.status === 'FAILED').length,
      campaignsTotal: campaigns.length,
      campaignsToday: campaigns.filter((c) => isToday(c.createdAt)).length,
    },
    financials: {
      clearedRevenueDayCentsUsd,
      clearedRevenueTotalCentsUsd: ledgerSummary.totalClearedCreditsCents,
      paymentFeesTotalCentsUsd: ledgerSummary.totalPaymentFeesCents,
      reservedCostsCentsUsd: ledgerSummary.totalReservedCents,
      executionSpentTotalCentsUsd: ledgerSummary.totalExecutionSpentCents,
      refundsTotalCentsUsd: ledgerSummary.totalRefundsCents,
      referralRewardsTotalCentsUsd: ledgerSummary.totalReferralRewardsCents,
      estimatedNetProfitTotalCentsUsd,
      ledgerBalanced: ledgerSummary.isBalanced,
    },
    notes,
    summaryMarkdown,
  };

  params.db.mutate((s) => {
    if (!Array.isArray(s.dailyReports)) s.dailyReports = [];
    s.dailyReports.unshift(record);
    if (s.dailyReports.length > 90) s.dailyReports = s.dailyReports.slice(0, 90);
  });

  appendAuditLog(params.db, {
    actorId: params.actorId,
    actorRole: 'STAFF',
    action: 'report.daily_generated',
    resourceType: 'daily_report',
    resourceId: record.id,
    severity: 'INFO',
    details: `Generated ${modeLabel} daily report snapshot for ${reportDate}.`,
  });

  return record;
}

export function dailyReportToCsv(report: DailyReportRecord): string {
  const esc = (v: string | number | boolean) => `"${String(v).replace(/"/g, '""')}"`;
  const rows: [string, string | number | boolean][] = [
    ['reportDate', report.reportDate],
    ['generatedAt', report.generatedAt],
    ['paymentMode', report.paymentMode],
    ['livePaymentsEnabled', report.livePaymentsEnabled],
    ['ordersCreatedToday', report.metrics.ordersCreatedToday],
    ['ordersTotal', report.metrics.ordersTotal],
    ['ordersFundedTotal', report.metrics.ordersFundedTotal],
    ['ordersDeliveredTotal', report.metrics.ordersDeliveredTotal],
    ['customersNewToday', report.metrics.customersNewToday],
    ['customersTotal', report.metrics.customersTotal],
    ['activeServicesCount', report.metrics.activeServicesCount],
    ['gatedServicesCount', report.metrics.gatedServicesCount],
    ['clearedRevenueDayCentsUsd', report.financials.clearedRevenueDayCentsUsd],
    ['clearedRevenueTotalCentsUsd', report.financials.clearedRevenueTotalCentsUsd],
    ['paymentFeesTotalCentsUsd', report.financials.paymentFeesTotalCentsUsd],
    ['reservedCostsCentsUsd', report.financials.reservedCostsCentsUsd],
    ['executionSpentTotalCentsUsd', report.financials.executionSpentTotalCentsUsd],
    ['refundsTotalCentsUsd', report.financials.refundsTotalCentsUsd],
    ['estimatedNetProfitTotalCentsUsd', report.financials.estimatedNetProfitTotalCentsUsd],
    ['ledgerBalanced', report.financials.ledgerBalanced],
  ];
  return ['metric,value', ...rows.map(([k, v]) => `${esc(k)},${esc(v)}`)].join('\n');
}

export async function generateMarketingCampaignDraft(params: {
  db: DatabaseAdapter;
  ai: AIProviderAdapter;
  actorId: string;
  platform: MarketingPlatform;
  targetLanguage: string;
  targetRegion: string;
  objective: string;
  serviceId?: string;
}): Promise<MarketingCampaignRecord> {
  if (!VALID_PLATFORMS.includes(params.platform)) {
    throw new Error('INVALID_PLATFORM');
  }
  const objective = sanitizeText(params.objective, 1200);
  if (objective.length < 6) {
    throw new Error('OBJECTIVE_REQUIRED');
  }
  const injection = detectPromptInjection(objective);
  if (injection.flagged) {
    appendAuditLog(params.db, {
      actorId: params.actorId,
      actorRole: 'STAFF',
      action: 'security.prompt_injection_blocked',
      resourceType: 'marketing_campaign',
      resourceId: 'draft',
      severity: 'CRITICAL',
      details: 'Blocked prompt injection attempt inside AI Marketing Studio.',
    });
    throw new Error('SECURITY_BLOCKED: Objective contains disallowed control instructions.');
  }

  const state = params.db.read();
  const service = params.serviceId ? state.services.find((s) => s.id === params.serviceId) : undefined;
  const targetLanguage = sanitizeText(params.targetLanguage || 'Arabic', 60);
  const targetRegion = sanitizeText(params.targetRegion || 'Global', 80);

  const systemInstruction = `You are the ethical Marketing Agent inside Morgan AI.
Create an honest, high-converting, zero-spam ${params.platform} campaign draft written strictly in ${targetLanguage}.
Never promise guaranteed income, fake testimonials, or misleading claims.
Never fabricate external links or API publishing actions.`;

  const prompt = [
    `Platform: ${params.platform}`,
    `Language: ${targetLanguage}`,
    `Target Region: ${targetRegion}`,
    service ? `Featured Offering: ${service.name.en} / ${service.name.ar}` : 'Featured Offering: Morgan AI Global Digital Services & Products Marketplace',
    `Objective: ${redactSecrets(objective)}`,
    'Deliver: Hook/Title, Main Copy, Clear Honest Call-to-Action, Suggested Hashtags/Keywords, and Compliance Check note.',
  ].join('\n');

  const aiRes = await params.ai.generate({
    prompt,
    systemInstruction,
    language: targetLanguage.toLowerCase().includes('arab') ? 'ar' : 'en',
    thinkingLevel: 'low',
  });

  const now = new Date().toISOString();
  const record: MarketingCampaignRecord = {
    id: `cmp_${crypto.randomBytes(8).toString('hex')}`,
    title: `${params.platform} — ${targetRegion} (${targetLanguage})`,
    platform: params.platform,
    targetLanguage,
    targetRegion,
    serviceId: service?.id,
    objective,
    content: aiRes.text.trim(),
    status: 'DRAFT_READY',
    externalPublishingStatus: 'CONNECTOR_REQUIRED',
    providerUsed: aiRes.provider,
    estimatedCostCents: Math.max(0, aiRes.estimatedCostCents),
    createdBy: params.actorId,
    createdAt: now,
    updatedAt: now,
  };

  params.db.mutate((s) => {
    if (!Array.isArray(s.marketingCampaigns)) s.marketingCampaigns = [];
    s.marketingCampaigns.unshift(record);
    const agent = s.agents.find((a) => a.id === 'marketing-agent');
    if (agent) {
      agent.totalRuns += 1;
      agent.successfulRuns += 1;
    }
  });

  appendAuditLog(params.db, {
    actorId: params.actorId,
    actorRole: 'STAFF',
    action: 'marketing.draft_created',
    resourceType: 'marketing_campaign',
    resourceId: record.id,
    severity: 'INFO',
    details: `Created ${params.platform} draft in ${targetLanguage} (external publishing requires connector).`,
  });

  return record;
}
