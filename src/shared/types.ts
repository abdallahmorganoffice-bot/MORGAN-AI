export type Language = 'en' | 'ar';
export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'SAR'
  | 'AED'
  | 'EGP'
  | 'KWD'
  | 'QAR'
  | 'BHD'
  | 'OMR'
  | 'JOD'
  | 'MAD'
  | 'TRY'
  | 'CAD'
  | 'AUD'
  | 'INR'
  | 'JPY'
  | 'CNY'
  | 'BRL'
  | 'CHF';
export type ThemeMode = 'light' | 'dark';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'FINANCE_MANAGER'
  | 'OPERATIONS_MANAGER'
  | 'SUPPORT_MANAGER'
  | 'SUPPORT_AGENT'
  | 'SERVICE_MANAGER'
  | 'CUSTOMER';

export type OrderStatus =
  | 'DRAFT'
  | 'PENDING_PAYMENT'
  | 'PAYMENT_VERIFICATION'
  | 'FUNDED'
  | 'COST_RESERVED'
  | 'QUEUED'
  | 'PROCESSING'
  | 'QUALITY_REVIEW'
  | 'COMPLETED'
  | 'DELIVERED'
  | 'PAYMENT_FAILED'
  | 'PAYMENT_REJECTED'
  | 'INSUFFICIENT_FUNDS'
  | 'PROVIDER_FAILED'
  | 'EXECUTION_FAILED'
  | 'QUALITY_FAILED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'CANCELLED';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type PricingModel = 'FIXED' | 'TIERED' | 'PER_WORD' | 'CUSTOM_QUOTE';
export type ServiceAvailability = 'ACTIVE' | 'DRAFT' | 'PAUSED' | 'BLOCKED_CONFIG';
export type ChatAgentType =
  | 'CUSTOMER_SUPPORT'
  | 'SALES'
  | 'ORDERS'
  | 'BILLING'
  | 'TECHNICAL_SUPPORT'
  | 'RETENTION'
  | 'LANGUAGE_SUPPORT';

export type ConversationStatus = 'OPEN' | 'WAITING_CUSTOMER' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
export type PriorityLevel = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface LocalizedText {
  en: string;
  ar: string;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  language: Language;
  preferredResponseLanguage?: string;
  currency: CurrencyCode;
  passwordHash: string;
  mfaEnabled: boolean;
  referralCode: string;
  referredByUserId?: string;
  marketingConsent: boolean;
  googleSub?: string;
  googleLinked?: boolean;
  googleEmail?: string;
  googlePhotoUrl?: string;
  phoneNumber?: string;
  phoneVerified?: boolean;
  recoveryEmail?: string;
  sessionVersion?: number;
  failedLoginAttempts?: number;
  lockedUntil?: string;
  accountStatus?: 'ACTIVE' | 'LOCKED' | 'SUSPENDED';
  lastSecurityEventAt?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  language: Language;
  preferredResponseLanguage?: string;
  currency: CurrencyCode;
  mfaEnabled: boolean;
  referralCode: string;
  referredByUserId?: string;
  marketingConsent: boolean;
  googleLinked?: boolean;
  googleEmail?: string;
  googlePhotoUrl?: string;
  phoneNumber?: string;
  phoneVerified?: boolean;
  recoveryEmail?: string;
  sessionVersion?: number;
  failedLoginAttempts?: number;
  lockedUntil?: string;
  accountStatus?: 'ACTIVE' | 'LOCKED' | 'SUSPENDED';
  lastSecurityEventAt?: string;
  createdAt: string;
  lastLoginAt?: string;
}

export interface ServiceCategory {
  id: string;
  slug: string;
  name: LocalizedText;
  description: LocalizedText;
  orderIndex: number;
  imageUrl?: string;
}

export interface ServiceInputField {
  key: string;
  label: LocalizedText;
  type: 'text' | 'textarea' | 'select' | 'url' | 'number';
  required: boolean;
  placeholder?: LocalizedText;
  options?: { value: string; label: LocalizedText }[];
}

export interface ServiceActivationChecklist {
  workflowDefined: boolean;
  providerConfigured: boolean;
  pricingValidated: boolean;
  executionCostDefined: boolean;
  qualityChecksDefined: boolean;
  failureHandlingImplemented: boolean;
  legalSafetyReviewed: boolean;
}

export type CatalogItemType = 'service' | 'digital_product';

