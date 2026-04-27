/**
 * Provider-agnostic payment gateway interface for masahah.
 *
 * Every concrete gateway (edfaPay, Tap, HyperPay) ships its own implementation
 * of this interface in a sibling file. The booking flow and subscription billing
 * pipeline import gateways through `registry.ts`, never by name.
 *
 * Money is always stored and passed in **minor units** (halalas, fils) — no
 * decimals anywhere on the wire.
 */

export type IntentState =
  | "requires_action" // user must complete 3DS / OTP
  | "processing"
  | "captured"
  | "voided"
  | "failed";

export type IntentStatus = {
  intentId: string;
  state: IntentState;
  amountCapturedMinor?: number;
  errorCode?: string;
  errorMessage?: string;
};

export type CreateIntentInput = {
  amountMinor: number;
  currency: string;
  reference: string; // booking_id or subscription_id
  customer?: { id?: string; email?: string; phone?: string };
  metadata?: Record<string, string>;
  returnUrl: string;
  webhookUrl: string;
};

export type CreateIntentResult = {
  intentId: string;
  clientSecret?: string; // for in-page SDK flows
  redirectUrl?: string; // for redirect-based gateways (most KSA gateways)
};

export type RefundResult = {
  refundId: string;
  state: "succeeded" | "pending" | "failed";
  amountMinor: number;
};

export type ParsedWebhookEvent = {
  type: string;
  intentId?: string;
  payload: unknown;
  raw: string;
};

export interface PaymentGateway {
  readonly key: string; // 'edfapay' | 'tap' | 'hyperpay' …

  createIntent(input: CreateIntentInput): Promise<CreateIntentResult>;
  capture(intentId: string, amountMinor?: number): Promise<IntentStatus>;
  void(intentId: string): Promise<IntentStatus>;
  refund(intentId: string, amountMinor?: number, reason?: string): Promise<RefundResult>;

  /** Verifies signature + parses payload. Throws on invalid signature. */
  verifyWebhook(headers: Headers, rawBody: string): Promise<ParsedWebhookEvent>;

  /** For recurring subscriptions (provider SaaS billing). */
  createCustomer(input: { userId: string; email?: string; phone?: string }): Promise<string>;
  createMandate(customerId: string, planRef: string): Promise<string>;
  chargeMandate(mandateId: string, amountMinor: number, reference: string): Promise<IntentStatus>;
}
