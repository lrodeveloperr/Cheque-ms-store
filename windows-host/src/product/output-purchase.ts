import { randomUUID } from "node:crypto";
import { STORE_PRODUCT } from "./product-identity.ts";
import {
  type NativeStoreContextBridge,
  type StoreFailureCode,
  type StorePriceSnapshot,
  validateBridgeReadiness,
  validateChequeOutputProduct,
  validateConsumableBalance,
  validateConsumableFulfillment,
} from "./store-bridge.ts";

export interface ChequeOutputAuthorization {
  chargeKey: string;
  storeId: string;
  inAppOfferToken: typeof STORE_PRODUCT.chequeOutput.inAppOfferToken;
  trackingId: string;
  purchasedAt: string;
}

export interface ChequeOutputAuthorizationLedger {
  schemaVersion: 1;
  authorizations: ChequeOutputAuthorization[];
}

export interface ChequeOutputAuthorizationStore {
  load(): Promise<ChequeOutputAuthorizationLedger | undefined>;
  save(value: ChequeOutputAuthorizationLedger): Promise<void>;
  clear(): Promise<void>;
}

export interface ChequeOutputCommerceSnapshot {
  available: boolean;
  price?: StorePriceSnapshot;
  storeId?: string;
  failureCode?: StoreFailureCode;
}

export type ChequeOutputAuthorizationResult =
  | { status: "AUTHORIZED" | "LIFETIME"; chargeKeys: readonly string[] }
  | { status: "CANCELLED"; chargeKeys: readonly string[] }
  | {
      status: "FAILED";
      errorCode: StoreFailureCode;
      retryable: boolean;
      chargeKeys: readonly string[];
    };

export type ChequeOutputFulfillmentResult =
  | { status: "FULFILLED" | "LIFETIME" | "NOTHING_PENDING"; chargeKeys: readonly string[] }
  | {
      status: "FAILED";
      errorCode: StoreFailureCode;
      retryable: boolean;
      chargeKeys: readonly string[];
    };

export interface ChequeOutputPurchaseCoordinatorOptions {
  now?: () => Date;
  newTrackingId?: () => string;
}

function validInstant(value: string): boolean {
  return Number.isFinite(Date.parse(value));
}

function validGuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
}

export function validAuthorizationLedger(
  value: ChequeOutputAuthorizationLedger | undefined,
): value is ChequeOutputAuthorizationLedger {
  if (!value || value.schemaVersion !== 1 || !Array.isArray(value.authorizations)) return false;
  if (value.authorizations.length > 64) return false;
  const keys = new Set<string>();
  const tracking = new Set<string>();
  for (const authorization of value.authorizations) {
    if (
      !authorization ||
      typeof authorization.chargeKey !== "string" ||
      authorization.chargeKey.length < 1 ||
      authorization.chargeKey.length > 200 ||
      !/^[A-Z0-9]{12}$/iu.test(authorization.storeId) ||
      authorization.inAppOfferToken !== STORE_PRODUCT.chequeOutput.inAppOfferToken ||
      !validGuid(authorization.trackingId) ||
      !validInstant(authorization.purchasedAt) ||
      keys.has(authorization.chargeKey) ||
      tracking.has(authorization.trackingId)
    ) return false;
    keys.add(authorization.chargeKey);
    tracking.add(authorization.trackingId);
  }
  return true;
}

function normalizeChargeKeys(chargeKeys: readonly string[]): string[] {
  const normalized = [...new Set(chargeKeys.map((value) => value.trim()))];
  if (
    normalized.length === 0 ||
    normalized.length > 32 ||
    normalized.some((value) => value.length < 1 || value.length > 200)
  ) throw new Error("A cheque output purchase requires valid charge keys.");
  return normalized;
}

/**
 * The Store balance is an implementation detail, never a user-facing wallet.
 * Each authorization is bound to exactly one cheque lineage and is fulfilled
 * only after a usable PDF or a physically confirmed print exists.
 */
