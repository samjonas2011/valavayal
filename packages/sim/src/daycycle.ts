/**
 * Sim clock. One full day/night cycle = 15 real minutes.
 * phase 0..1 (0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset).
 * Auto-advances the sim `day` at each wrap. Fast-forward jumps to next day.
 */

export type DayCycle = {
  /** 0..1 time of day */
  phase: () => number;
  /** integer sim day */
  day: () => number;
  /** advance by dt seconds (auto) */
  update: (dt: number) => void;
  /** skip to next day immediately */
  fastForward: () => void;
  /** pause/resume */
  paused: boolean;
  togglePause: () => void;
  /** set a fixed seconds-per-day (default 900 = 15 min) */
  secondsPerDay: number;
  /** called when a sim day ends */
  onDay: (day: number) => void;
};

export function createDayCycle(secondsPerDay = 900): DayCycle {
  let phase = 0.25; // start at sunrise
  let day = 1;
  let acc = 0;

  const c: DayCycle = {
    paused: false,
    secondsPerDay,
    phase: () => phase,
    day: () => day,
    update: (dt) => {
      if (c.paused) return;
      acc += dt / secondsPerDay;
      while (acc >= 1) {
        acc -= 1;
        day++;
        c.onDay(day);
      }
      phase = (0.25 + acc) % 1;
    },
    fastForward: () => {
      day++;
      acc = 0;
      phase = 0.25;
      c.onDay(day);
    },
    togglePause: () => {
      c.paused = !c.paused;
    },
    onDay: () => {},
  };
  return c;
}

/** format phase → HH:MM */
export function phaseToClock(p: number): string {
  const hours = (p * 24) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}