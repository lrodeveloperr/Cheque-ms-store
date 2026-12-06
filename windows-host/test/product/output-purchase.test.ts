import assert from "node:assert/strict";
import test from "node:test";
import {
  ChequeOutputPurchaseCoordinator,
  type ChequeOutputAuthorizationLedger,
  type ChequeOutputAuthorizationStore,
} from "../../src/product/output-purchase.ts";
import type {
  NativeStoreContextBridge,
  StoreCallResult,
  StoreConsumableBalance,
  StoreConsumableFulfillment,
  StorePurchaseOutcome,
} from "../../src/product/store-bridge.ts";
import type { PartnerCenterIdentity } from "../../src/product/product-identity.ts";

const NOW = "2026-12-06T18:00:00.000Z";
const OUTPUT_ID = "9OUTPUT12345";
const IDENTITY: PartnerCenterIdentity = {
  packageIdentityName: "WorksBienStudios.RealIdentity",
  packageFamilyName: "WorksBienStudios.RealIdentity_abcd1234",
  publisherSubject: "CN=00000000-0000-0000-0000-000000000000",
  appStoreId: "9ABCDEF12345",
  lifetimeAddOnStoreId: "9ZYXWVU98765",
};

function success<T>(value: T): StoreCallResult<T> {
  return { ok: true, value };
}

class MemoryAuthorizationStore implements ChequeOutputAuthorizationStore {
  value?: ChequeOutputAuthorizationLedger;
  async load() { return this.value && structuredClone(this.value); }
  async save(value: ChequeOutputAuthorizationLedger) { this.value = structuredClone(value); }
  async clear() { this.value = undefined; }
}

class FakeBridge implements NativeStoreContextBridge {
  balance = 0;
  purchases = 0;
  fulfillments = 0;

  readiness() {
    return {
      packaged: true,
      storeAssociated: true,
      hwndOwnerInitialized: true,
      identity: structuredClone(IDENTITY),
    };
  }

  async getLifetimeProduct() {
    return { ok: false, code: "PRODUCT_NOT_FOUND", retryable: false } as const;
  }
  async getLifetimeLicense() {
    return { ok: false, code: "PRODUCT_NOT_FOUND", retryable: false } as const;
  }
  async requestLifetimePurchase() {
    return { ok: false, code: "PRODUCT_NOT_FOUND", retryable: false } as const;
  }

  async getChequeOutputProduct() {
    return success({
      storeId: OUTPUT_ID,
      inAppOfferToken: "cheque_output",
      productKind: "CONSUMABLE" as const,
      title: "One completed cheque",
      price: { formattedPrice: "$2.99", currencyCode: "USD", fetchedAt: NOW },
      isInUserCollection: false,
    });
  }

  async requestChequeOutputPurchase(): Promise<StoreCallResult<StorePurchaseOutcome>> {
    this.purchases++;
    this.balance++;
    return success({ status: "SUCCEEDED", completedAt: NOW });
  }

  async getChequeOutputBalance(): Promise<StoreCallResult<StoreConsumableBalance>> {
    return success({ storeId: OUTPUT_ID, balanceRemaining: this.balance, checkedAt: NOW });
  }

  async reportChequeOutputFulfillment(
    _storeId: string,
    trackingId: string,
  ): Promise<StoreCallResult<StoreConsumableFulfillment>> {
    this.fulfillments++;
    if (this.balance < 1) {
      return { ok: false, code: "INVALID_STORE_RESPONSE", retryable: false };
    }
    this.balance--;
    return success({
      storeId: OUTPUT_ID,
      trackingId,
      balanceRemaining: this.balance,
      completedAt: NOW,
    });
  }
}

test("one Store-managed purchase authorizes one cheque lineage", async () => {
  const bridge = new FakeBridge();
  const store = new MemoryAuthorizationStore();
  let sequence = 0;
  const coordinator = new ChequeOutputPurchaseCoordinator(bridge, store, {
    now: () => new Date(NOW),
    newTrackingId: () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, "0")}`,
  });

  const snapshot = await coordinator.initialize();
  assert.equal(snapshot.price?.formattedPrice, "$2.99");
  assert.equal(snapshot.available, true);

  assert.equal((await coordinator.authorize(["cheque-1"], false)).status, "AUTHORIZED");
  assert.equal(bridge.purchases, 1);
  assert.equal(bridge.balance, 1);

  assert.equal((await coordinator.authorize(["cheque-1"], false)).status, "AUTHORIZED");
  assert.equal(bridge.purchases, 1, "retrying the same cheque must not purchase again");

  assert.equal((await coordinator.fulfill(["cheque-1"], false)).status, "FULFILLED");
  assert.equal(bridge.fulfillments, 1);
  assert.equal(bridge.balance, 0);
  assert.equal(store.value, undefined);

  assert.equal((await coordinator.authorize(["cheque-2"], false)).status, "AUTHORIZED");
  assert.equal(bridge.purchases, 2, "a new cheque requires a new purchase");
});

test("legacy lifetime entitlement bypasses the per-cheque product", async () => {
  const bridge = new FakeBridge();
  const coordinator = new ChequeOutputPurchaseCoordinator(
    bridge,
    new MemoryAuthorizationStore(),
    { now: () => new Date(NOW) },
  );
  assert.equal((await coordinator.authorize(["cheque-1"], true)).status, "LIFETIME");
  assert.equal(bridge.purchases, 0);
  assert.equal((await coordinator.fulfill(["cheque-1"], true)).status, "LIFETIME");
  assert.equal(bridge.fulfillments, 0);
});
