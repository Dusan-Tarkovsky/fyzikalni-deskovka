// Frame-driven animation sequencer for station outcomes: a list of timed steps, each ticked with its progress.
// Driven from StationView.update(dt) so animations pause with the render loop and stay in sync with dt.

export interface Step {
  /** Seconds; 0 runs `tick(1, 0)` once. */
  dur: number;
  /** s = progress 0..1, t = seconds since the step started. */
  tick(s: number, t: number): void;
}

export class Timeline {
  private steps: Step[] = [];
  private t = 0;
  private resolve: (() => void) | null = null;

  get running(): boolean {
    return this.resolve !== null;
  }

  /** Start a sequence (cancels the previous one, which resolves immediately). */
  run(steps: Step[]): Promise<void> {
    this.cancel();
    this.steps = steps.slice();
    this.t = 0;
    const { promise, resolve } = Promise.withResolvers<void>();
    this.resolve = resolve;
    if (!this.steps.length) this.finish();
    return promise;
  }

  cancel(): void {
    this.steps = [];
    this.finish();
  }

  update(dt: number): void {
    if (!this.resolve) return;
    let left = dt;
    while (this.steps.length) {
      const st = this.steps[0];
      if (st.dur <= 0) {
        st.tick(1, 0);
        this.steps.shift();
        this.t = 0;
        continue;
      }
      const room = st.dur - this.t;
      if (left < room) {
        this.t += left;
        st.tick(this.t / st.dur, this.t);
        return;
      }
      left -= room;
      st.tick(1, st.dur);
      this.steps.shift();
      this.t = 0;
    }
    this.finish();
  }

  private finish(): void {
    const r = this.resolve;
    this.resolve = null;
    r?.();
  }
}
