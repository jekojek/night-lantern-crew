import { test } from "node:test";
import assert from "node:assert/strict";
import { totalPrice, applyCoupon, parseConfig } from "../src/cart.mjs";

test("stable: totalPrice sums items", () => {
  assert.equal(totalPrice([{ price: 10, qty: 2 }, { price: 5, qty: 1 }]), 25);
});

test("stable: applyCoupon LANTERN10 takes 10% off", () => {
  assert.equal(applyCoupon(100, "LANTERN10"), 90);
});

test("stable: parseConfig falls back to empty object", () => {
  assert.deepEqual(parseConfig("not json"), {});
});
