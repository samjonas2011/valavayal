/**
 * Sim clock. One full day/night cycle = `secondsPerDay` real seconds.
 * phase 0..1 (0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset).
 * Auto-advances the sim `day` at each wrap. Fast-forward jumps to next day
 * but keeps the current time-of-day.
 */

export type DayCycle = {
  phase: () => number;
  day: () => number;
  update: (dt: number) => void;
  fastForward: () => void;
  paused: boolean;
  togglePause: () => void;
  secondsPerDay: number;
  onDay: (day: number) => void;
};

export function createDayCycle(secondsPerDay = 300): DayCycle {
  let phase = 0.25;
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
      c.onDay(day);
    },
    togglePause: () => {
      c.paused = !c.paused;
    },
    onDay: () => {},
  };
  return c;
}

export function phaseToClock(p: number): string {
  const hours = (p * 24) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}