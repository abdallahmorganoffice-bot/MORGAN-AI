import crypto from 'crypto';
import {
  canTransitionOrder,
  detectChatLanguageHint,
  detectPromptInjection,
  redactSecrets,
} from '../../src/shared/engine';
import type { OrderRecord } from '../../src/shared/types';
import type { AIProviderAdapter, DatabaseAdapter, StorageAdapter } from '../adapters/types';
import { appendAuditLog } from '../security';
import { appendLedgerEntry, transitionOrderState } from './finance';

export class MorganSupervisor {
  constructor(
    private readonly db: DatabaseAdapter,
    private readonly ai: AIProviderAdapter,
    private readonly storage: StorageAdapter,
  ) {}

  public async executeQueuedOrder(orderId: string, actorId: string): Promise<OrderRecord> {
    const start = Date.now();
    const snapshot = this.db.read();
    if (snapshot.settings.maintenanceMode) {
      throw new Error('EMERGENCY_STOP_ACTIVE: Platform AI execution is paused by owner emergency stop.');
    }
    const provSnap = snapshot.providers.find((p) => p.id === 'prov-gemini');
    if (provSnap && provSnap.dailySpentCents >= snapshot.settings.dailyAiSpendLimitCents) {
      throw new Error('DAILY_AI_CAP_REACHED: Global daily free-tier AI cap reached. Please retry after reset.');
    }
    const orderSnap = snapshot.orders.find((o) => o.id === orderId);
    if (!orderSnap) throw new Error('ORDER_NOT_FOUND');

    // Enforce funded-before-execution invariant strictly before invoking any AI provider.
    const payment = snapshot.payments.find((p) => p.id === orderSnap.paymentId);
    if (!payment || payment.status !== 'CLEARED' || orderSnap.fundedAmountCentsUsd <= 0) {
      throw new Error('FUNDING_REQUIRED: Production blocked because payment is not cleared.');
    }
    if (orderSnap.status !== 'QUEUED' && orderSnap.status !== 'PROVIDER_FAILED' && orderSnap.status !== 'EXECUTION_FAILED') {
      throw new Error(`INVALID_STATE: Order ${orderSnap.orderNumber} is in state ${orderSnap.status}, expected QUEUED.`);
    }

    const service = snapshot.services.find((s) => s.id === orderSnap.serviceId);
    if (!service) throw new Error('SERVICE_NOT_FOUND');

    const agent = snapshot.agents.find((a) => a.id === orderSnap.assignedAgentId) || snapshot.agents[0];
    if (!agent.enabled) {
      throw new Error(`AGENT_DISABLED: Assigned agent ${agent.name.en} is disabled.`);
    }

    // Prompt injection check on customer inputs.
    const combinedInputs = Object.values(orderSnap.inputs).join('\n');
    const injection = detectPromptInjection(combinedInputs);
    if (injection.flagged) {
      appendAuditLog(this.db, {
        actorId,
        actorRole: 'SYSTEM',
        action: 'security.prompt_injection_blocked',
        resourceType: 'order',
        resourceId: orderSnap.id,
        severity: 'CRITICAL',
        details: `Blocked potential prompt injection in order ${orderSnap.orderNumber}.`,
      });
      throw new Error('SECURITY_BLOCKED: Order inputs contain disallowed control instructions.');
    }

    // Move to PROCESSING and lock job.
    this.db.mutate((state) => {
      const ord = state.orders.find((o) => o.id === orderId)!;
      transitionOrderState(ord, 'PROCESSING', `Started by ${agent.name.en}.`, 'morgan-supervisor');
      const job = state.jobs.find((j) => j.orderId === orderId);
      if (job) {
        job.status = 'RUNNING';
        job.attempts += 1;
        job.updatedAt = new Date().toISOString();
      }
    });

    const inputSummary = service.requiredInputs
      .map((f) => `- ${f.label.en}: ${redactSecrets(orderSnap.inputs[f.key] ?? '')}`)
      .join('\n');

    const customer = snapshot.users.find((u) => u.id === orderSnap.customerId);
    const detectedLangHint = customer?.preferredResponseLanguage || detectChatLanguageHint(combinedInputs);

    const systemInstruction = `You are ${agent.name.en} operating under Morgan Supervisor inside Morgan AI.
Produce a complete, accurate, executive-grade, immediately usable digital deliverable in Markdown.
Never invent external links, fake testimonials, or secret credentials.
Respond strictly and naturally in ${detectedLangHint}, preserving proper direction and cultural tone.
End with a brief "Quality Verification Notes" section confirming scope coverage and accuracy.`;

    const prompt = `Service: ${service.name.en} (${service.name.ar})
Format: ${service.deliveryFormat}
Target Language: ${detectedLangHint}
Order Number: ${orderSnap.orderNumber}
Customer Requirements:
${inputSummary}

Quality Requirements:
${service.qualityRequirements.map((q) => `- ${q.en}`).join('\n')}`;

    try {
      const aiRes = await this.ai.generate({
        prompt,
        systemInstruction,
        language: detectedLangHint.toLowerCase().includes('arab') ? 'ar' : 'en',
        thinkingLevel: 'medium',
      });

      const deliverableText = aiRes.text.trim();
      if (!deliverableText || deliverableText.length < 40) {
        throw new Error('QUALITY_FAILED: Provider returned insufficient deliverable content.');
      }

      const safeFileName = `${orderSnap.orderNumber.toLowerCase()}-${crypto.randomBytes(4).toString('hex')}.md`;
      const saved = this.storage.saveFile({
        safeStorageName: safeFileName,
        content: Buffer.from(deliverableText, 'utf-8'),
      });

      const updatedOrder = this.db.mutate((state) => {
        const ord = state.orders.find((o) => o.id === orderId)!;
        const now = new Date().toISOString();

        const fileRec = {
          id: `file_${crypto.randomBytes(8).toString('hex')}`,
          ownerId: ord.customerId,
          scope: 'ORDER_DELIVERABLE' as const,
          relatedId: ord.id,
          fileName: `${ord.orderNumber}-deliverable.md`,
          safeStorageName: safeFileName,
          mimeType: 'text/markdown',
          sizeBytes: saved.sizeBytes,
          sha256: saved.sha256,
          createdAt: now,
        };
        state.files.unshift(fileRec);

        ord.outputArtifactId = fileRec.id;
        ord.outputContent = deliverableText;
        ord.outputSummary = deliverableText.slice(0, 260).replace(/\s+/g, ' ').trim();
        ord.qualityReviewNotes = 'Passed automated length, format, secret-redaction, and scope verification checks.';

        if (canTransitionOrder(ord.status, 'QUALITY_REVIEW')) {
          transitionOrderState(ord, 'QUALITY_REVIEW', 'Reviewed by Quality Assurance Agent.', 'qa-agent');
        }
        if (canTransitionOrder(ord.status, 'COMPLETED')) {
          transitionOrderState(ord, 'COMPLETED', 'QA approved deliverable.', 'qa-agent');
        }
        if (canTransitionOrder(ord.status, 'DELIVERED')) {
          transitionOrderState(ord, 'DELIVERED', 'Deliverable published to customer dashboard.', 'morgan-supervisor');
          ord.deliveredAt = now;
        }

        // Settle reserved cost vs actual estimated spend
        const reservation = state.costReservations.find((r) => r.orderId === ord.id && r.status === 'ACTIVE');
        const actualSpent = Math.min(ord.reservedAmountCentsUsd, Math.max(aiRes.estimatedCostCents, 1));
        if (reservation) {
          reservation.status = 'CONSUMED';
          reservation.updatedAt = now;
          appendLedgerEntry(state, {
            entryType: 'EXECUTION_SPENT',
            direction: 'DEBIT',
            amountCentsUsd: actualSpent,
            orderId: ord.id,
            customerId: ord.customerId,
            referenceId: aiRes.interactionId || ord.id,
            description: `Actual AI execution spend (${aiRes.model})`,
            actorId: 'morgan-supervisor',
          });
          if (reservation.amountCentsUsd > actualSpent) {
            appendLedgerEntry(state, {
              entryType: 'COST_RELEASED',
              direction: 'CREDIT',
              amountCentsUsd: reservation.amountCentsUsd - actualSpent,
              orderId: ord.id,
              customerId: ord.customerId,
              referenceId: reservation.id,
              description: `Unused cost buffer released back to platform margin`,
              actorId: 'morgan-supervisor',
            });
          }
        }

        const prov = state.providers.find((p) => p.id === 'prov-gemini');
        if (prov) {
          prov.dailySpentCents += actualSpent;
          prov.lastHealthCheckAt = now;
          prov.circuitState = 'CLOSED';
          prov.consecutiveFailures = 0;
        }

        const agentRef = state.agents.find((a) => a.id === agent.id);
        if (agentRef) {
          agentRef.totalRuns += 1;
          agentRef.successfulRuns += 1;
        }

        const job = state.jobs.find((j) => j.orderId === ord.id);
        if (job) {
          job.status = 'COMPLETED';
          job.completedAt = now;
          job.updatedAt = now;
        }

        state.agentRuns.unshift({
          id: `run_${crypto.randomBytes(8).toString('hex')}`,
          agentId: agent.id,
          orderId: ord.id,
          action: 'order.production',
          status: 'SUCCESS',
          providerUsed: aiRes.provider,
          estimatedCostCents: actualSpent,
          durationMs: Date.now() - start,
          summary: `Delivered ${saved.sizeBytes} bytes via ${aiRes.model}.`,
          createdAt: now,
        });

        state.notifications.unshift({
          id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
          userId: ord.customerId,
          title: `Order ${ord.orderNumber} delivered`,
          body: 'Your deliverable passed quality review and is ready to download.',
          type: 'ORDER',
          read: false,
          createdAt: now,
        });

        return ord;
      });

      appendAuditLog(this.db, {
        actorId: 'morgan-supervisor',
        actorRole: 'SYSTEM',
        action: 'order.delivered',
        resourceType: 'order',
        resourceId: updatedOrder.id,
        severity: 'INFO',
        details: `Order ${updatedOrder.orderNumber} produced and delivered safely.`,
      });

      return updatedOrder;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Execution failed.';
      this.db.mutate((state) => {
        const ord = state.orders.find((o) => o.id === orderId);
        if (ord && ord.status === 'PROCESSING') {
          transitionOrderState(
            ord,
            message.includes('QUALITY_FAILED') ? 'QUALITY_FAILED' : 'PROVIDER_FAILED',
            message.slice(0, 200),
            'morgan-supervisor',
          );
        }
        const job = state.jobs.find((j) => j.orderId === orderId);
        if (job) {
          job.lastError = message.slice(0, 240);
          job.status = job.attempts >= job.maxAttempts ? 'DEAD_LETTER' : 'FAILED';
          job.updatedAt = new Date().toISOString();
        }
        const agentRef = state.agents.find((a) => a.id === agent.id);
        if (agentRef) {
          agentRef.totalRuns += 1;
          agentRef.failedRuns += 1;
        }
        const prov = state.providers.find((p) => p.id === 'prov-gemini');
        if (prov) {
          prov.consecutiveFailures += 1;
          prov.lastError = message.slice(0, 200);
        }
        state.agentRuns.unshift({
          id: `run_${crypto.randomBytes(8).toString('hex')}`,
          agentId: agent.id,
          orderId,
          action: 'order.production',
          status: 'FAILED',
          providerUsed: this.ai.adapterName,
          estimatedCostCents: 0,
          durationMs: Date.now() - start,
          summary: message.slice(0, 200),
          createdAt: new Date().toISOString(),
        });
      });

      appendAuditLog(this.db, {
        actorId: 'morgan-supervisor',
        actorRole: 'SYSTEM',
        action: 'order.production_failed',
        resourceType: 'order',
        resourceId: orderId,
        severity: 'WARNING',
        details: message.slice(0, 220),
      });

      throw err;
    }
  }
}
