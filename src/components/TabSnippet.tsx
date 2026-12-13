import type { ReactNode } from "react";
import { OPEN_STRINGS } from "@/lib/fretboard";
import { useNotePalette } from "@/store/useTabDisplay";
import { cn } from "@/lib/utils";

/**
 * A short tab as written, with the lines dim, the marks bright and the fret
 * numbers bold in the note color. Frets that sound `root` (a pitch class) take
 * the root color, the way the fretboard shape marks them. Size and colors come
 * from the tab display setting.
 */
export function TabSnippet({ lines, root, className }: { lines: string[]; root?: number; className?: string }) {
  const { size, palette } = useNotePalette();
  const open = lines.length === 6 ? OPEN_STRINGS.guitar : lines.length === 4 ? OPEN_STRINGS.bass : undefined;

  return (
    <div
      className={cn(
        "max-w-full overflow-x-auto rounded-xl border border-border bg-surface px-4 py-2.5 font-mono leading-[1.4] text-ink-faint",
        size === "large" ? "text-[19px]" : "text-[15px]",
        className,
      )}
    >
      {lines.map((line, i) => {
        const string = lines.length - 1 - i;
        const labelEnd = line.indexOf("|");
        const parts: ReactNode[] = [];
        let pos = 0;
        for (const [j, part] of line.split(/(\d+|[^-|\d]+)/).entries()) {
          if (j % 2 === 1) {
            if (/^\d/.test(part)) {
              const isRoot = root !== undefined && open !== undefined && (open[string] + Number(part)) % 12 === root;
              parts.push(
                <span key={j} className="font-bold" style={{ color: isRoot ? palette.root : palette.note }}>
                  {part}
                </span>,
              );
            } else {
              parts.push(
                <span key={j} className={pos < labelEnd ? "text-ink-muted" : "text-ink"}>
                  {part}
                </span>,
              );
            }
          } else if (part) {
            parts.push(part);
          }
          pos += part.length;
        }
        return (
          <div key={i} className="whitespace-pre">
            {line ? parts : " "}
          </div>
        );
      })}
    </div>
  );
}
