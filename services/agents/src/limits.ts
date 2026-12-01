import { timingSafeEqual } from "node:crypto";

/** An error that carries the HTTP status it should be sent with. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** A sliding-window limiter: at most `max` hits per `windowMs` for each key. */
export function createLimiter(now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return (key: string, max: number, windowMs: number): void => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((at) => t - at < windowMs);
    if (recent.length >= max) {
      hits.set(key, recent);
      const minutes = Math.max(1, Math.ceil((windowMs - (t - recent[0]!)) / 60_000));
      throw new HttpError(429, `Too many requests from this address. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`);
    }
    recent.push(t);
    hits.set(key, recent);
    if (hits.size > 5_000) {
      for (const [k, v] of hits) if (v.every((at) => t - at >= windowMs)) hits.delete(k);
    }
  };
}

/** Constant-time comparison, so the shared secret cannot be guessed byte by byte. */
export function sameSecret(given: unknown, expected: string): boolean {
  if (typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
