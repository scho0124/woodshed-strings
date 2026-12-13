import { useMemo, useState } from "react";
import { Shuffle } from "lucide-react";
import { GENERATORS } from "@/generators";
import type { SkillWithProgress } from "@/lib/types";
import { ChordDiagram } from "@/components/ChordDiagram";
import { FretboardShape } from "@/components/FretboardShape";
import { TabSnippet } from "@/components/TabSnippet";
import { TabDisplayControls } from "@/components/TabDisplayControls";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * The tab a session will show, for one item at a time, so it can be read
 * alongside the tutorial before starting. Renders nothing for skills whose
 * prompts carry no tab.
 */
export function TabPreview({ skill, items }: { skill: SkillWithProgress; items: string[] }) {
  const generate = GENERATORS[skill.generator_type];
  const [picked, setPicked] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const item = picked !== null && items.includes(picked) ? picked : items[0];

  const prompt = useMemo(
    () => generate?.({ config: skill.config, selectedPool: item ? [item] : undefined }),
    // `version` asks for another random strum, line or position of the same item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [generate, skill.config, item, version],
  );
  if (!prompt?.tab) return null;

  return (
    <div className="flex max-w-2xl flex-col gap-2.5">
      <div className="flex items-center justify-between gap-4">
        <Label>Tab</Label>
        <TabDisplayControls />
      </div>
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {items.length > 1 &&
            items.map((it) => (
              <button
                key={it}
                type="button"
                onClick={() => setPicked(it)}
                aria-pressed={it === item}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold",
                  it === item ? "bg-border-strong text-ink" : "text-ink-faint hover:text-ink",
                )}
              >
                {it}
              </button>
            ))}
          <div className="flex-1" />
          <button
            type="button"
            onClick={() => setVersion((v) => v + 1)}
            className="flex items-center gap-1.5 text-[11px] text-ink-faint hover:text-ink"
            title="Show another way the session can cue this"
          >
            <Shuffle size={12} />
            Another
          </button>
        </div>
        <div className="flex justify-center">
          {prompt.chordShapeName ? (
            <div className="flex flex-col items-center gap-2">
              <ChordDiagram name={prompt.chordShapeName} instrument={prompt.chordInstrument} />
              <div className="text-xs text-ink-faint">1 index &middot; 2 middle &middot; 3 ring &middot; 4 pinky</div>
            </div>
          ) : (
            <FretboardShape tab={prompt.tab} root={prompt.tabRoot} />
          )}
        </div>
        <TabSnippet lines={prompt.tab} root={prompt.tabRoot} className="bg-bg" />
        {prompt.detail && <div className="text-xs leading-relaxed text-ink-muted">{prompt.detail}</div>}
      </div>
    </div>
  );
}
