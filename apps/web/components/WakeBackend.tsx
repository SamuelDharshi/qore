"use client";

import { useEffect } from "react";

/** The backend sleeps when idle on a free plan. A quiet ping on arrival wakes it before it is needed. */
export function WakeBackend() {
  useEffect(() => {
    fetch("/api/health").catch(() => {});
  }, []);
  return null;
}
