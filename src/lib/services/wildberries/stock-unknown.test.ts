import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyStockToItem } from "./content-client";
import type { SellerCatalogItem } from "@/lib/seller-hub/types";

const item = () => ({ totalStock: null }) as unknown as SellerCatalogItem;

describe("остаток при сбое чтения склада продавца", () => {
  it("неизвестен, а не ноль", () => {
    const i = item();
    applyStockToItem(i, 0, null, true);
    assert.equal(i.totalStock, null);
  });
  it("настоящий ноль остаётся нулём", () => {
    const i = item();
    applyStockToItem(i, 0, 0);
    assert.equal(i.totalStock, 0);
  });
  it("склады WB и продавца складываются", () => {
    const i = item();
    applyStockToItem(i, 5, 81);
    assert.equal(i.totalStock, 86);
  });
});
