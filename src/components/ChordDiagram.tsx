import { barres, chordShape, type ChordInstrument, type ChordShape } from "@/lib/chordShapes";
import { ON_NOTE, useNotePalette } from "@/store/useTabDisplay";

/** Finger dot radius, in the diagram's 170 x 212 units. */
const DOT = 11;
/** Room left of the grid for the "5fr" label, so it never meets a dot or an × above the nut. */
const MARGIN = 30;

export function ChordDiagram({
  name,
  instrument = "guitar",
  size = "lg",
  shape: givenShape,
  color,
}: {
  name: string;
  instrument?: ChordInstrument;
  size?: "lg" | "sm";
  /** A shape to draw instead of looking `name` up, e.g. one for another tuning. */
  shape?: ChordShape;
  /** Finger dot color instead of the note palette's, e.g. to color-code chords. */
  color?: string;
}) {
  const shape = givenShape ?? chordShape(name, instrument);
  const { size: display, palette } = useNotePalette();
  const dotColor = color ?? palette.chord;
  const scale = (size === "lg" ? 1 : 0.62) * (display === "large" ? 1.25 : 1);
  const w = (170 + MARGIN) * scale;
  const h = 212 * scale;

  if (!shape) {
    return (
      <div
        style={{ width: w, height: h }}
        className="flex items-center justify-center rounded-xl border border-dashed border-border-strong text-xs text-ink-faint"
      >
        No diagram
      </div>
    );
  }

  const { frets, fingers, baseFret } = shape;
  const fretCount = 4;
  // Strings spread evenly between x=10 and x=150, however many there are.
  const stringX = frets.map((_, i) => 10 + (i * 140) / (frets.length - 1));
  const fretY = (fret: number) => 20 + (fret - baseFret + 1) * 45 - 22;

  return (
    <div style={{ width: w, height: h, position: "relative" }}>
      <svg width={w} height={h} viewBox={`${-MARGIN} 0 ${170 + MARGIN} 212`}>
        {baseFret === 1 ? (
          <rect x={5} y={20} width={160} height={4} fill="#F3EEE4" />
        ) : (
          <text
            x={-4}
            y={fretY(baseFret)}
            textAnchor="end"
            dominantBaseline="central"
            fontSize={14}
            fontWeight={600}
            fill="#B3A797"
            fontFamily="Manrope, sans-serif"
          >
            {baseFret}fr
          </text>
        )}
        {Array.from({ length: fretCount }).map((_, i) => (
          <rect key={i} x={5} y={20 + (i + 1) * 45} width={160} height={2} fill="#453D32" />
        ))}
        {stringX.map((x, i) => (
          <rect key={i} x={x} y={20} width={2} height={180} fill="#453D32" />
        ))}
        {barres(shape).map((b) => (
          <rect
            key={`${b.finger}-${b.fret}`}
            x={stringX[b.from] + 1 - DOT}
            y={fretY(b.fret) - DOT}
            width={stringX[b.to] - stringX[b.from] + DOT * 2}
            height={DOT * 2}
            rx={DOT}
            fill={dotColor}
          />
        ))}
        {frets.map((fret, i) => {
          const x = stringX[i];
          if (fret <= 0) {
            return (
              <text
                key={i}
                x={x + 1}
                y={15}
                textAnchor="middle"
                fontSize={fret === 0 ? 14 : 17}
                fontWeight={700}
                fill="#B3A797"
                fontFamily="Manrope, sans-serif"
              >
                {fret === 0 ? "O" : "\u00d7"}
              </text>
            );
          }
          const cy = fretY(fret);
          return (
            <g key={i}>
              <circle cx={x + 1} cy={cy} r={DOT} fill={dotColor} />
              {fingers[i] > 0 && (
                <text
                  x={x + 1}
                  y={cy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={14}
                  fontWeight={800}
                  fill={ON_NOTE}
                  fontFamily="Manrope, sans-serif"
                >
                  {fingers[i]}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
