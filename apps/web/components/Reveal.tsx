"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** Rises into view once, in 3D, as it enters the screen. `i` staggers siblings. */
export function Reveal({ children, i = 0, className = "", as: Tag = "div" }: { children: ReactNode; i?: number; className?: string; as?: "div" | "a" | "li" }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const Component = Tag as "div";
  return (
    <Component ref={ref} className={`reveal${seen ? " in" : ""} ${className}`} style={{ "--i": i } as CSSProperties}>
      {children}
    </Component>
  );
}
