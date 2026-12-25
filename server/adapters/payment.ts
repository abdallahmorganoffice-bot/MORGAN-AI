import crypto from 'crypto';
import type { CheckoutSessionResult, PaymentProviderAdapter } from './types';

export class SandboxHmacPaymentAdapter implements PaymentProviderAdapter {
  public readonly adapterName = 'SandboxHmacPaymentAdapter';
  public readonly mode = 'SANDBOX' as const;
  private readonly webhookSecret: string;

  constructor(secret?: string) {
    // Ephemeral process secret if env var is unset (never hardcoded literal secret).
    this.webhookSecret = secret || process.env.PAYMENT_WEBHOOK_SECRET || crypto.randomBytes(32).toString('hex');
  }

  public isConfigured(): boolean {
    return true;
  }

  public signPayload(rawPayload: string): string {
    return crypto.createHmac('sha256', this.webhookSecret).update(rawPayload).digest('hex');
  }

  public verifyWebhookSignature(rawPayload: string, signature: string): boolean {
    if (!rawPayload || !signature || typeof signature !== 'string') return false;
    const expected = this.signPayload(rawPayload);
    const sigBuf = Buffer.from(signature, 'utf-8');
    const expBuf = Buffer.from(expected, 'utf-8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  public createCheckoutSession(params: {
    orderId: string;
    paymentId: string;
    amountCentsUsd: number;
    currency: string;
  }): CheckoutSessionResult {
    const sessionId = `sbx_sess_${crypto.randomBytes(10).toString('hex')}`;
    const eventId = `evt_sbx_${crypto.randomBytes(10).toString('hex')}`;
    const webhookPayload = {
      eventId,
      eventType: 'payment.cleared',
      paymentId: params.paymentId,
      orderId: params.orderId,
      amountCentsUsd: params.amountCentsUsd,
      currency: params.currency,
      settlementStatus: 'CLEARED',
      mode: 'SANDBOX',
      timestamp: new Date().toISOString(),
    };
    const raw = JSON.stringify(webhookPayload);
    const signature = this.signPayload(raw);

    return {
      sessionId,
      provider: this.adapterName,
      mode: 'SANDBOX',
      amountCentsUsd: params.amountCentsUsd,
      status: 'INITIATED',
      webhookPayloadPreview: webhookPayload,
      webhookSignaturePreview: signature,
      message: 'Sandbox checkout session created. Live charges are disabled.',
    };
  }
}

export function isRealConfiguredSecret(raw?: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (trimmed.length < 16) return false;
  if (/^\d+$/.test(trimmed)) return false;
  if (/^MY_[A-Z0-9_]+$/i.test(trimmed)) return false;
  if (/^(placeholder|changeme|change_me|your_|demo|test|none|null|undefined|example)/i.test(trimmed)) {
    return false;
  }
  return true;
}

export function getConfiguredGatewayIds(): string[] {
  const configured: string[] = [];
  if (isRealConfiguredSecret(process.env.STRIPE_SECRET_KEY) && isRealConfiguredSecret(process.env.PAYMENT_WEBHOOK_SECRET)) {
    configured.push('stripe');
  }
  if (isRealConfiguredSecret(process.env.PAYPAL_CLIENT_ID) && isRealConfiguredSecret(process.env.PAYPAL_CLIENT_SECRET)) {
    configured.push('paypal');
  }
  if (isRealConfiguredSecret(process.env.BINANCE_PAY_API_KEY) && isRealConfiguredSecret(process.env.BINANCE_PAY_SECRET_KEY)) {
    configured.push('binance_pay');
  }
  if (isRealConfiguredSecret(process.env.LEMON_SQUEEZY_API_KEY)) configured.push('lemon_squeezy');
  if (isRealConfiguredSecret(process.env.PAYMOB_API_KEY)) configured.push('paymob');
  if (isRealConfiguredSecret(process.env.MOYASAR_SECRET_KEY)) configured.push('moyasar');
  if (isRealConfiguredSecret(process.env.WISE_API_TOKEN)) configured.push('wise');
  if (isRealConfiguredSecret(process.env.PAYONEER_API_TOKEN)) configured.push('payoneer');
  if (isRealConfiguredSecret(process.env.HYPERPAY_ACCESS_TOKEN)) configured.push('hyperpay');
  return configured;
}

export function isLivePaymentConfigured(): boolean {
  const configured = getConfiguredGatewayIds();
  return Boolean(process.env.PAYMENT_MODE === 'live' && configured.length > 0);
}

export function isValidPayPalMeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'paypal.me' || host === 'www.paypal.me' || host === 'paypal.com' || host === 'www.paypal.com';
  } catch {
    return false;
  }
}

export function isSafeCryptoWallet(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^[A-Za-z0-9]{16,120}$/.test(trimmed);
}

export function isSafeBinancePayId(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return /^[A-Za-z0-9._-]{4,40}$/.test(trimmed);
}
