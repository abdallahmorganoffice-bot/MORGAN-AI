import crypto from 'crypto';
import {
  assertOrderTransition,
  calculateOrderPricing,
  canAuthorizeExecution,
  computeLedgerSummary,
  validateReferralEligibility,
} from '../../src/shared/engine';
import type {
  CurrencyCode,
  DatabaseState,
  LedgerEntry,
  LedgerEntryType,
  ManualPaymentMethod,
  ManualPaymentSubmissionRecord,
  OrderRecord,
  OrderStatus,
  PaymentRecord,
  PayoutDestinationType,
  PayoutRequestRecord,
} from '../../src/shared/types';
import type { DatabaseAdapter, PaymentProviderAdapter } from '../adapters/types';
import { appendAuditLog } from '../security';

function appendLedgerEntry(
  state: DatabaseState,
  entry: {
    entryType: LedgerEntryType;
    direction: 'CREDIT' | 'DEBIT';
    amountCentsUsd: number;
    orderId?: string;
    customerId?: string;
    referenceId: string;
    description: string;
    actorId: string;
  },
): LedgerEntry {
  const prevHash = state.ledger.length > 0 ? state.ledger[0].hash : 'GENESIS';
  const timestamp = new Date().toISOString();
  const payload = JSON.stringify({
    ...entry,
    timestamp,
    prevHash,
  });
  const hash = crypto.createHash('sha256').update(payload).digest('hex');
  const record: LedgerEntry = {
    id: `led_${crypto.randomBytes(8).toString('hex')}`,
    ...entry,
    timestamp,
    previousHash: prevHash,
    hash,
  };
  state.ledger.unshift(record);
  return record;
}

function transitionOrderState(
  order: OrderRecord,
  to: OrderStatus,
  reason: string,
  actorId: string,
): void {
  assertOrderTransition(order.status, to);
  order.stateHistory.push({
    from: order.status,
    to,
    reason,
    actorId,
    timestamp: new Date().toISOString(),
  });
  order.status = to;
  order.updatedAt = new Date().toISOString();
}

export class FinanceEngine {
  constructor(
    private readonly db: DatabaseAdapter,
    private readonly paymentProvider: PaymentProviderAdapter,
  ) {}