export class ChequeOutputPurchaseCoordinator {
  readonly #bridge: NativeStoreContextBridge;
  readonly #store: ChequeOutputAuthorizationStore;
  readonly #now: () => Date;
  readonly #newTrackingId: () => string;
  #snapshot: ChequeOutputCommerceSnapshot = { available: false };
  #operationTail: Promise<void> = Promise.resolve();

  constructor(
    bridge: NativeStoreContextBridge,
    store: ChequeOutputAuthorizationStore,
    options: ChequeOutputPurchaseCoordinatorOptions = {},
  ) {
    this.#bridge = bridge;
    this.#store = store;
    this.#now = options.now ?? (() => new Date());
    this.#newTrackingId = options.newTrackingId ?? randomUUID;
  }

  snapshot(): ChequeOutputCommerceSnapshot {
    return structuredClone(this.#snapshot);
  }

  async initialize(): Promise<ChequeOutputCommerceSnapshot> {
    return this.refresh();
  }

  async refresh(): Promise<ChequeOutputCommerceSnapshot> {
    return this.#runExclusive(async () => {
      const readiness = validateBridgeReadiness(this.#bridge.readiness(), "READ");
      if (!readiness.ok) {
        this.#snapshot = { available: false, failureCode: readiness.code };
        return this.snapshot();
      }
      const result = await this.#bridge.getChequeOutputProduct();
      if (!result.ok) {
        this.#snapshot = { available: false, failureCode: result.code };
        return this.snapshot();
      }
      const product = validateChequeOutputProduct(result.value);
      if (!product.ok) {
        this.#snapshot = { available: false, failureCode: product.code };
        return this.snapshot();
      }
      this.#snapshot = {
        available: true,
        price: structuredClone(product.value.price),
        storeId: product.value.storeId,
      };
      return this.snapshot();
    });
  }

  async authorize(
    chargeKeys: readonly string[],
    lifetime: boolean,
  ): Promise<ChequeOutputAuthorizationResult> {
    return this.#runExclusive(async () => {
      const keys = normalizeChargeKeys(chargeKeys);
      if (lifetime) return { status: "LIFETIME", chargeKeys: keys };

      if (!this.#snapshot.available || !this.#snapshot.storeId || !this.#snapshot.price) {
        const refreshed = await this.#refreshWithoutLock();
        if (!refreshed.available || !refreshed.storeId || !refreshed.price) {
          return {
            status: "FAILED",
            errorCode: refreshed.failureCode ?? "PRODUCT_NOT_FOUND",
            retryable: refreshed.failureCode === "OFFLINE" || refreshed.failureCode === "STORE_UNAVAILABLE",
            chargeKeys: keys,
          };
        }
      }
      const readiness = validateBridgeReadiness(this.#bridge.readiness(), "PURCHASE");
      if (!readiness.ok) {
        return { status: "FAILED", errorCode: readiness.code, retryable: readiness.retryable, chargeKeys: keys };
      }

      const storeId = this.#snapshot.storeId!;
      let ledger = await this.#loadLedger();
      for (const chargeKey of keys) {
        if (ledger.authorizations.some((value) => value.chargeKey === chargeKey)) continue;

        const balanceResult = await this.#bridge.getChequeOutputBalance(storeId);
        if (!balanceResult.ok) {
          return { status: "FAILED", errorCode: balanceResult.code, retryable: balanceResult.retryable, chargeKeys: keys };
        }
        const balance = validateConsumableBalance(balanceResult.value, storeId);
        if (!balance.ok) {
          return { status: "FAILED", errorCode: balance.code, retryable: balance.retryable, chargeKeys: keys };
        }
        const alreadyBound = ledger.authorizations.filter((value) => value.storeId === storeId).length;
        if (balance.value.balanceRemaining <= alreadyBound) {
          const purchase = await this.#bridge.requestChequeOutputPurchase(storeId);
          if (!purchase.ok) {
            if (purchase.code === "USER_CANCELLED" || purchase.code === "NOT_PURCHASED") {
              return { status: "CANCELLED", chargeKeys: keys };
            }
            return { status: "FAILED", errorCode: purchase.code, retryable: purchase.retryable, chargeKeys: keys };
          }
          if (purchase.value.status === "USER_CANCELLED" || purchase.value.status === "NOT_PURCHASED") {
            return { status: "CANCELLED", chargeKeys: keys };
          }
          const afterResult = await this.#bridge.getChequeOutputBalance(storeId);
          if (!afterResult.ok) {
            return { status: "FAILED", errorCode: afterResult.code, retryable: afterResult.retryable, chargeKeys: keys };
          }
          const after = validateConsumableBalance(afterResult.value, storeId);
          if (!after.ok || after.value.balanceRemaining <= alreadyBound) {
            return { status: "FAILED", errorCode: "INVALID_STORE_RESPONSE", retryable: true, chargeKeys: keys };
          }
        }

        ledger = {
          schemaVersion: 1,
          authorizations: [...ledger.authorizations, {
            chargeKey,
            storeId,
            inAppOfferToken: STORE_PRODUCT.chequeOutput.inAppOfferToken,
            trackingId: this.#newTrackingId(),
            purchasedAt: this.#now().toISOString(),
          }],
        };
        await this.#store.save(ledger);
      }
      return { status: "AUTHORIZED", chargeKeys: keys };
    });
  }

  async fulfill(
    chargeKeys: readonly string[],
    lifetime: boolean,
  ): Promise<ChequeOutputFulfillmentResult> {
    return this.#runExclusive(async () => {
      const keys = normalizeChargeKeys(chargeKeys);
      if (lifetime) return { status: "LIFETIME", chargeKeys: keys };
      let ledger = await this.#loadLedger();
      const pending = keys
        .map((chargeKey) => ledger.authorizations.find((value) => value.chargeKey === chargeKey))
        .filter((value): value is ChequeOutputAuthorization => Boolean(value));
      if (pending.length === 0) return { status: "NOTHING_PENDING", chargeKeys: keys };

      for (const authorization of pending) {
        const reported = await this.#bridge.reportChequeOutputFulfillment(
          authorization.storeId,
          authorization.trackingId,
        );
        if (!reported.ok) {
          return { status: "FAILED", errorCode: reported.code, retryable: reported.retryable, chargeKeys: keys };
        }
        const validated = validateConsumableFulfillment(
          reported.value,
          authorization.storeId,
          authorization.trackingId,
        );
        if (!validated.ok) {
          return { status: "FAILED", errorCode: validated.code, retryable: validated.retryable, chargeKeys: keys };
        }
        ledger = {
          schemaVersion: 1,
          authorizations: ledger.authorizations.filter(
            (value) => value.trackingId !== authorization.trackingId,
          ),
        };
        if (ledger.authorizations.length === 0) await this.#store.clear();
        else await this.#store.save(ledger);
      }
      return { status: "FULFILLED", chargeKeys: keys };
    });
  }

  async #refreshWithoutLock(): Promise<ChequeOutputCommerceSnapshot> {
    const readiness = validateBridgeReadiness(this.#bridge.readiness(), "READ");
    if (!readiness.ok) {
      this.#snapshot = { available: false, failureCode: readiness.code };
      return this.snapshot();
    }
    const result = await this.#bridge.getChequeOutputProduct();
    if (!result.ok) {
      this.#snapshot = { available: false, failureCode: result.code };
      return this.snapshot();
    }
    const product = validateChequeOutputProduct(result.value);
    if (!product.ok) {
      this.#snapshot = { available: false, failureCode: product.code };
      return this.snapshot();
    }
    this.#snapshot = {
      available: true,
      price: structuredClone(product.value.price),
      storeId: product.value.storeId,
    };
    return this.snapshot();
  }

  async #loadLedger(): Promise<ChequeOutputAuthorizationLedger> {
    const value = await this.#store.load();
    if (!validAuthorizationLedger(value)) return { schemaVersion: 1, authorizations: [] };
    return structuredClone(value);
  }

  async #runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.#operationTail;
    let release!: () => void;
    this.#operationTail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try { return await operation(); } finally { release(); }
  }
}
