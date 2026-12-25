import type { DatabaseState, Language } from '../../src/shared/types';

export interface DatabaseAdapter {
  readonly adapterName: string;
  read(): DatabaseState;
  mutate<T>(fn: (state: DatabaseState) => T): T;
  resetForTests?(): void;
}

export interface AIRequest {
  prompt: string;
  systemInstruction: string;
  language: Language;
  previousInteractionId?: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
}

export interface AIResponse {
  text: string;
  interactionId?: string;
  provider: string;
  model: string;
  durationMs: number;
  estimatedCostCents: number;
}

export interface AIProviderAdapter {
  readonly adapterName: string;
  isConfigured(): boolean;
  generate(req: AIRequest): Promise<AIResponse>;
  stream(
    req: AIRequest,
    onDelta: (chunk: string) => void,
  ): Promise<Omit<AIResponse, 'text'> & { text: string }>;
  healthCheck(): Promise<{ ok: boolean; status: string; latencyMs: number; detail: string }>;
}

export interface CheckoutSessionResult {
  sessionId: string;
  provider: string;
  mode: 'SANDBOX' | 'LIVE';
  amountCentsUsd: number;
  status: 'INITIATED' | 'CONFIGURATION_REQUIRED';
  webhookPayloadPreview?: Record<string, unknown>;
  webhookSignaturePreview?: string;
  message: string;
}

export interface PaymentProviderAdapter {
  readonly adapterName: string;
  readonly mode: 'SANDBOX' | 'LIVE';
  isConfigured(): boolean;
  createCheckoutSession(params: {
    orderId: string;
    paymentId: string;
    amountCentsUsd: number;
    currency: string;
  }): CheckoutSessionResult;
  verifyWebhookSignature(rawPayload: string, signature: string): boolean;
  signPayload(rawPayload: string): string;
}

export interface StorageAdapter {
  readonly adapterName: string;
  readonly enabled?: boolean;
  saveFile(params: { safeStorageName: string; content: Buffer }): { sizeBytes: number; sha256: string };
  readFile(safeStorageName: string): Buffer;
  deleteFile(safeStorageName: string): void;
  exists(safeStorageName: string): boolean;
}

export interface ChatRepository {
  readonly adapterName: string;
  listConversations(filter: { customerId?: string; status?: string }): unknown[];
  getConversationMessages(conversationId: string, customerId?: string): unknown[];
  appendMessage(conversationId: string, message: Record<string, unknown>): unknown;
  appendPrivateNote(conversationId: string, note: Record<string, unknown>): unknown;
}

export interface RealtimeTransport {
  readonly adapterName: string;
  readonly mode: 'POLLING' | 'SSE' | 'WEBSOCKET' | 'DISABLED';
  publish(channel: string, event: string, payload: unknown): Promise<void>;
}

export interface EmailProvider {
  readonly adapterName: string;
  isConfigured(): boolean;
  sendEmail(params: { to: string; subject: string; text: string }): Promise<{
    sent: boolean;
    status: 'SENT' | 'BLOCKED_FREE_TIER' | 'UNCONFIGURED';
    detail: string;
  }>;
}

export interface JobQueue {
  readonly adapterName: string;
  enqueue(job: { orderId: string; agentId: string; idempotencyKey: string }): { jobId: string; status: string };
  claimNextPending(nowIso?: string): { jobId: string; orderId: string; agentId: string } | null;
  markCompleted(jobId: string): void;
  markFailed(jobId: string, errorMessage: string): void;
}

