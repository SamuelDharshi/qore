import Link from "next/link";

/** The mark, inline so it takes the surrounding colour. The same shapes live in public/logo.svg. */
export function Mark() {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="20" height="4" rx="1" />
      <rect x="6" y="14" width="12" height="4" rx="1" />
      <circle cx="25" cy="16" r="2.5" />
      <rect x="6" y="22" width="20" height="4" rx="1" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="Evac home">
      <Mark />
      <span>Evac</span>
    </Link>
  );
}
