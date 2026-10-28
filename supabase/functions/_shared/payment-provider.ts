export type MenuProduct = "one_time_menu" | "subscription";

export interface CheckoutRequest {
  userId: string;
  product: MenuProduct;
  amountUsd: number;
  currency: "USD";
  idempotencyKey: string;
}

export interface CheckoutSession {
  providerReference: string;
  checkoutUrl: string;
}

export interface VerifiedBillingEvent {
  eventReference: string;
  eventType: string;
  providerReference: string;
  captureReference?: string;
  status: string;
  amountUsd?: number;
  currency: string;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
}

export interface PaymentProvider {
  readonly id: string;
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;
  verifyNotification(request: Request): Promise<VerifiedBillingEvent>;
  retrieveVerifiedPayment(providerReference: string): Promise<VerifiedBillingEvent>;
  cancelSubscription(providerReference: string): Promise<void>;
}

export class PaymentUnavailableError extends Error {
  constructor() {
    super("Payments are disabled. No eligible provider is configured.");
    this.name = "PaymentUnavailableError";
  }
}

class DisabledPaymentProvider implements PaymentProvider {
  readonly id = "disabled";

  async createCheckout(_request: CheckoutRequest): Promise<CheckoutSession> {
    throw new PaymentUnavailableError();
  }

  async verifyNotification(_request: Request): Promise<VerifiedBillingEvent> {
    throw new PaymentUnavailableError();
  }

  async retrieveVerifiedPayment(_providerReference: string): Promise<VerifiedBillingEvent> {
    throw new PaymentUnavailableError();
  }

  async cancelSubscription(_providerReference: string): Promise<void> {
    throw new PaymentUnavailableError();
  }
}

export function getPaymentProvider(): PaymentProvider {
  const provider = Deno.env.get("PAYMENT_PROVIDER") || "disabled";
  if (provider !== "disabled") {
    throw new Error(`Payment provider "${provider}" is not implemented or approved.`);
  }
  return new DisabledPaymentProvider();
}
