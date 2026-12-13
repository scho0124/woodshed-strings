import { useMemo } from "react";
import { parseTab } from "@/lib/tabParser";
import { ON_NOTE, useNotePalette } from "@/store/useTabDisplay";

const SIZES = {
  standard: { dot: 10, gap: 24, maxFretW: 50, width: 460, finger: 12, fretLabel: 11 },
  large: { dot: 13, gap: 31, maxFretW: 64, width: 580, finger: 15, fretLabel: 13 },
};

/**
 * Frets drawn as one hand position, or null if they spread wider than four
 * frets. In the first four frets the position is fret 1 (fret N = finger N);
 * higher up the index finger takes the lowest fret.
 */
export function fingerPosition(frets: number[]): number | null {
  const fretted = frets.filter((f) => f > 0);
  if (fretted.length === 0) return null;
  const low = Math.min(...fretted);
  const high = Math.max(...fretted);
  const position = high <= 4 ? 1 : low;
  return high - position <= 3 ? position : null;
}

/**
 * Every note in a tab, drawn on a stretch of the neck the way the tab reads:
 * highest string on top. Open strings are rings left of the nut. When the
 * notes fit one hand position, each dot carries its finger, one finger per
 * fret (1 index to 4 pinky). Size and colors come from the tab display setting.
 */
export function FretboardShape({ tab, root }: { tab: string[]; root?: number }) {
  const { size, palette } = useNotePalette();
  const dims = SIZES[size];

  const { strings, notes } = useMemo(() => {
    const parsed = parseTab(tab.join("\n"));
    const seen = new Map<string, { string: number; fret: number; isRoot: boolean }>();
    for (const step of parsed.steps) {
      for (const n of step.notes) {
        if (n.fret === null || n.midi === null) continue;
        seen.set(`${n.string}:${n.fret}`, {
          string: n.string,
          fret: n.fret,
          isRoot: root !== undefined && n.midi % 12 === root,
        });
      }
    }
    return { strings: parsed.stringCount ?? 6, notes: [...seen.values()] };
  }, [tab, root]);

  const fretted = notes.filter((n) => n.fret > 0).map((n) => n.fret);
  const position = fingerPosition(fretted);
  const hasRoot = notes.some((n) => n.isRoot);
  const low = fretted.length ? Math.min(...fretted) : 1;
  const high = fretted.length ? Math.max(...fretted) : 4;
  const first = low <= 3 || position === 1 ? 1 : low;
  const last = Math.max(high, first + 3);
  const count = last - first + 1;
  const fretW = Math.min(dims.maxFretW, Math.floor(dims.width / count));
  const { gap, dot } = dims;
  const nutX = dot * 2 + 4;
  const top = dot + 4;
  const bottom = top + (strings - 1) * gap;
  const width = nutX + count * fretW + 4;
  const y = (string: number) => top + (strings - 1 - string) * gap;
  const x = (fret: number) => (fret === 0 ? nutX - dot - 2 : nutX + (fret - first + 0.5) * fretW);

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={width} height={bottom + dims.fretLabel + dot + 10} role="img" aria-label="Fretboard shape">
        {Array.from({ length: strings }, (_, s) => (
          <rect key={s} x={nutX} y={y(s) - 0.5} width={count * fretW} height={1} fill="#453D32" />
        ))}
        {Array.from({ length: count + 1 }, (_, i) => (
          <rect
            key={i}
            x={nutX + i * fretW - (i === 0 && first === 1 ? 2 : 0.5)}
            y={top - 4}
            width={i === 0 && first === 1 ? 4 : 1}
            height={bottom - top + 8}
            fill={i === 0 && first === 1 ? "#F3EEE4" : "#453D32"}
          />
        ))}
        {Array.from({ length: count }, (_, i) => (
          <text
            key={i}
            x={nutX + (i + 0.5) * fretW}
            y={bottom + dot + dims.fretLabel + 4}
            fontSize={dims.fretLabel}
            textAnchor="middle"
            fill="#B3A797"
            fontFamily="Manrope, sans-serif"
          >
            {first + i}
          </text>
        ))}
        {notes.map((n) => {
          const color = n.isRoot ? palette.root : palette.note;
          if (n.fret === 0) {
            return (
              <circle
                key={`${n.string}:0`}
                cx={x(0)}
                cy={y(n.string)}
                r={dot - 3}
                fill="none"
                stroke={color}
                strokeWidth={2}
              />
            );
          }
          return (
            <g key={`${n.string}:${n.fret}`}>
              <circle cx={x(n.fret)} cy={y(n.string)} r={dot} fill={color} />
              {position !== null && (
                <text
                  x={x(n.fret)}
                  y={y(n.string)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={dims.finger}
                  fontWeight={800}
                  fill={ON_NOTE}
                  fontFamily="Manrope, sans-serif"
                >
                  {n.fret - position + 1}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {(position !== null || hasRoot) && (
        <div className="text-xs text-ink-faint">
          {position !== null && <>1 index &middot; 2 middle &middot; 3 ring &middot; 4 pinky</>}
          {position !== null && hasRoot && <> &middot; </>}
          {hasRoot && <>root in {palette.rootName}</>}
        </div>
      )}
    </div>
  );
}
