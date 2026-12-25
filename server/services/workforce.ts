import crypto from 'crypto';
import {
  detectPromptInjection,
  redactSecrets,
  sanitizeText,
} from '../../src/shared/engine';
import { SUPPORTED_LOCALES } from '../../src/shared/constants';
import {
  clampRobotSpendLimit,
  DEFAULT_ROBOT_TEMPLATES,
  ROBOT_DEPARTMENTS,
  sanitizeRobotAllowedTools,
} from '../../src/shared/workforce';
import type {
  CustomRobotRecord,
  DigitalService,
  EvolutionProposalRecord,
  RobotDepartment,
  RobotMissionRecord,
} from '../../src/shared/types';
import type { AIProviderAdapter, DatabaseAdapter } from '../adapters/types';
import { appendAuditLog } from '../security';

const VALID_DEPARTMENTS = new Set<RobotDepartment>(ROBOT_DEPARTMENTS.map((d) => d.id));

export function createCustomRobot(params: {
  db: DatabaseAdapter;
  actorId: string;
  body: Record<string, unknown>;
}): CustomRobotRecord {
  const name = sanitizeText(String(params.body.name || ''), 80);
  if (name.length < 2) throw new Error('ROBOT_NAME_REQUIRED');

  const rawDept = String(params.body.department || 'CUSTOM') as RobotDepartment;
  const department: RobotDepartment = VALID_DEPARTMENTS.has(rawDept) ? rawDept : 'CUSTOM';
  const deptSpec = ROBOT_DEPARTMENTS.find((d) => d.id === department) || ROBOT_DEPARTMENTS[ROBOT_DEPARTMENTS.length - 1];

  const roleTitle = sanitizeText(String(params.body.roleTitle || deptSpec.label.en), 100);
  const rawPersona = sanitizeText(String(params.body.personaPrompt || deptSpec.defaultPersona.en), 1500);
  if (detectPromptInjection(rawPersona).flagged) {
    throw new Error('SECURITY_BLOCKED: Robot persona contains disallowed control instructions.');
  }

  const primaryLanguage = sanitizeText(String(params.body.primaryLanguage || 'العربية (Arabic)'), 60);
  const allowedTools = sanitizeRobotAllowedTools(params.body.allowedTools ?? deptSpec.defaultTools);
  const maxSpendCentsPerRun = clampRobotSpendLimit(params.body.maxSpendCentsPerRun ?? 50);
  const requiresHumanApproval = params.body.requiresHumanApproval !== false;

  const now = new Date().toISOString();
  const robot: CustomRobotRecord = {
    id: `rbt_${crypto.randomBytes(6).toString('hex')}`,
    name,
    department,
    roleTitle,
    personaPrompt: redactSecrets(rawPersona),
    primaryLanguage,
    allowedTools,
    maxSpendCentsPerRun,
    requiresHumanApproval,
    enabled: true,
    totalMissions: 0,
    successfulMissions: 0,
    createdBy: params.actorId,
    createdAt: now,
    updatedAt: now,
  };

  params.db.mutate((state) => {
    if (!Array.isArray(state.customRobots)) state.customRobots = [];
    state.customRobots.unshift(robot);
    if (state.customRobots.length > 60) state.customRobots = state.customRobots.slice(0, 60);
  });

  appendAuditLog(params.db, {
    actorId: params.actorId,
    actorRole: 'STAFF',
    action: 'workforce.robot_created',
    resourceType: 'custom_robot',
    resourceId: robot.id,
    severity: 'INFO',
    details: `Created AI employee robot "${robot.name}" (${robot.department}) with least-privilege tools.`,
  });

  return robot;
}

export function bootstrapDefaultRobotTeam(params: {
  db: DatabaseAdapter;
  actorId: string;
}): CustomRobotRecord[] {
  const existing = params.db.read().customRobots ?? [];
  const existingNames = new Set(existing.map((r) => r.name.toLowerCase()));
  const created: CustomRobotRecord[] = [];
  for (const tpl of DEFAULT_ROBOT_TEMPLATES) {
    if (existingNames.has(tpl.name.toLowerCase())) continue;
    const dept = ROBOT_DEPARTMENTS.find((d) => d.id === tpl.department);
    created.push(
      createCustomRobot({
        db: params.db,
        actorId: params.actorId,
        body: {
          ...tpl,
          personaPrompt: dept?.defaultPersona.en || '',
          allowedTools: dept?.defaultTools || ['catalog.read'],
          requiresHumanApproval: true,
        },
      }),
    );
  }
  return created;
}

