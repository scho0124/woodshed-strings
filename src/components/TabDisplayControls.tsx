import { NOTE_COLORS, useTabDisplay, type NoteColor, type TabSize } from "@/store/useTabDisplay";
import { cn } from "@/lib/utils";

const SIZES: { value: TabSize; label: string; className: string }[] = [
  { value: "standard", label: "Standard size", className: "text-[11px]" },
  { value: "large", label: "Large size", className: "text-[15px]" },
];

/**
 * Size and highlight color for tabs, fretboard shapes and chord diagrams.
 * `colors={false}` leaves out the color swatches, for views that only resize.
 */
export function TabDisplayControls({ className, colors = true }: { className?: string; colors?: boolean }) {
  const size = useTabDisplay((s) => s.size);
  const color = useTabDisplay((s) => s.color);
  const setSize = useTabDisplay((s) => s.setSize);
  const setColor = useTabDisplay((s) => s.setColor);

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div role="group" aria-label="Tab size" className="flex overflow-hidden rounded-md border border-border-strong">
        {SIZES.map((s) => (
          <button
            key={s.value}
            type="button"
            title={s.label}
            aria-label={s.label}
            aria-pressed={size === s.value}
            onClick={() => setSize(s.value)}
            className={cn(
              "flex h-6 w-7 items-center justify-center font-semibold leading-none",
              s.className,
              size === s.value ? "bg-border-strong text-ink" : "text-ink-faint hover:text-ink",
            )}
          >
            A
          </button>
        ))}
      </div>
      {colors && (
        <div role="group" aria-label="Note color" className="flex items-center gap-2">
          {(Object.entries(NOTE_COLORS) as [NoteColor, (typeof NOTE_COLORS)[NoteColor]][]).map(([key, c]) => (
            <button
              key={key}
              type="button"
              title={key === "classic" ? "Classic: white notes, amber roots" : `${c.label} notes, ${c.rootName} roots`}
              aria-label={`${c.label} notes`}
              aria-pressed={color === key}
              onClick={() => setColor(key)}
              className={cn(
                "h-[18px] w-[18px] rounded-full",
                color === key
                  ? "outline-2 outline-offset-2 outline-ink"
                  : "opacity-70 outline-1 outline-offset-1 outline-border-strong hover:opacity-100",
              )}
              style={{
                background:
                  key === "classic" ? `linear-gradient(135deg, ${c.note} 50%, ${c.root} 50%)` : c.note,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