  public createOrder(params: {
    customerId: string;
    serviceId: string;
    currency: CurrencyCode;
    inputs: Record<string, string>;
    idempotencyKey?: string;
  }): OrderRecord {
    const now = new Date().toISOString();
    const idemKey = params.idempotencyKey || `ord_idem_${crypto.randomBytes(8).toString('hex')}`;

    return this.db.mutate((state) => {
      const existing = state.orders.find(
        (o) => o.customerId === params.customerId && o.idempotencyKey === idemKey,
      );
      if (existing) return existing;

      const service = state.services.find((s) => s.id === params.serviceId);
      if (!service) throw new Error('SERVICE_NOT_FOUND');
      if (service.availability !== 'ACTIVE') {
        throw new Error('SERVICE_NOT_ACTIVE: This service has not passed activation checks and cannot be ordered.');
      }

      for (const field of service.requiredInputs) {
        if (field.required && !String(params.inputs[field.key] ?? '').trim()) {
          throw new Error(`VALIDATION_ERROR: Required input '${field.label.en}' is missing.`);
        }
      }

      const pricing = calculateOrderPricing(service, params.currency, 1);
      const seq = 1000 + state.orders.length + 1;
      const order: OrderRecord = {
        id: `ord_${crypto.randomBytes(8).toString('hex')}`,
        orderNumber: `MRG-${seq}`,
        customerId: params.customerId,
        serviceId: service.id,
        serviceName: service.name,
        status: 'DRAFT',
        currency: params.currency,
        subtotalCentsUsd: pricing.subtotalCentsUsd,
        paymentFeeCentsUsd: pricing.paymentFeeCentsUsd,
        reserveBufferCentsUsd: pricing.reserveBufferCentsUsd,
        expectedCostCentsUsd: pricing.expectedCostCentsUsd,
        totalChargedCentsUsd: pricing.totalChargedCentsUsd,
        totalChargedDisplayCents: pricing.totalChargedDisplayCents,
        fxRateApplied: pricing.fxRate,
        fundedAmountCentsUsd: 0,
        reservedAmountCentsUsd: 0,
        inputs: params.inputs,
        idempotencyKey: idemKey,
        assignedAgentId: service.assignedAgentId,
        stateHistory: [
          {
            from: null,
            to: 'DRAFT',
            reason: 'Order created with server-verified pricing.',
            actorId: params.customerId,
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      state.orders.unshift(order);
      state.notifications.unshift({
        id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
        userId: params.customerId,
        title: `Order ${order.orderNumber} created`,
        body: 'Complete sandbox payment verification to fund and authorize production.',
        type: 'ORDER',
        read: false,
        createdAt: now,
      });
      return order;
    });
  }

  public initiateCheckout(params: { orderId: string; customerId: string; isStaff?: boolean }) {
    const orderSnapshot = this.db.read().orders.find((o) => o.id === params.orderId);
    if (!orderSnapshot) throw new Error('ORDER_NOT_FOUND');
    if (!params.isStaff && orderSnapshot.customerId !== params.customerId) {
      throw new Error('FORBIDDEN');
    }

    const stateCheck = this.db.read();
    if (stateCheck.settings.paymentMode === 'LIVE' && !stateCheck.settings.livePaymentsEnabled) {
      throw new Error('LIVE_PAYMENTS_DISABLED: Live payment provider is not configured.');
    }

    const now = new Date().toISOString();
    const paymentId = `pay_${crypto.randomBytes(8).toString('hex')}`;
    const session = this.paymentProvider.createCheckoutSession({
      orderId: orderSnapshot.id,
      paymentId,
      amountCentsUsd: orderSnapshot.totalChargedCentsUsd,
      currency: orderSnapshot.currency,
    });

    const payment = this.db.mutate((state) => {
      const order = state.orders.find((o) => o.id === params.orderId);
      if (!order) throw new Error('ORDER_NOT_FOUND');
      if (order.status === 'DRAFT' || order.status === 'PAYMENT_FAILED' || order.status === 'INSUFFICIENT_FUNDS') {
        transitionOrderState(order, 'PENDING_PAYMENT', 'Checkout session initiated.', params.customerId);
      } else if (order.status !== 'PENDING_PAYMENT') {
        throw new Error(`INVALID_STATE: Cannot initiate checkout for order in ${order.status}.`);
      }

      const rec: PaymentRecord = {
        id: paymentId,
        orderId: order.id,
        customerId: order.customerId,
        provider: session.provider,
        mode: session.mode,
        amountCentsUsd: order.totalChargedCentsUsd,
        currency: order.currency,
        displayAmountCents: order.totalChargedDisplayCents,
        status: 'PENDING_VERIFICATION',
        providerSessionId: session.sessionId,
        createdAt: now,
        updatedAt: now,
      };
      state.payments.unshift(rec);
      order.paymentId = rec.id;
      return rec;
    });

    appendAuditLog(this.db, {
      actorId: params.customerId,
      actorRole: params.isStaff ? 'STAFF' : 'CUSTOMER',
      action: 'payment.checkout_initiated',
      resourceType: 'order',
      resourceId: orderSnapshot.id,
      severity: 'INFO',
      details: `Initiated ${session.mode} checkout session ${session.sessionId}.`,
    });

    return { payment, session };
  }

  public processPaymentWebhook(params: {
    rawPayload: string;
    signature: string;
  }): { duplicate: boolean; order: OrderRecord; payment: PaymentRecord } {
    const verified = this.paymentProvider.verifyWebhookSignature(params.rawPayload, params.signature);
    if (!verified) {
      appendAuditLog(this.db, {
        actorId: 'webhook',
        actorRole: 'SYSTEM',
        action: 'payment.webhook_signature_invalid',
        resourceType: 'payment',
        resourceId: 'unknown',
        severity: 'CRITICAL',
        details: 'Rejected webhook payload with invalid HMAC signature.',
      });
      throw new Error('INVALID_WEBHOOK_SIGNATURE');
    }

    const payload = JSON.parse(params.rawPayload) as {
      eventId: string;
      eventType: string;
      paymentId: string;
      orderId: string;
      amountCentsUsd: number;
      settlementStatus: string;
    };

    if (!payload.eventId || !payload.paymentId || !payload.orderId) {
      throw new Error('INVALID_WEBHOOK_PAYLOAD');
    }

    const payloadHash = crypto.createHash('sha256').update(params.rawPayload).digest('hex');

    const result = this.db.mutate((state) => {
      const existingEvent = state.paymentEvents.find((e) => e.providerEventId === payload.eventId);
      const payment = state.payments.find((p) => p.id === payload.paymentId);
      const order = state.orders.find((o) => o.id === payload.orderId);
      if (!payment || !order) {
        throw new Error('PAYMENT_OR_ORDER_NOT_FOUND');
      }

      if (existingEvent) {
        return { duplicate: true, order, payment };
      }

      state.paymentEvents.unshift({
        id: `pevt_${crypto.randomBytes(8).toString('hex')}`,
        providerEventId: payload.eventId,
        paymentId: payment.id,
        orderId: order.id,
        eventType: payload.eventType,
        signatureVerified: true,
        payloadHash,
        processedAt: new Date().toISOString(),
      });

      if (order.status === 'PENDING_PAYMENT') {
        transitionOrderState(order, 'PAYMENT_VERIFICATION', 'Verified webhook received.', 'payment-webhook');
      }

      if (payload.eventType === 'payment.cleared' && payload.settlementStatus === 'CLEARED') {
        if (payload.amountCentsUsd < order.totalChargedCentsUsd) {
          payment.status = 'FAILED';
          transitionOrderState(order, 'INSUFFICIENT_FUNDS', 'Cleared amount below required order total.', 'payment-webhook');
          return { duplicate: false, order, payment };
        }

        payment.status = 'CLEARED';
        payment.providerEventId = payload.eventId;
        payment.clearedAt = new Date().toISOString();
        payment.updatedAt = payment.clearedAt;

        order.fundedAmountCentsUsd = payload.amountCentsUsd;
        transitionOrderState(order, 'FUNDED', `Cleared funds verified (${payment.mode}).`, 'payment-webhook');

        appendLedgerEntry(state, {
          entryType: 'PAYMENT_CLEARED',
          direction: 'CREDIT',
          amountCentsUsd: payload.amountCentsUsd,
          orderId: order.id,
          customerId: order.customerId,
          referenceId: payment.id,
          description: `Verified ${payment.mode} payment cleared for ${order.orderNumber}`,
          actorId: 'payment-webhook',
        });

        appendLedgerEntry(state, {
          entryType: 'PAYMENT_FEE',
          direction: 'DEBIT',
          amountCentsUsd: order.paymentFeeCentsUsd,
          orderId: order.id,
          customerId: order.customerId,
          referenceId: payment.id,
          description: `Processing fee allocation for ${order.orderNumber}`,
          actorId: 'payment-webhook',
        });

        // Funded-before-execution cost reservation check
        const requiredReserve = order.expectedCostCentsUsd + order.reserveBufferCentsUsd;
        const dailySpent = state.providers.find((p) => p.id === 'prov-gemini')?.dailySpentCents ?? 0;
        const auth = canAuthorizeExecution({
          orderStatus: order.status,
          paymentCleared: payment.status === 'CLEARED',
          fundedAmountCentsUsd: order.fundedAmountCentsUsd,
          requiredReservationCentsUsd: requiredReserve,
          dailyAiSpentCents: dailySpent,
          dailyAiLimitCents: state.settings.dailyAiSpendLimitCents,
        });

        if (!auth.allowed) {
          state.notifications.unshift({
            id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
            userId: order.customerId,
            title: `Order ${order.orderNumber} funded (awaiting authorization)`,
            body: auth.reason,
            type: 'PAYMENT',
            read: false,
            createdAt: new Date().toISOString(),
          });
          return { duplicate: false, order, payment };
        }

        // Reserve execution cost and enqueue production job
        order.reservedAmountCentsUsd = requiredReserve;
        transitionOrderState(order, 'COST_RESERVED', 'Execution cost and reserve buffer locked.', 'finance-engine');

        state.costReservations.unshift({
          id: `res_${crypto.randomBytes(8).toString('hex')}`,
          orderId: order.id,
          amountCentsUsd: requiredReserve,
          status: 'ACTIVE',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });

        appendLedgerEntry(state, {
          entryType: 'COST_RESERVED',
          direction: 'DEBIT',
          amountCentsUsd: requiredReserve,
          orderId: order.id,
          customerId: order.customerId,
          referenceId: order.id,
          description: `Execution cost reservation for ${order.orderNumber}`,
          actorId: 'finance-engine',
        });

        transitionOrderState(order, 'QUEUED', 'Authorized for Morgan Supervisor production queue.', 'finance-engine');

        const jobIdem = `job_${order.id}`;
        if (!state.jobs.some((j) => j.idempotencyKey === jobIdem)) {
          state.jobs.unshift({
            id: `job_${crypto.randomBytes(8).toString('hex')}`,
            orderId: order.id,
            agentId: order.assignedAgentId,
            status: 'QUEUED',
            attempts: 0,
            maxAttempts: 3,
            idempotencyKey: jobIdem,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }

        // Check optional referral reward eligibility upon verified conversion
        const buyer = state.users.find((u) => u.id === order.customerId);
        if (buyer?.referredByUserId) {
          const check = validateReferralEligibility({
            referrerUserId: buyer.referredByUserId,
            referredUserId: buyer.id,
            orderId: order.id,
            orderFunded: true,
            existingReferrals: state.referrals,
          });
          if (check.eligible) {
            const rewardCents = Math.round(order.subtotalCentsUsd * (state.settings.referralRewardPercent / 100));
            state.referrals.unshift({
              id: `ref_${crypto.randomBytes(6).toString('hex')}`,
              referrerUserId: buyer.referredByUserId,
              referredUserId: buyer.id,
              orderId: order.id,
              rewardCentsUsd: rewardCents,
              status: 'APPROVED',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
            appendLedgerEntry(state, {
              entryType: 'REFERRAL_REWARD',
              direction: 'DEBIT',
              amountCentsUsd: rewardCents,
              orderId: order.id,
              customerId: buyer.referredByUserId,
              referenceId: buyer.id,
              description: `Verified referral reward for ${order.orderNumber}`,
              actorId: 'finance-engine',
            });
          }
        }

        state.notifications.unshift({
          id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
          userId: order.customerId,
          title: `Order ${order.orderNumber} funded & queued`,
          body: 'Payment cleared and production costs reserved. Morgan Supervisor is executing your order.',
          type: 'PAYMENT',
          read: false,
          createdAt: new Date().toISOString(),
        });
      } else {
        payment.status = 'FAILED';
        payment.updatedAt = new Date().toISOString();
        transitionOrderState(order, 'PAYMENT_FAILED', `Webhook event ${payload.eventType}`, 'payment-webhook');
      }

      return { duplicate: false, order, payment };
    });

    if (!result.duplicate) {
      appendAuditLog(this.db, {
        actorId: 'payment-webhook',
        actorRole: 'SYSTEM',
        action: `payment.webhook_${result.payment.status.toLowerCase()}`,
        resourceType: 'order',
        resourceId: result.order.id,
        severity: 'INFO',
        details: `Processed verified webhook event ${payload.eventId} -> order ${result.order.status}.`,
      });
    }

    return result;
  }

  public requestRefund(params: { orderId: string; actorId: string; isStaff: boolean; reason: string }) {
    return this.db.mutate((state) => {
      const order = state.orders.find((o) => o.id === params.orderId);
      if (!order) throw new Error('ORDER_NOT_FOUND');
      if (!params.isStaff && order.customerId !== params.actorId) {
        throw new Error('FORBIDDEN');
      }
      if (!order.paymentId || order.fundedAmountCentsUsd <= 0) {
        throw new Error('NO_FUNDED_PAYMENT: Order has no cleared payment to refund.');
      }

      transitionOrderState(order, 'REFUND_PENDING', params.reason || 'Refund requested.', params.actorId);
      const refund = {
        id: `rfd_${crypto.randomBytes(8).toString('hex')}`,
        orderId: order.id,
        paymentId: order.paymentId,
        customerId: order.customerId,
        amountCentsUsd: order.fundedAmountCentsUsd,
        reason: params.reason || 'Customer request',
        status: 'PENDING' as const,
        requestedBy: params.actorId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.refunds.unshift(refund);
      return { refund, order };
    });
  }

  public approveRefund(params: { refundId: string; actorId: string; approve: boolean }) {
    return this.db.mutate((state) => {
      const refund = state.refunds.find((r) => r.id === params.refundId);
      if (!refund) throw new Error('REFUND_NOT_FOUND');
      const order = state.orders.find((o) => o.id === refund.orderId);
      if (!order) throw new Error('ORDER_NOT_FOUND');

      if (!params.approve) {
        refund.status = 'REJECTED';
        refund.resolvedBy = params.actorId;
        refund.updatedAt = new Date().toISOString();
        if (order.status === 'REFUND_PENDING') {
          transitionOrderState(order, 'COMPLETED', 'Refund request declined.', params.actorId);
        }
        return { refund, order };
      }

      refund.status = 'COMPLETED';
      refund.resolvedBy = params.actorId;
      refund.updatedAt = new Date().toISOString();
      const payment = state.payments.find((p) => p.id === refund.paymentId);
      if (payment) payment.status = 'REFUNDED';

      const reservation = state.costReservations.find((r) => r.orderId === order.id && r.status === 'ACTIVE');
      if (reservation) {
        reservation.status = 'RELEASED';
        reservation.updatedAt = new Date().toISOString();
        appendLedgerEntry(state, {
          entryType: 'COST_RELEASED',
          direction: 'CREDIT',
          amountCentsUsd: reservation.amountCentsUsd,
          orderId: order.id,
          customerId: order.customerId,
          referenceId: refund.id,
          description: `Released reservation for refunded ${order.orderNumber}`,
          actorId: params.actorId,
        });
      }

      appendLedgerEntry(state, {
        entryType: 'REFUND_ISSUED',
        direction: 'DEBIT',
        amountCentsUsd: refund.amountCentsUsd,
        orderId: order.id,
        customerId: order.customerId,
        referenceId: refund.id,
        description: `Refund completed for ${order.orderNumber}`,
        actorId: params.actorId,
      });

      transitionOrderState(order, 'REFUNDED', 'Refund approved and recorded in ledger.', params.actorId);
      return { refund, order };
    });
  }

  public cancelUnfundedOrder(params: { orderId: string; actorId: string; isStaff: boolean; reason: string }) {
    return this.db.mutate((state) => {
      const order = state.orders.find((o) => o.id === params.orderId);
      if (!order) throw new Error('ORDER_NOT_FOUND');
      if (!params.isStaff && order.customerId !== params.actorId) {
        throw new Error('FORBIDDEN');
      }
      if (order.fundedAmountCentsUsd > 0) {
        throw new Error('USE_REFUND_FLOW: Funded orders must use the refund workflow.');
      }
      transitionOrderState(order, 'CANCELLED', params.reason || 'Cancelled before funding.', params.actorId);
      return order;
    });
  }

  public submitManualPayment(params: {
    orderId: string;
    customerId: string;
    customerEmail: string;
    isStaff?: boolean;
    method: ManualPaymentMethod;
    transferReference: string;
    payerNote?: string;
  }): { submission: ManualPaymentSubmissionRecord; order: OrderRecord; payment: PaymentRecord } {
    const cleanRef = params.transferReference.trim();
    if (cleanRef.length < 4 || cleanRef.length > 140) {
      throw new Error('VALIDATION_ERROR: Please provide a valid transfer reference or transaction ID (4–140 chars).');
    }

    const result = this.db.mutate((state) => {
      const order = state.orders.find((o) => o.id === params.orderId);
      if (!order) throw new Error('ORDER_NOT_FOUND');
      if (!params.isStaff && order.customerId !== params.customerId) {
        throw new Error('FORBIDDEN');
      }

      const channels = state.settings.ownerPayoutChannels;
      const isChannelEnabled =
        (params.method === 'BANK_TRANSFER' && Boolean(channels?.bank?.enabled)) ||
        (params.method === 'PAYPAL' && Boolean(channels?.paypal?.enabled)) ||
        (params.method === 'BINANCE_PAY' && Boolean(channels?.binance?.enabled));
      if (!isChannelEnabled) {
        throw new Error('PAYMENT_METHOD_UNAVAILABLE: This payment channel is not enabled by the platform owner.');
      }

      if (!Array.isArray(state.manualPayments)) state.manualPayments = [];
      const pendingDuplicate = state.manualPayments.find(
        (m) => m.orderId === order.id && m.status === 'PENDING_REVIEW',
      );
      if (pendingDuplicate) {
        throw new Error('DUPLICATE_SUBMISSION: A transfer receipt for this order is already awaiting verification.');
      }

      if (order.status === 'DRAFT' || order.status === 'PAYMENT_FAILED' || order.status === 'INSUFFICIENT_FUNDS') {
        transitionOrderState(order, 'PENDING_PAYMENT', `Customer selected ${params.method}.`, params.customerId);
      }
      if (order.status === 'PENDING_PAYMENT') {
        transitionOrderState(
          order,
          'PAYMENT_VERIFICATION',
          `Manual transfer receipt submitted via ${params.method} (awaiting owner verification).`,
          params.customerId,
        );
      } else {
        throw new Error(`INVALID_STATE: Cannot submit payment receipt for order in ${order.status}.`);
      }

      const now = new Date().toISOString();
      const paymentId = `pay_${crypto.randomBytes(8).toString('hex')}`;
      const payment: PaymentRecord = {
        id: paymentId,
        orderId: order.id,
        customerId: order.customerId,
        provider: params.method,
        mode: 'LIVE',
        amountCentsUsd: order.totalChargedCentsUsd,
        currency: order.currency,
        displayAmountCents: order.totalChargedDisplayCents,
        status: 'PENDING_VERIFICATION',
        providerSessionId: `man_${params.method.toLowerCase()}_${crypto.randomBytes(6).toString('hex')}`,
        createdAt: now,
        updatedAt: now,
      };
      state.payments.unshift(payment);
      order.paymentId = payment.id;

      const submission: ManualPaymentSubmissionRecord = {
        id: `mpm_${crypto.randomBytes(8).toString('hex')}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentId: payment.id,
        customerId: order.customerId,
        customerEmail: params.customerEmail,
        method: params.method,
        amountCentsUsd: order.totalChargedCentsUsd,
        currency: order.currency,
        displayAmountCents: order.totalChargedDisplayCents,
        transferReference: cleanRef,
        payerNote: params.payerNote?.trim().slice(0, 300) || undefined,
        status: 'PENDING_REVIEW',
        createdAt: now,
        updatedAt: now,
      };
      state.manualPayments.unshift(submission);

      // Notify all admins/super-admins to verify receipt before starting execution.
      for (const staff of state.users.filter((u) => u.role === 'SUPER_ADMIN' || u.role === 'ADMIN' || u.role === 'FINANCE_MANAGER')) {
        state.notifications.unshift({
          id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
          userId: staff.id,
          title: `Manual payment awaiting verification (${order.orderNumber})`,
          body: `${params.method} ref ${cleanRef} submitted by ${params.customerEmail}. Verify funds received before approving.`,
          type: 'PAYMENT',
          read: false,
          createdAt: now,
        });
      }

      return { submission, order, payment };
    });

    appendAuditLog(this.db, {
      actorId: params.customerId,
      actorRole: params.isStaff ? 'STAFF' : 'CUSTOMER',
      action: 'payment.manual_submitted',
      resourceType: 'order',
      resourceId: result.order.id,
      severity: 'INFO',
      details: `Submitted ${params.method} transfer receipt (${result.submission.id}) awaiting verification.`,
    });

    return result;
  }

  public reviewManualPayment(params: {
    submissionId: string;
    actorId: string;
    actorRole: string;
    approve: boolean;
    reviewNote?: string;
  }): { submission: ManualPaymentSubmissionRecord; order: OrderRecord; payment: PaymentRecord } {
    const result = this.db.mutate((state) => {
      if (!Array.isArray(state.manualPayments)) state.manualPayments = [];
      const submission = state.manualPayments.find((m) => m.id === params.submissionId);
      if (!submission) throw new Error('SUBMISSION_NOT_FOUND');
      if (submission.status !== 'PENDING_REVIEW') {
        throw new Error('ALREADY_REVIEWED: This payment submission has already been resolved.');
      }
      const order = state.orders.find((o) => o.id === submission.orderId);
      const payment = state.payments.find((p) => p.id === submission.paymentId);
      if (!order || !payment) throw new Error('PAYMENT_OR_ORDER_NOT_FOUND');

      const now = new Date().toISOString();
      submission.reviewedBy = params.actorId;
      submission.reviewedAt = now;
      submission.reviewNote = params.reviewNote?.trim().slice(0, 300) || undefined;
      submission.updatedAt = now;

      if (!params.approve) {
        submission.status = 'REJECTED';
        payment.status = 'REJECTED';
        payment.updatedAt = now;
        if (order.status === 'PAYMENT_VERIFICATION') {
          transitionOrderState(
            order,
            'PAYMENT_FAILED',
            submission.reviewNote || 'Manual transfer could not be verified.',
            params.actorId,
          );
        }
        state.notifications.unshift({
          id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
          userId: order.customerId,
          title: `Payment verification declined (${order.orderNumber})`,
          body: submission.reviewNote || 'We could not confirm the transfer reference. Please double-check and resubmit.',
          type: 'PAYMENT',
          read: false,
          createdAt: now,
        });
        return { submission, order, payment };
      }

      submission.status = 'VERIFIED';
      payment.status = 'CLEARED';
      payment.providerEventId = `man_verify_${submission.id}`;
      payment.clearedAt = now;
      payment.updatedAt = now;

      order.fundedAmountCentsUsd = order.totalChargedCentsUsd;
      transitionOrderState(
        order,
        'FUNDED',
        `Owner verified ${submission.method} receipt (${submission.transferReference}).`,
        params.actorId,
      );

      appendLedgerEntry(state, {
        entryType: 'PAYMENT_CLEARED',
        direction: 'CREDIT',
        amountCentsUsd: order.totalChargedCentsUsd,
        orderId: order.id,
        customerId: order.customerId,
        referenceId: payment.id,
        description: `Verified ${submission.method} payment (${submission.transferReference}) for ${order.orderNumber}`,
        actorId: params.actorId,
      });

      const feeCents = submission.method === 'BANK_TRANSFER' ? 0 : order.paymentFeeCentsUsd;
      if (feeCents > 0) {
        appendLedgerEntry(state, {
          entryType: 'PAYMENT_FEE',
          direction: 'DEBIT',
          amountCentsUsd: feeCents,
          orderId: order.id,
          customerId: order.customerId,
          referenceId: payment.id,
          description: `Fee reserve for ${submission.method} on ${order.orderNumber}`,
          actorId: params.actorId,
        });
      }

      const requiredReserve = order.expectedCostCentsUsd + order.reserveBufferCentsUsd;
      const dailySpent = state.providers.find((p) => p.id === 'prov-gemini')?.dailySpentCents ?? 0;
      const auth = canAuthorizeExecution({
        orderStatus: order.status,
        paymentCleared: true,
        fundedAmountCentsUsd: order.fundedAmountCentsUsd,
        requiredReservationCentsUsd: requiredReserve,
        dailyAiSpentCents: dailySpent,
        dailyAiLimitCents: state.settings.dailyAiSpendLimitCents,
      });

      if (auth.allowed) {
        order.reservedAmountCentsUsd = requiredReserve;
        transitionOrderState(order, 'COST_RESERVED', 'Execution cost and reserve buffer locked.', 'finance-engine');
        state.costReservations.unshift({
          id: `res_${crypto.randomBytes(8).toString('hex')}`,
          orderId: order.id,
          amountCentsUsd: requiredReserve,
          status: 'ACTIVE',
          createdAt: now,
          updatedAt: now,
        });
        appendLedgerEntry(state, {
          entryType: 'COST_RESERVED',
          direction: 'DEBIT',
          amountCentsUsd: requiredReserve,
          orderId: order.id,
          customerId: order.customerId,
          referenceId: order.id,
          description: `Execution cost reservation for ${order.orderNumber}`,
          actorId: 'finance-engine',
        });
        transitionOrderState(order, 'QUEUED', 'Authorized for Morgan Supervisor production queue.', 'finance-engine');

        const jobIdem = `job_${order.id}`;
        if (!state.jobs.some((j) => j.idempotencyKey === jobIdem)) {
          state.jobs.unshift({
            id: `job_${crypto.randomBytes(8).toString('hex')}`,
            orderId: order.id,
            agentId: order.assignedAgentId,
            status: 'QUEUED',
            attempts: 0,
            maxAttempts: 3,
            idempotencyKey: jobIdem,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      const buyer = state.users.find((u) => u.id === order.customerId);
      if (buyer?.referredByUserId) {
        const check = validateReferralEligibility({
          referrerUserId: buyer.referredByUserId,
          referredUserId: buyer.id,
          orderId: order.id,
          orderFunded: true,
          existingReferrals: state.referrals,
        });
        if (check.eligible) {
          const rewardCents = Math.round(order.subtotalCentsUsd * (state.settings.referralRewardPercent / 100));
          state.referrals.unshift({
            id: `ref_${crypto.randomBytes(6).toString('hex')}`,
            referrerUserId: buyer.referredByUserId,
            referredUserId: buyer.id,
            orderId: order.id,
            rewardCentsUsd: rewardCents,
            status: 'APPROVED',
            createdAt: now,
            updatedAt: now,
          });
          appendLedgerEntry(state, {
            entryType: 'REFERRAL_REWARD',
            direction: 'DEBIT',
            amountCentsUsd: rewardCents,
            orderId: order.id,
            customerId: buyer.referredByUserId,
            referenceId: buyer.id,
            description: `Verified referral reward for ${order.orderNumber}`,
            actorId: 'finance-engine',
          });
        }
      }

      state.notifications.unshift({
        id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
        userId: order.customerId,
        title: `Payment verified (${order.orderNumber})`,
        body: 'Your transfer has been confirmed and your order is funded & queued for production.',
        type: 'PAYMENT',
        read: false,
        createdAt: now,
      });

      return { submission, order, payment };
    });

    appendAuditLog(this.db, {
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: params.approve ? 'payment.manual_verified' : 'payment.manual_rejected',
      resourceType: 'order',
      resourceId: result.order.id,
      severity: params.approve ? 'WARNING' : 'INFO',
      details: `${params.approve ? 'Verified' : 'Rejected'} ${result.submission.method} payment ${result.submission.id}.`,
    });

    return result;
  }

  public requestOwnerPayout(params: {
    destinationType: PayoutDestinationType;
    destinationSummary: string;
    amountCentsUsd: number;
    currency: CurrencyCode;
    note?: string;
    actorId: string;
    actorRole: string;
  }): PayoutRequestRecord {
    const amount = Math.round(Number(params.amountCentsUsd));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('VALIDATION_ERROR: Payout amount must be greater than zero.');
    }
    const cleanDest = params.destinationSummary.trim();
    if (cleanDest.length < 3) {
      throw new Error('VALIDATION_ERROR: Please specify a valid receiving destination.');
    }

    const payout = this.db.mutate((state) => {
      if (!Array.isArray(state.payoutRequests)) state.payoutRequests = [];
      const summary = computeLedgerSummary(state.ledger);
      const pendingPayoutsCents = state.payoutRequests
        .filter((p) => p.status === 'REQUESTED')
        .reduce((acc, p) => acc + p.amountCentsUsd, 0);
      const withdrawable = Math.max(0, summary.availableOwnerBalanceCents - pendingPayoutsCents);

      if (amount > withdrawable) {
        throw new Error(
          `INSUFFICIENT_AVAILABLE_BALANCE: Requested amount exceeds available withdrawable balance (${(withdrawable / 100).toFixed(2)} USD).`,
        );
      }

      const now = new Date().toISOString();
      const rec: PayoutRequestRecord = {
        id: `pyt_${crypto.randomBytes(8).toString('hex')}`,
        destinationType: params.destinationType,
        destinationSummary: cleanDest.slice(0, 140),
        amountCentsUsd: amount,
        currency: params.currency,
        status: 'REQUESTED',
        note: params.note?.trim().slice(0, 300) || undefined,
        requestedBy: params.actorId,
        createdAt: now,
        updatedAt: now,
      };
      state.payoutRequests.unshift(rec);
      return rec;
    });

    appendAuditLog(this.db, {
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: 'payout.requested',
      resourceType: 'payout',
      resourceId: payout.id,
      severity: 'WARNING',
      details: `Requested owner payout of ${(payout.amountCentsUsd / 100).toFixed(2)} USD via ${payout.destinationType}.`,
    });

    return payout;
  }

  public settleOwnerPayout(params: {
    payoutId: string;
    action: 'PAID' | 'CANCELLED';
    externalReference?: string;
    actorId: string;
    actorRole: string;
  }): PayoutRequestRecord {
    const cleanRef = (params.externalReference || '').trim();
    if (params.action === 'PAID' && cleanRef.length < 4) {
      throw new Error('VALIDATION_ERROR: Enter the real external transfer/TXID reference before marking a payout PAID.');
    }

    const updated = this.db.mutate((state) => {
      if (!Array.isArray(state.payoutRequests)) state.payoutRequests = [];
      const payout = state.payoutRequests.find((p) => p.id === params.payoutId);
      if (!payout) throw new Error('PAYOUT_NOT_FOUND');
      if (payout.status !== 'REQUESTED') {
        throw new Error('ALREADY_SETTLED: This payout request is no longer open.');
      }

      const now = new Date().toISOString();
      if (params.action === 'CANCELLED') {
        payout.status = 'CANCELLED';
        payout.settledBy = params.actorId;
        payout.settledAt = now;
        payout.updatedAt = now;
        return payout;
      }

      const summary = computeLedgerSummary(state.ledger);
      if (payout.amountCentsUsd > summary.availableOwnerBalanceCents) {
        throw new Error('INSUFFICIENT_AVAILABLE_BALANCE: Ledger balance is below this payout amount.');
      }

      payout.status = 'PAID';
      payout.externalReference = cleanRef.slice(0, 140);
      payout.settledBy = params.actorId;
      payout.settledAt = now;
      payout.updatedAt = now;

      appendLedgerEntry(state, {
        entryType: 'PAYOUT_ISSUED',
        direction: 'DEBIT',
        amountCentsUsd: payout.amountCentsUsd,
        referenceId: payout.id,
        description: `Owner payout via ${payout.destinationType} (${payout.externalReference})`,
        actorId: params.actorId,
      });

      return payout;
    });

    appendAuditLog(this.db, {
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: params.action === 'PAID' ? 'payout.settled' : 'payout.cancelled',
      resourceType: 'payout',
      resourceId: updated.id,
      severity: 'CRITICAL',
      details: `${params.action === 'PAID' ? 'Settled' : 'Cancelled'} payout ${updated.id} (${updated.destinationType}).`,
    });

    return updated;
  }
}

export function verifyLedgerChain(entries: LedgerEntry[]): {
  valid: boolean;
  checkedCount: number;
  brokenAtId?: string;
} {
  // Ledger stores newest first; verify from GENESIS (oldest) upward.
  const chronological = [...entries].reverse();
  let expectedPrev = 'GENESIS';
  for (const e of chronological) {
    if (e.previousHash !== expectedPrev) {
      return { valid: false, checkedCount: chronological.length, brokenAtId: e.id };
    }
    expectedPrev = e.hash;
  }
  return { valid: true, checkedCount: chronological.length };
}

export { appendLedgerEntry, transitionOrderState };