export async function runRobotMission(params: {
  db: DatabaseAdapter;
  ai: AIProviderAdapter;
  actorId: string;
  robotId: string;
  taskPrompt: string;
  outputLanguage?: string;
}): Promise<RobotMissionRecord> {
  const state = params.db.read();
  const robot = (state.customRobots ?? []).find((r) => r.id === params.robotId);
  if (!robot) throw new Error('ROBOT_NOT_FOUND');
  if (!robot.enabled) throw new Error('ROBOT_DISABLED');

  const taskPrompt = sanitizeText(params.taskPrompt, 2400);
  if (taskPrompt.length < 5) throw new Error('TASK_REQUIRED');

  if (detectPromptInjection(taskPrompt).flagged) {
    appendAuditLog(params.db, {
      actorId: params.actorId,
      actorRole: 'STAFF',
      action: 'security.prompt_injection_blocked',
      resourceType: 'robot_mission',
      resourceId: robot.id,
      severity: 'CRITICAL',
      details: `Blocked prompt injection attempt sent to robot "${robot.name}".`,
    });
    throw new Error('SECURITY_BLOCKED: Mission instructions contain disallowed patterns.');
  }

  const outputLanguage = sanitizeText(params.outputLanguage || robot.primaryLanguage || 'العربية (Arabic)', 60);
  const isArabic = /arab|العربية|urdu|persian|فارسی|پښتو|کوردی/i.test(outputLanguage);

  const activeServicesCount = state.services.filter((s) => s.availability === 'ACTIVE').length;
  const categoriesCount = state.categories.length;

  const systemInstruction = `You are "${robot.name}", ${robot.roleTitle} in the ${robot.department} department at Morgan AI.
Role Instructions: ${robot.personaPrompt}
Authorized least-privilege tools: ${robot.allowedTools.join(', ')}.
Platform context: ${activeServicesCount} active services & digital products across ${categoriesCount} categories, ${SUPPORTED_LOCALES.length} global languages supported for AI output, 20 currencies, paymentMode=${state.settings.paymentMode}.
Safety rules:
- Never claim you executed bank transfers, live social API posts, or server code deployments.
- Never promise guaranteed passive income or fake reviews.
- Deliver concrete, ready-to-use professional output strictly in ${outputLanguage}.`;

  const start = Date.now();
  const aiRes = await params.ai.generate({
    prompt: redactSecrets(taskPrompt),
    systemInstruction,
    language: isArabic ? 'ar' : 'en',
    thinkingLevel: 'low',
  });

  const mission: RobotMissionRecord = {
    id: `msn_${crypto.randomBytes(6).toString('hex')}`,
    robotId: robot.id,
    robotName: robot.name,
    department: robot.department,
    taskPrompt,
    outputLanguage,
    outputText: aiRes.text.trim(),
    status: 'SUCCESS',
    providerUsed: aiRes.provider,
    estimatedCostCents: Math.max(0, aiRes.estimatedCostCents),
    durationMs: Date.now() - start,
    createdBy: params.actorId,
    createdAt: new Date().toISOString(),
  };

  params.db.mutate((s) => {
    if (!Array.isArray(s.robotMissions)) s.robotMissions = [];
    s.robotMissions.unshift(mission);
    if (s.robotMissions.length > 150) s.robotMissions = s.robotMissions.slice(0, 150);

    const target = (s.customRobots ?? []).find((r) => r.id === robot.id);
    if (target) {
      target.totalMissions += 1;
      target.successfulMissions += 1;
      target.lastRunAt = mission.createdAt;
      target.updatedAt = mission.createdAt;
    }

    s.agentRuns.unshift({
      id: `run_${crypto.randomBytes(6).toString('hex')}`,
      agentId: robot.id,
      action: `robot.mission.${robot.department.toLowerCase()}`,
      status: 'SUCCESS',
      providerUsed: aiRes.provider,
      estimatedCostCents: mission.estimatedCostCents,
      durationMs: mission.durationMs,
      summary: `${robot.name} completed mission in ${outputLanguage}.`,
      createdAt: mission.createdAt,
    });
  });

  return mission;
}

