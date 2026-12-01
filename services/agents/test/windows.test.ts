import { test } from "node:test";
import assert from "node:assert/strict";
import { windowIsHealthy } from "../src/windows.ts";

const w = (live: boolean, txs: number, blocks: number) => ({ live, remaining_txs: String(txs), remaining_blocks: String(blocks) });

test("a window is healthy only if it is live with room for several scans and time to finish one", () => {
  assert.equal(windowIsHealthy(w(true, 500, 17_000)), true);
  assert.equal(windowIsHealthy(w(true, 12, 1_500)), true); // exactly the minimum
  assert.equal(windowIsHealthy(w(true, 11, 17_000)), false); // too few transactions left
  assert.equal(windowIsHealthy(w(true, 500, 1_499)), false); // about to expire
  assert.equal(windowIsHealthy(w(false, 500, 17_000)), false); // expired or closed
  assert.equal(windowIsHealthy(undefined), false); // never opened
});
