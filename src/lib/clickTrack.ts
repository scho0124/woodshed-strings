/**
 * A metronome on Web Audio's clock, for drills that play in time. Clicks are
 * scheduled a little ahead so they stay steady when the screen is busy; the
 * screen follows along by asking `position()` each frame rather than
 * counting timers, so what it shows never drifts from what is heard.
 *
 * Time is counted in eighth-note slots from the first beat after the
 * count-in (slot 0). Count-in slots are negative.
 */
export type ClickKind = "count" | "change" | "beat" | null;

export interface ClickTrackRun {
  bpm: number;
  countInBeats: number;
  totalSlots: number;
  /** Which click, if any, to sound on a slot (count-in slots are negative). */
  clickFor: (slot: number) => ClickKind;
}

const LOOKAHEAD = 0.12;
const TICK_MS = 25;

const PITCH: Record<Exclude<ClickKind, null>, number> = { count: 1200, change: 1600, beat: 900 };
const LEVEL: Record<Exclude<ClickKind, null>, number> = { count: 0.35, change: 0.5, beat: 0.28 };

export class ClickTrack {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private start = 0;
  private slotSeconds = 0.25;
  private nextSlot = 0;
  private run: ClickTrackRun | null = null;
  muted = false;

  private context(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext();
    return this.ctx;
  }

  /** Starts a run after its count-in. Stops any run already going. */
  async play(run: ClickTrackRun): Promise<void> {
    this.stop();
    const ctx = this.context();
    if (ctx.state === "suspended") await ctx.resume();
    this.run = run;
    this.slotSeconds = 30 / run.bpm;
    this.nextSlot = -run.countInBeats * 2;
    // A short gap before the first count-in click, so it isn't clipped.
    this.start = ctx.currentTime + 0.1 + run.countInBeats * 2 * this.slotSeconds;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), TICK_MS);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.run = null;
  }

  /** Where the run is now, in slots (fractional; negative during the count-in), or null if stopped. */
  position(): number | null {
    if (!this.run || !this.ctx) return null;
    // Show what is being heard, not what was just handed to the sound card.
    const heard = this.ctx.currentTime - (this.ctx.outputLatency || 0);
    return (heard - this.start) / this.slotSeconds;
  }

  close() {
    this.stop();
    void this.ctx?.close();
    this.ctx = null;
  }

  private schedule() {
    const ctx = this.ctx;
    const run = this.run;
    if (!ctx || !run) return;
    while (this.nextSlot < run.totalSlots && this.start + this.nextSlot * this.slotSeconds < ctx.currentTime + LOOKAHEAD) {
      const kind = run.clickFor(this.nextSlot);
      if (kind && !this.muted) this.click(this.start + this.nextSlot * this.slotSeconds, kind);
      this.nextSlot++;
    }
  }

  private click(at: number, kind: Exclude<ClickKind, null>) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = PITCH[kind];
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(LEVEL[kind], at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.06);
  }
}