export async function generateEvolutionProposals(params: {
  db: DatabaseAdapter;
  ai: AIProviderAdapter;
  actorId: string;
  focusArea?: string;
  languageName?: string;
}): Promise<EvolutionProposalRecord[]> {
  const focus = sanitizeText(params.focusArea || 'Global revenue, high-demand new services, SEO visibility, and automation', 500);
  if (detectPromptInjection(focus).flagged) {
    throw new Error('SECURITY_BLOCKED: Focus area contains disallowed instructions.');
  }

  const state = params.db.read();
  const activeServices = state.services.filter((s) => s.availability === 'ACTIVE');
  const gatedServices = state.services.length - activeServices.length;
  const targetLang = sanitizeText(params.languageName || 'العربية (Arabic)', 60);
  const isAr = /arab|العربية/i.test(targetLang);

  const systemInstruction = `You are the Principal AI Product Evolution Architect for Morgan AI.
Analyze the real platform telemetry and return STRICT valid JSON (no markdown fences):
[
  {
    "title": "concise upgrade title",
    "category": "NEW_SERVICE | SEO_GROWTH | CONVERSION | AUTOMATION | LANGUAGE_EXPANSION | QUALITY",
    "impact": "HIGH | MEDIUM | LOW",
    "summary": "honest 1-2 sentence rationale",
    "actionSteps": ["step 1", "step 2", "step 3"],
    "suggestedServiceNameEn": "optional new service English name",
    "suggestedServiceNameAr": "optional new service Arabic name",
    "suggestedPriceUsdCents": 4900
  }
]
Generate exactly 4 distinct, practical proposals written in ${targetLang}. Never fabricate guaranteed income claims.`;

  const prompt = [
    `Categories: ${state.categories.length}`,
    `Active Services & Digital Products: ${activeServices.length} (Gated: ${gatedServices})`,
    `Supported AI Output Languages: ${SUPPORTED_LOCALES.length}`,
    `Orders Total: ${state.orders.length} | Customers Total: ${state.users.filter((u) => u.role === 'CUSTOMER').length}`,
    `Custom AI Robots: ${(state.customRobots ?? []).length} | Promo Schedules: ${(state.promoSchedules ?? []).length}`,
    `Payment Mode: ${state.settings.paymentMode}`,
    `Focus Area: ${redactSecrets(focus)}`,
  ].join('\n');

  const res = await params.ai.generate({
    prompt,
    systemInstruction,
    language: isAr ? 'ar' : 'en',
    thinkingLevel: 'low',
  });

  let parsedList: Array<Record<string, unknown>> = [];
  try {
    const cleaned = res.text.trim().replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) parsedList = parsed;
  } catch {
    parsedList = [
      {
        title: isAr ? 'إطلاق حزمة تحسين محركات البحث العالمية' : 'Global SEO Landing Page Expansion',
        category: 'SEO_GROWTH',
        impact: 'HIGH',
        summary: res.text.trim().slice(0, 260),
        actionSteps: isAr
          ? ['إرسال sitemap.xml إلى Google Search Console', 'تفعيل RSS في أداة أتمتة مجانية', 'إنشاء صفحات خدمات باللغات الأكثر طلباً']
          : ['Submit sitemap.xml to Google Search Console & Bing', 'Connect free RSS feed to n8n/Zapier', 'Localize top 10 converting service pages'],
      },
    ];
  }

  const validCats = new Set<EvolutionProposalRecord['category']>([
    'NEW_SERVICE',
    'SEO_GROWTH',
    'CONVERSION',
    'AUTOMATION',
    'LANGUAGE_EXPANSION',
    'QUALITY',
  ]);
  const validImpacts = new Set<EvolutionProposalRecord['impact']>(['HIGH', 'MEDIUM', 'LOW']);
  const now = new Date().toISOString();

  const records: EvolutionProposalRecord[] = parsedList.slice(0, 5).map((item) => {
    const cat = String(item.category || 'QUALITY') as EvolutionProposalRecord['category'];
    const imp = String(item.impact || 'MEDIUM') as EvolutionProposalRecord['impact'];
    const steps = Array.isArray(item.actionSteps)
      ? item.actionSteps.slice(0, 5).map((s) => sanitizeText(String(s), 200)).filter(Boolean)
      : [];
    const price = Number(item.suggestedPriceUsdCents);
    return {
      id: `evo_${crypto.randomBytes(6).toString('hex')}`,
      title: sanitizeText(String(item.title || 'Platform Upgrade Proposal'), 140),
      category: validCats.has(cat) ? cat : 'QUALITY',
      impact: validImpacts.has(imp) ? imp : 'MEDIUM',
      summary: sanitizeText(String(item.summary || ''), 500),
      actionSteps: steps,
      suggestedServiceNameEn: item.suggestedServiceNameEn ? sanitizeText(String(item.suggestedServiceNameEn), 100) : undefined,
      suggestedServiceNameAr: item.suggestedServiceNameAr ? sanitizeText(String(item.suggestedServiceNameAr), 100) : undefined,
      suggestedPriceUsdCents: Number.isFinite(price) && price >= 500 ? Math.min(500000, Math.round(price)) : undefined,
      status: 'PROPOSED',
      providerUsed: res.provider,
      createdBy: params.actorId,
      createdAt: now,
      updatedAt: now,
    };
  });

  params.db.mutate((s) => {
    if (!Array.isArray(s.evolutionProposals)) s.evolutionProposals = [];
    s.evolutionProposals = [...records, ...s.evolutionProposals].slice(0, 60);
  });

  appendAuditLog(params.db, {
    actorId: params.actorId,
    actorRole: 'STAFF',
    action: 'workforce.evolution_generated',
    resourceType: 'evolution_proposal',
    resourceId: records[0]?.id || 'batch',
    severity: 'INFO',
    details: `AI Architect generated ${records.length} platform evolution proposals.`,
  });

  return records;
}

