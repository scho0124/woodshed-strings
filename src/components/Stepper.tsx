import { Label } from "@/components/ui/label";

/** A labeled number with minus and plus buttons. */
export function Stepper({
  label,
  value,
  onChange,
  min = 1,
  max = 99,
  suffix = "",
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-3.5">
        <button
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-strong text-ink"
        >
          &minus;
        </button>
        <span className="w-14 text-center font-display text-xl font-semibold text-ink">
          {value}
          {suffix}
        </span>
        <button
          aria-label={`Increase ${label}`}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-strong text-ink"
        >
          +
        </button>
      </div>
    </div>
  );
}
