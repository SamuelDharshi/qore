"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";

/** Invisible bar over the hero; once the hero is mostly gone it becomes a detached, blurred, rounded bar. */
export function Nav({ always = false }: { always?: boolean }) {
  const [scrolled, setScrolled] = useState(always);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (always) return;
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [always]);

  const close = () => setOpen(false);
  return (
    <header className={`nav-wrap${scrolled ? " scrolled" : ""}`}>
      <nav className="nav" aria-label="Main">
        <Logo />
        <button className="menu-btn" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <div className={`nav-links${open ? " open" : ""}`}>
          <Link href="/#how" onClick={close}>How it works</Link>
          <Link href="/#chain" onClick={close}>On chain</Link>
          <Link href="/docs" onClick={close}>Docs</Link>
          <Link href="/app" className="btn" onClick={close}>Open app</Link>
        </div>
      </nav>
    </header>
  );
}