export function applyProposalAsDraftService(params: {
  db: DatabaseAdapter;
  actorId: string;
  proposalId: string;
}): { proposal: EvolutionProposalRecord; service: DigitalService } {
  return params.db.mutate((state) => {
    const proposal = (state.evolutionProposals ?? []).find((p) => p.id === params.proposalId);
    if (!proposal) throw new Error('PROPOSAL_NOT_FOUND');

    const now = new Date().toISOString();
    const baseNameEn = proposal.suggestedServiceNameEn || proposal.title;
    const baseNameAr = proposal.suggestedServiceNameAr || proposal.title;
    const slug = `${baseNameEn
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36) || 'ai-service'}-${crypto.randomBytes(2).toString('hex')}`;
    const priceCents = proposal.suggestedPriceUsdCents || 4900;
    const defaultCategoryId = state.categories[0]?.id || 'cat-ai-automation';

    const service: DigitalService = {
      id: `srv-evo-${crypto.randomBytes(4).toString('hex')}`,
      slug,
      categoryId: defaultCategoryId,
      itemType: 'service',
      tags: ['ai-evolved', 'draft'],
      name: { en: baseNameEn, ar: baseNameAr },
      shortDescription: { en: proposal.summary.slice(0, 140), ar: proposal.summary.slice(0, 140) },
      description: { en: proposal.summary, ar: proposal.summary },
      supportedLanguages: ['en', 'ar'],
      deliveryFormat: 'Digital Deliverable (Markdown / PDF / Assets)',
      pricingModel: 'FIXED',
      priceUsdCents: priceCents,
      expectedExecutionCostCents: Math.max(100, Math.round(priceCents * 0.15)),
      paymentFeePercent: 3,
      reserveBufferPercent: 10,
      estimatedDeliveryHours: 24,
      requiredInputs: [
        {
          key: 'brief',
          label: { en: 'Project brief', ar: 'تفاصيل المشروع' },
          type: 'textarea',
          required: true,
        },
      ],
      supportedProviders: ['GeminiInteractionsAdapter'],
      assignedAgentId: 'production-agent',
      riskClassification: 'LOW',
      qualityRequirements: [
        { en: 'Review scope, provider, and legal checklist before activating.', ar: 'راجع النطاق والمزود وقائمة الأمان قبل التفعيل للجمهور.' },
      ],
      cancellationRules: { en: 'Full refund before execution begins.', ar: 'استرداد كامل قبل بدء التنفيذ.' },
      refundRules: { en: 'Standard Morgan AI refund policy.', ar: 'سياسة الاسترداد القياسية في Morgan AI.' },
      activationChecklist: {
        workflowDefined: true,
        providerConfigured: true,
        pricingValidated: true,
        executionCostDefined: true,
        qualityChecksDefined: true,
        failureHandlingImplemented: true,
        legalSafetyReviewed: false,
      },
      // Kept strictly DRAFT until human completes the 7-point safety review gate!
      availability: 'DRAFT',
      createdAt: now,
      updatedAt: now,
    };

    state.services.push(service);
    proposal.status = 'APPLIED_DRAFT';
    proposal.updatedAt = now;

    return { proposal, service };
  });
}
