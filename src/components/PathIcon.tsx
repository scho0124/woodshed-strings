import type { GuitarPath } from "@/lib/types";

/** Icon for a practice path, or for the tab library that sits alongside them. */
export function PathIcon({ path, className }: { path: GuitarPath | "tabs"; className?: string }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    className,
  };

  if (path === "rhythm") {
    return (
      <svg {...common}>
        <path d="M4 8h10M4 12h16M4 16h8" />
      </svg>
    );
  }

  if (path === "lead") {
    return (
      <svg {...common}>
        <path d="M4 18l5-4 4 2 7-9" />
        <circle cx="4" cy="18" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="9" cy="14" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="13" cy="16" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="20" cy="7" r="1.4" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  if (path === "ukulele") {
    return (
      <svg {...common}>
        <circle cx="8.5" cy="15.5" r="5" />
        <circle cx="8.5" cy="15.5" r="1.5" fill="currentColor" stroke="none" />
        <path d="M12 12l7-7M17.5 3.5l3 3" />
      </svg>
    );
  }

  if (path === "tabs") {
    return (
      <svg {...common}>
        <path d="M3 6h18M3 10h18M3 14h18M3 18h18" strokeWidth={1.25} opacity={0.55} />
        <circle cx="8" cy="10" r="2.1" fill="currentColor" stroke="none" />
        <circle cx="13" cy="14" r="2.1" fill="currentColor" stroke="none" />
        <circle cx="17.5" cy="6" r="2.1" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <path d="M2 12c2 0 2-6 4-6s2 12 4 12 2-12 4-12 2 6 4 6 2-4 4-4" />
    </svg>
  );
}
