import "server-only";
import { randomUUID } from "node:crypto";
import type {
  CreateIntentInput,
  CreateIntentResult,
  IntentStatus,
  ParsedWebhookEvent,
  PaymentGateway,
  RefundResult,
} from "./adapter";

/**
 * MockGateway — exercises the booking + ledger pipeline end-to-end without a
 * real PSP. Used in development and CI until edfaPay credentials arrive.
 *
 * Behavior:
 *   - createIntent → returns a captured intent immediately (no redirect)
 *   - capture/void/refund → return synthetic success states
 *   - verifyWebhook → no-op (we never receive real webhooks here; the booking
 *     server action calls capture() directly during checkout)
 *   - mandates → return synthetic IDs so subscription rebill flows compile
 */
export class MockGateway implements PaymentGateway {
  readonly key = "mock";

  async createIntent(input: CreateIntentInput): Promise<CreateIntentResult> {
    return { intentId: `mock_int_${randomUUID()}`, redirectUrl: undefined };
  }

  async capture(intentId: string, amountMinor?: number): Promise<IntentStatus> {
    return { intentId, state: "captured", amountCapturedMinor: amountMinor };
  }

  async void(intentId: string): Promise<IntentStatus> {
    return { intentId, state: "voided" };
  }

  async refund(intentId: string, amountMinor?: number): Promise<RefundResult> {
    return {
      refundId: `mock_ref_${randomUUID()}`,
      state: "succeeded",
      amountMinor: amountMinor ?? 0,
    };
  }

  async verifyWebhook(_headers: Headers, rawBody: string): Promise<ParsedWebhookEvent> {
    return { type: "noop", payload: {}, raw: rawBody };
  }

  async createCustomer(input: { userId: string }): Promise<string> {
    return `mock_cus_${input.userId}`;
  }

  async createMandate(customerId: string, planRef: string): Promise<string> {
    return `mock_mdt_${customerId}_${planRef}`;
  }

  async chargeMandate(mandateId: string, amountMinor: number): Promise<IntentStatus> {
    return {
      intentId: `mock_int_${randomUUID()}`,
      state: "captured",
      amountCapturedMinor: amountMinor,
    };
  }
}
