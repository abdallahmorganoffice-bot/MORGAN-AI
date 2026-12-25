import { GoogleGenAI } from '@google/genai';
import type { AIProviderAdapter, AIRequest, AIResponse } from './types';

const DEFAULT_MODEL = 'gemini-helium';

export class GeminiInteractionsAdapter implements AIProviderAdapter {
  public readonly adapterName = 'GeminiInteractionsAdapter';
  private client: GoogleGenAI | null = null;
  private consecutiveFailures = 0;
  private circuitOpenedAt: number | null = null;
  private readonly failureThreshold = 4;
  private readonly circuitCooldownMs = 30_000;

  private getApiKey(): string {
    const key = process.env.GEMINI_API_KEY || '';
    if (!key || key === 'MY_GEMINI_API_KEY') return '';
    return key;
  }

  public isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  private getClient(): GoogleGenAI {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY_MISSING: Server AI credentials are not configured in environment secrets.');
    }
    if (!this.client) {
      this.client = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
    }
    return this.client;
  }

  private checkCircuit(): void {
    if (this.circuitOpenedAt) {
      if (Date.now() - this.circuitOpenedAt < this.circuitCooldownMs) {
        throw new Error('PROVIDER_CIRCUIT_OPEN: AI provider temporarily paused after repeated failures.');
      }
      this.circuitOpenedAt = null;
      this.consecutiveFailures = 0;
    }
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.circuitOpenedAt = null;
  }

  private recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.circuitOpenedAt = Date.now();
    }
  }

  public getCircuitState(): { state: 'CLOSED' | 'OPEN' | 'HALF_OPEN'; consecutiveFailures: number } {
    if (this.circuitOpenedAt && Date.now() - this.circuitOpenedAt < this.circuitCooldownMs) {
      return { state: 'OPEN', consecutiveFailures: this.consecutiveFailures };
    }
    if (this.circuitOpenedAt) {
      return { state: 'HALF_OPEN', consecutiveFailures: this.consecutiveFailures };
    }
    return { state: 'CLOSED', consecutiveFailures: this.consecutiveFailures };
  }

  private async withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('GEMINI_API_KEY_MISSING') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
          throw err;
        }
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 350 * Math.pow(2, attempt)));
        }
      }
    }
    throw lastError;
  }

  public async generate(req: AIRequest): Promise<AIResponse> {
    this.checkCircuit();
    const start = Date.now();
    const ai = this.getClient();

    try {
      const interaction = await this.withRetry(async () => {
        return await ai.interactions.create({
          model: DEFAULT_MODEL,
          input: req.prompt,
          system_instruction: req.systemInstruction,
          generation_config: req.thinkingLevel ? { thinking_level: req.thinkingLevel } : undefined,
          store: false,
        });
      });

      this.recordSuccess();
      const text = interaction.output_text ?? '';
      const durationMs = Date.now() - start;
      const estimatedCostCents = Math.max(1, Math.ceil((req.prompt.length + text.length) / 6000));
      return {
        text,
        interactionId: interaction.id,
        provider: this.adapterName,
        model: DEFAULT_MODEL,
        durationMs,
        estimatedCostCents,
      };
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  public async stream(
    req: AIRequest,
    onDelta: (chunk: string) => void,
  ): Promise<AIResponse> {
    this.checkCircuit();
    const start = Date.now();
    const ai = this.getClient();

    try {
      const stream = await ai.interactions.create({
        model: DEFAULT_MODEL,
        input: req.prompt,
        system_instruction: req.systemInstruction,
        generation_config: req.thinkingLevel ? { thinking_level: req.thinkingLevel } : { thinking_level: 'low' },
        stream: true,
        store: false,
      });

      let fullText = '';
      let interactionId = '';
      for await (const event of stream) {
        if (event.event_type === 'interaction.created' || event.event_type === 'interaction.completed') {
          interactionId = event.interaction.id || interactionId;
        } else if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          fullText += event.delta.text;
          onDelta(event.delta.text);
        }
      }

      this.recordSuccess();
      const durationMs = Date.now() - start;
      const estimatedCostCents = Math.max(1, Math.ceil((req.prompt.length + fullText.length) / 6000));
      return {
        text: fullText,
        interactionId: interactionId || undefined,
        provider: this.adapterName,
        model: DEFAULT_MODEL,
        durationMs,
        estimatedCostCents,
      };
    } catch (err) {
      this.recordFailure();
      throw err;
    }
  }

  public async healthCheck(): Promise<{ ok: boolean; status: string; latencyMs: number; detail: string }> {
    const start = Date.now();
    if (!this.isConfigured()) {
      return {
        ok: false,
        status: 'UNCONFIGURED',
        latencyMs: 0,
        detail: 'GEMINI_API_KEY is not configured in server environment secrets.',
      };
    }
    try {
      const ai = this.getClient();
      const interaction = await ai.interactions.create({
        model: DEFAULT_MODEL,
        input: 'Reply strictly with OK.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
      return {
        ok: Boolean(interaction.output_text),
        status: 'HEALTHY',
        latencyMs: Date.now() - start,
        detail: `Verified response from ${DEFAULT_MODEL}.`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'ERROR',
        latencyMs: Date.now() - start,
        detail: err instanceof Error ? err.message : 'Health check failed.',
      };
    }
  }
}
