import type { Art } from "@/lib/categories";

/** A nominee's picture: its logo drawn in the current text color, or a few letters. */
export function NomineeArt({ art }: { art: Art }) {
  if ("mark" in art) {
    return (
      <span
        aria-hidden
        className="art-mark"
        style={{ "--mark": `url(/marks/${art.mark.includes(".") ? art.mark : `${art.mark}.svg`})` } as React.CSSProperties}
      />
    );
  }
  return (
    <span aria-hidden className="art-glyph">
      {art.glyph}
    </span>
  );
}

/** The Agent Awards trophy: a small winged robot on a stepped plinth. */
export function Trophy({ className }: { className?: string }) {
  const wing = (
    <>
      <path d="M72 55 113 18 110 31 80 59z" />
      <path d="M71 43 103 11 101 23 76 48z" />
      <path d="M70 31 92 6 91 17 73 37z" />
    </>
  );
  return (
    <svg viewBox="0 -6 120 88" className={className} fill="currentColor" aria-hidden>
      {/* Antenna */}
      <circle cx="60" cy="-2" r="3" />
      <path d="M58.500 0h3v8h-3z" />
      {/* Head, with two eyes cut out */}
      <path
        fillRule="evenodd"
        d="M49 12 53 8H67L71 12V26L67 30H53L49 26zM54 15h4.500v6H54zM61.500 15H66v6h-4.500z"
      />
      {/* Body */}
      <path d="M54 33H66L69 58H51z" />
      {wing}
      <g transform="translate(120 0) scale(-1 1)">{wing}</g>
      {/* Plinth */}
      <path d="M47 61H73V67H47z" />
      <path d="M42 70H78L82 80H38z" />
    </svg>
  );
}

export function Check({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" aria-hidden>
      <path d="M3 8.500 6.500 12 13 4.500" stroke="currentColor" strokeWidth="2.200" strokeLinecap="square" />
    </svg>
  );
}
