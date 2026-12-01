import { test } from "node:test";
import assert from "node:assert/strict";
import { HttpError, createLimiter, sameSecret } from "../src/limits.ts";

test("limiter: allows up to the maximum, then answers 429, then recovers after the window", () => {
  let now = 1_000_000;
  const limit = createLimiter(() => now);
  const hour = 3_600_000;
  for (let i = 0; i < 3; i++) limit("runs:1.2.3.4", 3, hour);
  assert.throws(
    () => limit("runs:1.2.3.4", 3, hour),
    (e: unknown) => e instanceof HttpError && e.status === 429 && /Try again in about \d+ minute/.test(e.message),
  );
  now += hour + 1; // the window has passed
  assert.doesNotThrow(() => limit("runs:1.2.3.4", 3, hour));
});

test("limiter: each caller and each kind of request is counted separately", () => {
  const limit = createLimiter(() => 5);
  limit("runs:a", 1, 1000);
  assert.doesNotThrow(() => limit("runs:b", 1, 1000));
  assert.doesNotThrow(() => limit("drills:a", 1, 1000));
  assert.throws(() => limit("runs:a", 1, 1000), HttpError);
});

test("limiter: a refused request does not extend the wait", () => {
  let now = 0;
  const limit = createLimiter(() => now);
  limit("k", 1, 1000);
  now = 400;
  assert.throws(() => limit("k", 1, 1000));
  now = 1001; // only the first hit counted, so the window ends at 1000
  assert.doesNotThrow(() => limit("k", 1, 1000));
});

test("sameSecret is an exact match and rejects anything else", () => {
  assert.equal(sameSecret("correct horse", "correct horse"), true);
  assert.equal(sameSecret("correct horsf", "correct horse"), false);
  assert.equal(sameSecret("short", "a much longer secret"), false);
  assert.equal(sameSecret(undefined, "x"), false);
  assert.equal(sameSecret(["correct horse"], "correct horse"), false);
  assert.equal(sameSecret("", "x"), false);
});
