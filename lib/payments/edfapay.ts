import "server-only";
import type {
  CreateIntentInput,
  CreateIntentResult,
  IntentStatus,
  ParsedWebhookEvent,
  PaymentGateway,
  RefundResult,
} from "./adapter";

/**
 * edfaPay adapter — STUBBED.
 *
 * Phase 1 task before real bookings: read edfaPay docs and replace each method
 * body with the real REST call + webhook verification. The interface contract
 * is fixed; gateway-specific oddities live entirely inside this file.
 *
 * Open questions to resolve from edfaPay docs (see plan §6 / open items):
 *   - Marketplace splits: do we split at intent creation, or settle via payouts API?
 *   - Recurring billing: does edfaPay expose mandates, or do we charge cards on file?
 *   - Webhook signing: HMAC header? what timestamp tolerance?
 */
export class EdfaPayGateway implements PaymentGateway {
  readonly key = "edfapay";

  constructor(
    private readonly cfg: {
      merchantId: string;
      apiKey: string;
      webhookSecret: string;
      baseUrl: string;
    },
  ) {}

  async createIntent(_input: CreateIntentInput): Promise<CreateIntentResult> {
    throw new Error("edfaPay.createIntent: not yet implemented");
  }

  async capture(_intentId: string, _amountMinor?: number): Promise<IntentStatus> {
    throw new Error("edfaPay.capture: not yet implemented");
  }

  async void(_intentId: string): Promise<IntentStatus> {
    throw new Error("edfaPay.void: not yet implemented");
  }

  async refund(_intentId: string, _amountMinor?: number, _reason?: string): Promise<RefundResult> {
    throw new Error("edfaPay.refund: not yet implemented");
  }

  async verifyWebhook(_headers: Headers, _rawBody: string): Promise<ParsedWebhookEvent> {
    throw new Error("edfaPay.verifyWebhook: not yet implemented");
  }

  async createCustomer(_input: { userId: string; email?: string; phone?: string }): Promise<string> {
    throw new Error("edfaPay.createCustomer: not yet implemented");
  }

  async createMandate(_customerId: string, _planRef: string): Promise<string> {
    throw new Error("edfaPay.createMandate: not yet implemented");
  }

  async chargeMandate(_mandateId: string, _amountMinor: number, _reference: string): Promise<IntentStatus> {
    throw new Error("edfaPay.chargeMandate: not yet implemented");
  }
}
