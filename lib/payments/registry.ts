import "server-only";
import type { PaymentGateway } from "./adapter";
import { MockGateway } from "./mock";
import { EdfaPayGateway } from "./edfapay";

/**
 * Single source of truth for which payment gateway is active. Booking server
 * actions and webhook handlers MUST resolve gateways through here, never
 * import a concrete gateway by name.
 *
 * Phase 1 default: 'mock' (see memory: masahah-phase1-deferrals.md).
 * Switch to 'edfapay' once credentials are in .env.local.
 */
const ACTIVE_GATEWAY_KEY = (process.env.PAYMENT_GATEWAY ?? "mock") as "mock" | "edfapay";

let cached: PaymentGateway | null = null;

export function getActiveGateway(): PaymentGateway {
  if (cached) return cached;
  switch (ACTIVE_GATEWAY_KEY) {
    case "edfapay":
      cached = new EdfaPayGateway({
        merchantId: process.env.EDFAPAY_MERCHANT_ID!,
        apiKey: process.env.EDFAPAY_API_KEY!,
        webhookSecret: process.env.EDFAPAY_WEBHOOK_SECRET!,
        baseUrl: process.env.EDFAPAY_BASE_URL ?? "https://api.edfapay.com",
      });
      break;
    case "mock":
    default:
      cached = new MockGateway();
  }
  return cached;
}

export function getGatewayByKey(key: string): PaymentGateway | null {
  if (key === "mock") return new MockGateway();
  if (key === "edfapay") {
    return new EdfaPayGateway({
      merchantId: process.env.EDFAPAY_MERCHANT_ID!,
      apiKey: process.env.EDFAPAY_API_KEY!,
      webhookSecret: process.env.EDFAPAY_WEBHOOK_SECRET!,
      baseUrl: process.env.EDFAPAY_BASE_URL ?? "https://api.edfapay.com",
    });
  }
  return null;
}