export interface DigitalService {
  id: string;
  slug: string;
  categoryId: string;
  itemType?: CatalogItemType;
  tags?: string[];
  unavailableReason?: LocalizedText;
  name: LocalizedText;
  shortDescription: LocalizedText;
  description: LocalizedText;
  supportedLanguages: string[];
  deliveryFormat: string;
  pricingModel: PricingModel;
  priceUsdCents: number;
  expectedExecutionCostCents: number;
  paymentFeePercent: number;
  reserveBufferPercent: number;
  estimatedDeliveryHours: number;
  requiredInputs: ServiceInputField[];
  supportedProviders: string[];
  assignedAgentId: string;
  riskClassification: RiskLevel;
  qualityRequirements: LocalizedText[];
  cancellationRules: LocalizedText;
  refundRules: LocalizedText;
  activationChecklist: ServiceActivationChecklist;
  availability: ServiceAvailability;
  featured?: boolean;
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderRecord {
  id: string;
  name: string;
  type: 'AI' | 'PAYMENT' | 'STORAGE' | 'DATABASE' | 'AUTH' | 'NOTIFICATION';
  adapter: string;
  mode: 'LIVE' | 'SANDBOX' | 'LOCAL' | 'UNCONFIGURED';
  configured: boolean;
  enabled: boolean;
  dailySpendLimitCents: number;
  dailySpentCents: number;
  timeoutMs: number;
  maxRetries: number;
  circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  consecutiveFailures: number;
  lastHealthCheckAt?: string;
  lastError?: string;
  notes: string;
}

export interface AgentDefinition {
  id: string;
  name: LocalizedText;
  role: string;
  description: LocalizedText;
  allowedTools: string[];
  maxSpendCentsPerRun: number;
  requiresHumanApprovalForHighRisk: boolean;
  enabled: boolean;
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerId: string;
  serviceId: string;
  serviceName: LocalizedText;
  status: OrderStatus;
  currency: CurrencyCode;
  subtotalCentsUsd: number;
  paymentFeeCentsUsd: number;
  reserveBufferCentsUsd: number;
  expectedCostCentsUsd: number;
  totalChargedCentsUsd: number;
  totalChargedDisplayCents: number;
  fxRateApplied: number;
  fundedAmountCentsUsd: number;
  reservedAmountCentsUsd: number;
  inputs: Record<string, string>;
  outputSummary?: string;
  outputContent?: string;
  outputArtifactId?: string;
  qualityReviewNotes?: string;
  paymentId?: string;
  idempotencyKey: string;
  assignedAgentId: string;
  stateHistory: {
    from: OrderStatus | null;
    to: OrderStatus;
    reason: string;
    actorId: string;
    timestamp: string;
  }[];
  createdAt: string;
  updatedAt: string;
  deliveredAt?: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  customerId: string;
  provider: string;
  mode: 'SANDBOX' | 'LIVE';
  amountCentsUsd: number;
  currency: CurrencyCode;
  displayAmountCents: number;
  status: 'INITIATED' | 'PENDING_VERIFICATION' | 'CLEARED' | 'FAILED' | 'REJECTED' | 'REFUNDED';
  providerSessionId: string;
  providerEventId?: string;
  clearedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentEventRecord {
  id: string;
  providerEventId: string;
  paymentId: string;
  orderId: string;
  eventType: string;
  signatureVerified: boolean;
  payloadHash: string;
  processedAt: string;
}

export type LedgerEntryType =
  | 'PAYMENT_CLEARED'
  | 'COST_RESERVED'
  | 'COST_RELEASED'
  | 'EXECUTION_SPENT'
  | 'PAYMENT_FEE'
  | 'RESERVE_ALLOCATED'
  | 'REFUND_ISSUED'
  | 'REFERRAL_REWARD'
  | 'PAYOUT_ISSUED';

export type ManualPaymentMethod = 'BANK_TRANSFER' | 'PAYPAL' | 'BINANCE_PAY';

export interface ManualPaymentSubmissionRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  paymentId: string;
  customerId: string;
  customerEmail: string;
  method: ManualPaymentMethod;
  amountCentsUsd: number;
  currency: CurrencyCode;
  displayAmountCents: number;
  transferReference: string;
  payerNote?: string;
  status: 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type PayoutDestinationType = 'BANK_WIRE' | 'PAYPAL' | 'BINANCE_PAY' | 'WISE' | 'PAYONEER';

export interface PayoutRequestRecord {
  id: string;
  destinationType: PayoutDestinationType;
  destinationSummary: string;
  amountCentsUsd: number;
  currency: CurrencyCode;
  status: 'REQUESTED' | 'PAID' | 'CANCELLED';
  externalReference?: string;
  note?: string;
  requestedBy: string;
  settledBy?: string;
  settledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerPayoutChannels {
  bank: {
    enabled: boolean;
    accountHolder: string;
    bankName: string;
    country: string;
    currency: CurrencyCode;
    ibanOrAccount: string;
    swiftBic?: string;
    instapayOrLocalHandle?: string;
    instructions?: string;
  };
  paypal: {
    enabled: boolean;
    paypalEmail: string;
    paypalMeUrl: string;
    instructions?: string;
  };
  binance: {
    enabled: boolean;
    binancePayId: string;
    cryptoNetwork: 'TRC20' | 'BEP20' | 'ERC20' | 'BINANCE_PAY';
    walletAddress: string;
    instructions?: string;
  };
}

export interface LedgerEntry {
  id: string;
  entryType: LedgerEntryType;
  direction: 'CREDIT' | 'DEBIT';
  amountCentsUsd: number;
  orderId?: string;
  customerId?: string;
  referenceId: string;
  description: string;
  actorId: string;
  timestamp: string;
  previousHash: string;
  hash: string;
}

export interface CostReservation {
  id: string;
  orderId: string;
  amountCentsUsd: number;
  status: 'ACTIVE' | 'CONSUMED' | 'RELEASED';
  createdAt: string;
  updatedAt: string;
}

export interface RefundRecord {
  id: string;
  orderId: string;
  paymentId: string;
  customerId: string;
  amountCentsUsd: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED';
  requestedBy: string;
  resolvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobRecord {
  id: string;
  orderId: string;
  agentId: string;
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'DEAD_LETTER';
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface AgentRunRecord {
  id: string;
  agentId: string;
  orderId?: string;
  conversationId?: string;
  action: string;
  status: 'SUCCESS' | 'FAILED' | 'BLOCKED' | 'NEEDS_APPROVAL';
  providerUsed: string;
  estimatedCostCents: number;
  durationMs: number;
  summary: string;
  createdAt: string;
}

export interface ConversationRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  orderId?: string;
  chatAgentType: ChatAgentType;
  language: Language;
  status: ConversationStatus;
  priority: PriorityLevel;
  assignedStaffId?: string;
  humanTakeover: boolean;
  tags: string[];
  rating?: number;
  feedbackText?: string;
  previousInteractionId?: string;
  lastMessageAt: string;
  firstResponseAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  senderRole: 'CUSTOMER' | 'AI_AGENT' | 'HUMAN_AGENT' | 'SYSTEM';
  senderId: string;
  senderName: string;
  content: string;
  language: Language;
  attachment?: {
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  };
  createdAt: string;
}

export interface InternalNoteRecord {
  id: string;
  conversationId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface StoredFileRecord {
  id: string;
  ownerId: string;
  scope: 'CHAT_ATTACHMENT' | 'ORDER_DELIVERABLE' | 'ORDER_INPUT';
  relatedId: string;
  fileName: string;
  safeStorageName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'ORDER' | 'PAYMENT' | 'CHAT' | 'REFERRAL' | 'SECURITY' | 'SYSTEM';
  read: boolean;
  createdAt: string;
}

export interface ReferralRecord {
  id: string;
  referrerUserId: string;
  referredUserId: string;
  orderId?: string;
  rewardCentsUsd: number;
  status: 'PENDING_CONVERSION' | 'APPROVED' | 'REJECTED';
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  details: string;
  timestamp: string;
}

export interface SavedReply {
  id: string;
  title: string;
  category: ChatAgentType;
  contentEn: string;
  contentAr: string;
}

export interface SystemSettings {
  platformName: string;
  defaultLanguage: Language;
  defaultCurrency: CurrencyCode;
  paymentMode: 'SANDBOX' | 'LIVE';
  livePaymentsEnabled: boolean;
  payoutProvider: string;
  payoutAccountMasked: string;
  payoutBankName?: string;
  payoutCountry?: string;
  payoutCurrency?: CurrencyCode;
  payoutIbanLast4?: string;
  payoutStatus: 'CONFIGURATION_REQUIRED' | 'SANDBOX_ONLY' | 'VERIFIED';
  ownerPayoutChannels?: OwnerPayoutChannels;
  referralRewardPercent: number;
  dailyAiSpendLimitCents: number;
  maxUploadBytes: number;
  supportEmail: string;
  companyLegalName: string;
  seoBaseUrl: string;
  maintenanceMode: boolean;
}

export type SecurityEventType =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'BRUTE_FORCE_LOCKOUT'
  | 'GOOGLE_SIGN_IN'
  | 'GOOGLE_LINKED'
  | 'GOOGLE_UNLINKED'
  | 'GOOGLE_RECOVERY'
  | 'PHONE_LINKED'
  | 'PHONE_RECOVERY_REQUEST'
  | 'PHONE_RECOVERY_COMPLETE'
  | 'PASSWORD_CHANGED'
  | 'SESSIONS_REVOKED'
  | 'ACCOUNT_UNLOCKED'
  | 'PROMPT_INJECTION_BLOCKED'
  | 'RATE_LIMIT_TRIGGERED';

export interface SecurityEventRecord {
  id: string;
  userId?: string;
  emailMasked?: string;
  eventType: SecurityEventType;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  ipHash: string;
  userAgent?: string;
  details: string;
  timestamp: string;
}

export interface PhoneRecoveryChallenge {
  id: string;
  userId: string;
  phoneMasked: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  maxAttempts: number;
  consumed: boolean;
  deliveryStatus: 'SMS_GATEWAY_REQUIRED' | 'SENT';
  createdAt: string;
}

export interface AnalyticsEventRecord {
  id: string;
  eventType: string;
  userId?: string;
  path: string;
  metadata?: Record<string, string | number | boolean>;
  timestamp: string;
}

export type MarketingPlatform =
  | 'SEO_ARTICLE'
  | 'LINKEDIN'
  | 'X_THREAD'
  | 'INSTAGRAM'
  | 'YOUTUBE_SCRIPT'
  | 'TIKTOK_SCRIPT'
  | 'EMAIL_NEWSLETTER'
  | 'AD_COPY'
  | 'PRESS_RELEASE'
  | 'GLOBAL_LAUNCH';

export interface MarketingCampaignRecord {
  id: string;
  title: string;
  platform: MarketingPlatform;
  targetLanguage: string;
  targetRegion: string;
  serviceId?: string;
  objective: string;
  content: string;
  status: 'DRAFT_READY' | 'APPROVED' | 'ARCHIVED';
  externalPublishingStatus: 'CONNECTOR_REQUIRED';
  providerUsed: string;
  estimatedCostCents: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyReportRecord {
  id: string;
  reportDate: string; // YYYY-MM-DD (UTC)
  generatedAt: string;
  generatedBy: string;
  paymentMode: 'SANDBOX' | 'LIVE';
  livePaymentsEnabled: boolean;
  metrics: {
    ordersCreatedToday: number;
    ordersTotal: number;
    ordersDeliveredTotal: number;
    ordersFundedTotal: number;
    ordersPendingPaymentTotal: number;
    ordersFailedTotal: number;
    customersNewToday: number;
    customersTotal: number;
    openConversations: number;
    escalatedConversations: number;
    activeServicesCount: number;
    gatedServicesCount: number;
    agentRunsTotal: number;
    agentRunsSuccess: number;
    agentRunsFailed: number;
    campaignsTotal: number;
    campaignsToday: number;
  };
  financials: {
    clearedRevenueDayCentsUsd: number;
    clearedRevenueTotalCentsUsd: number;
    paymentFeesTotalCentsUsd: number;
    reservedCostsCentsUsd: number;
    executionSpentTotalCentsUsd: number;
    refundsTotalCentsUsd: number;
    referralRewardsTotalCentsUsd: number;
    estimatedNetProfitTotalCentsUsd: number;
    ledgerBalanced: boolean;
  };
  notes: string[];
  summaryMarkdown: string;
}

export type PromoAspectRatio = '16:9' | '9:16' | '1:1' | '4:5';
export type PromoThemeId = 'royal_blue' | 'emerald_trust' | 'obsidian_gold' | 'sunset_launch' | 'clean_light';
export type PromoChannelId =
  | 'seo_rss'
  | 'telegram'
  | 'webhook'
  | 'youtube'
  | 'tiktok'
  | 'instagram'
  | 'facebook'
  | 'x'
  | 'linkedin'
  | 'email';

export interface PromoVideoScene {
  id: string;
  headline: string;
  subline: string;
  durationSec: number;
}

export interface PromoAssetRecord {
  id: string;
  kind: 'AD_IMAGE' | 'PROMO_VIDEO';
  title: string;
  languageCode: string;
  direction: 'rtl' | 'ltr';
  aspectRatio: PromoAspectRatio;
  themeId: PromoThemeId;
  badgeText: string;
  headline: string;
  subtitle: string;
  offerText: string;
  ctaText: string;
  footerUrl: string;
  serviceId?: string;
  thumbnailDataUrl?: string;
  scenes?: PromoVideoScene[];
  hashtags?: string[];
  aiProviderUsed?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type PromoScheduleStatus = 'SCHEDULED' | 'PUBLISHED_LIVE' | 'PARTIAL_CONNECTOR_REQUIRED' | 'CONNECTOR_REQUIRED' | 'CANCELLED' | 'FAILED';

export interface PromoChannelDeliveryResult {
  channel: PromoChannelId;
  status: 'PUBLISHED' | 'QUEUED_FEED' | 'CONNECTOR_REQUIRED' | 'FAILED';
  detail: string;
}

export interface PromoScheduleRecord {
  id: string;
  assetId?: string;
  title: string;
  caption: string;
  hashtags: string[];
  targetLanguage: string;
  targetRegion: string;
  channels: PromoChannelId[];
  scheduledAt: string;
  status: PromoScheduleStatus;
  deliveries: PromoChannelDeliveryResult[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type RobotDepartment =
  | 'EXECUTIVE'
  | 'SALES'
  | 'MARKETING'
  | 'SUPPORT'
  | 'OPERATIONS'
  | 'ENGINEERING'
  | 'DESIGN'
  | 'TRANSLATION'
  | 'SEO'
  | 'FINANCE_ANALYST'
  | 'QA_SECURITY'
  | 'CUSTOM';

export interface CustomRobotRecord {
  id: string;
  name: string;
  department: RobotDepartment;
  roleTitle: string;
  personaPrompt: string;
  primaryLanguage: string;
  allowedTools: string[];
  maxSpendCentsPerRun: number;
  requiresHumanApproval: boolean;
  enabled: boolean;
  totalMissions: number;
  successfulMissions: number;
  lastRunAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RobotMissionRecord {
  id: string;
  robotId: string;
  robotName: string;
  department: RobotDepartment;
  taskPrompt: string;
  outputLanguage: string;
  outputText: string;
  status: 'SUCCESS' | 'FAILED' | 'BLOCKED';
  providerUsed: string;
  estimatedCostCents: number;
  durationMs: number;
  createdBy: string;
  createdAt: string;
}

export interface EvolutionProposalRecord {
  id: string;
  title: string;
  category: 'NEW_SERVICE' | 'SEO_GROWTH' | 'CONVERSION' | 'AUTOMATION' | 'LANGUAGE_EXPANSION' | 'QUALITY';
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  summary: string;
  actionSteps: string[];
  suggestedServiceNameEn?: string;
  suggestedServiceNameAr?: string;
  suggestedPriceUsdCents?: number;
  status: 'PROPOSED' | 'APPROVED' | 'APPLIED_DRAFT' | 'DISMISSED';
  providerUsed: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseState {
  meta: {
    version: number;
    adminClaimed: boolean;
    updatedAt: string;
  };
  users: UserRecord[];
  categories: ServiceCategory[];
  services: DigitalService[];
  providers: ProviderRecord[];
  agents: AgentDefinition[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  paymentEvents: PaymentEventRecord[];
  ledger: LedgerEntry[];
  costReservations: CostReservation[];
  refunds: RefundRecord[];
  jobs: JobRecord[];
  agentRuns: AgentRunRecord[];
  conversations: ConversationRecord[];
  messages: ChatMessageRecord[];
  internalNotes: InternalNoteRecord[];
  files: StoredFileRecord[];
  notifications: NotificationRecord[];
  referrals: ReferralRecord[];
  auditLogs: AuditLogRecord[];
  savedReplies: SavedReply[];
  settings: SystemSettings;
  analyticsEvents: AnalyticsEventRecord[];
  dailyReports?: DailyReportRecord[];
  marketingCampaigns?: MarketingCampaignRecord[];
  promoAssets?: PromoAssetRecord[];
  promoSchedules?: PromoScheduleRecord[];
  customRobots?: CustomRobotRecord[];
  robotMissions?: RobotMissionRecord[];
  evolutionProposals?: EvolutionProposalRecord[];
  securityEvents?: SecurityEventRecord[];
  phoneRecoveryChallenges?: PhoneRecoveryChallenge[];
  manualPayments?: ManualPaymentSubmissionRecord[];
  payoutRequests?: PayoutRequestRecord[];
}
