import type { CommerceSnapshot } from "./entitlement.ts";

export type OutputPurpose = "SAMPLE" | "CALIBRATION" | "LIVE";

export interface LivePrintUsage {
  freeUsageCount: number;
  queuedChargeableCount: number;
  isReplacement: boolean;
  hasPurchasedOutput?: boolean;
}

export type PrintAccessDecision =
  | {
      allowed: true;
      basis: "UNLIMITED_NON_NEGOTIABLE" | "LIFETIME" | "CHEQUE_PURCHASE";
    }
  | {
      allowed: false;
      reason:
        | "PRICE_DISCLOSURE_REQUIRED"
        | "LICENSE_VERIFICATION_REQUIRED"
        | "LIFETIME_REQUIRED"
        | "PURCHASE_CANCELLED"
        | "STORE_UNAVAILABLE";
      messageKey:
        | "purchase.priceRequired"
        | "purchase.verificationRequired"
        | "purchase.freeLimitReached"
        | "purchase.cancelled"
        | "purchase.failed";
    };

/**
 * Drafting, preview, sample and calibration remain available before purchase.
 * A usable live cheque is a paid output and always requires a verified lifetime
 * entitlement. Existing queued documents remain resolvable separately.
 */
export function decidePrintAccess(
  purpose: OutputPurpose,
  usage: LivePrintUsage,
  commerce: CommerceSnapshot,
): PrintAccessDecision {
  if (purpose !== "LIVE") {
    return { allowed: true, basis: "UNLIMITED_NON_NEGOTIABLE" };
  }
  if (
    !Number.isInteger(usage.freeUsageCount) ||
    usage.freeUsageCount < 0 ||
    !Number.isInteger(usage.queuedChargeableCount) ||
    usage.queuedChargeableCount < 0
  ) {
    throw new Error("Invalid output-use counters");
  }
  if (commerce.entitlement === "LIFETIME") {
    if (!commerce.canStartNewLivePrint) {
      return {
        allowed: false,
        reason: "LICENSE_VERIFICATION_REQUIRED",
        messageKey: "purchase.verificationRequired",
      };
    }
    return { allowed: true, basis: "LIFETIME" };
  }
  if (usage.hasPurchasedOutput) {
    return { allowed: true, basis: "CHEQUE_PURCHASE" };
  }
  if (commerce.verification === "VERIFICATION_REQUIRED") {
    return {
      allowed: false,
      reason: "LICENSE_VERIFICATION_REQUIRED",
      messageKey: "purchase.verificationRequired",
    };
  }
  if (!commerce.price?.formattedPrice) {
    return {
      allowed: false,
      reason: "PRICE_DISCLOSURE_REQUIRED",
      messageKey: "purchase.priceRequired",
    };
  }
  return {
    allowed: false,
    reason: "LIFETIME_REQUIRED",
    messageKey: "purchase.freeLimitReached",
  };
}

/** Resolving a durably queued document must never depend on current entitlement. */
export function canResolveQueuedDocument(): true {
  return true;
}
