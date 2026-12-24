import assert from "node:assert/strict";
import test from "node:test";
import { billingBuyPath, parseBuy, resolveBuyIntent, showPlusTrial } from "./buy-intent";
import { TRIAL_PRICE_RUB, chargeRub, type BillingView } from "./checkout";

const eligible: BillingView = {
  ready: true,
  testMode: true,
  subscription: { state: "free", plan: "start", interval: null, periodEnd: null, autoRenew: false, method: null },
  trial: { available: true },
  payments: [],
};

test("the monthly Plus trial is advertised to guests and eligible accounts", () => {
  assert.equal(showPlusTrial(false, null, null), true);
  assert.equal(showPlusTrial(false, "eligible", "eligible"), true);
  assert.equal(showPlusTrial(false, "used", null), false);
  assert.equal(showPlusTrial(false, "already-plus", null), false);
  assert.equal(showPlusTrial(false, "other-account", "eligible"), false);
  assert.equal(showPlusTrial(false, undefined, null), false);
  assert.equal(showPlusTrial(true, null, null), false);
  assert.equal(showPlusTrial(true, "eligible", "eligible"), false);
});

test("eligible trial opens the 1 RUB checkout", () => {
  assert.deepEqual(resolveBuyIntent("trial", eligible), { trial: true });
  assert.equal(TRIAL_PRICE_RUB, 1);
});

test("unavailable trial never opens paid checkout", () => {
  for (const reason of ["used", "paying", "cabinet_used", "device_used", "unavailable"] as const) {
    assert.equal(resolveBuyIntent("trial", { ...eligible, trial: { available: false, reason } }), null);
  }
  assert.equal(resolveBuyIntent("trial", { ...eligible, ready: false }), null);
  assert.equal(resolveBuyIntent("trial", null), null);
});

test("explicit paid selection keeps the plan and billing period", () => {
  assert.deepEqual(resolveBuyIntent("plus", eligible), { plan: "plus", interval: "month" });
  assert.equal(chargeRub("plus", "month"), 1990);
  assert.deepEqual(resolveBuyIntent("plus-year", eligible), { plan: "plus", interval: "year" });
  assert.deepEqual(resolveBuyIntent("pro-year", eligible), { plan: "pro", interval: "year" });
});

test("a link to the current auto-renewing plan opens the plan list", () => {
  const billing: BillingView = {
    ...eligible,
    subscription: { ...eligible.subscription, state: "paid", plan: "plus", interval: "month", autoRenew: true },
    trial: { available: false, reason: "paying" },
  };
  assert.equal(resolveBuyIntent("plus", billing), null);
  assert.deepEqual(resolveBuyIntent("plus-year", billing), { plan: "plus", interval: "year" });
});

test("Yandex return path accepts only known purchase intents", () => {
  assert.equal(billingBuyPath("trial"), "/studio/seller-hub?account=billing&buy=trial");
  assert.equal(parseBuy("trial&redirect=https://example.com"), null);
  assert.equal(parseBuy("plus-year"), "plus-year");
});
