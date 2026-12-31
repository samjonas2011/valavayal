/**
 * Critical Path Method (CPM) over the 5-layer operation DAG.
 * Tasks: PLOW, SEED, IRRIGATE, FERTILIZE, PESTICIDE (per-layer).
 */

export type Task = {
  name: string;
  /** Duration in minutes. */
  duration: number;
  /** Names of tasks that must finish before this one starts. */
  dependsOn: string[];
};

export type TaskSchedule = {
  name: string;
  duration: number;
  earliestStart: number;
  earliestFinish: number;
  latestStart: number;
  latestFinish: number;
  /** latestStart − earliestStart (how much this task can slip without delaying the mission). */
  slack: number;
  critical: boolean;
};

export type CpmResult = {
  tasks: TaskSchedule[];
  makespan: number;
  criticalPath: string[];
};

export function cpmSchedule(tasks: Task[]): CpmResult {
  const byName = new Map<string, Task>();
  for (const t of tasks) byName.set(t.name, t);

  // forward pass — earliest start/finish
  const earliestStart = new Map<string, number>();
  const earliestFinish = new Map<string, number>();

  function forward(name: string): number {
    if (earliestFinish.has(name)) return earliestFinish.get(name)!;
    const t = byName.get(name);
    if (!t) throw new Error("Unknown task " + name);
    let es = 0;
    for (const dep of t.dependsOn) {
      es = Math.max(es, forward(dep));
    }
    earliestStart.set(name, es);
    const ef = es + t.duration;
    earliestFinish.set(name, ef);
    return ef;
  }

  for (const t of tasks) forward(t.name);

  const makespan = Math.max(...tasks.map((t) => earliestFinish.get(t.name)!), 0);

  // reverse pass — latest start/finish
  const latestStart = new Map<string, number>();
  const latestFinish = new Map<string, number>();

  // successors map
  const successors = new Map<string, string[]>();
  for (const t of tasks) successors.set(t.name, []);
  for (const t of tasks) {
    for (const dep of t.dependsOn) {
      successors.get(dep)?.push(t.name);
    }
  }

  function backward(name: string): number {
    if (latestStart.has(name)) return latestStart.get(name)!;
    const t = byName.get(name);
    if (!t) throw new Error("Unknown task " + name);
    const succs = successors.get(name) ?? [];
    let lf = makespan;
    for (const s of succs) {
      lf = Math.min(lf, backward(s));
    }
    const ls = lf - t.duration;
    latestStart.set(name, ls);
    latestFinish.set(name, lf);
    return ls;
  }

  for (const t of tasks) backward(t.name);

  const result: TaskSchedule[] = tasks.map((t) => {
    const es = earliestStart.get(t.name)!;
    const ef = earliestFinish.get(t.name)!;
    const ls = latestStart.get(t.name)!;
    const lf = latestFinish.get(t.name)!;
    const slack = ls - es;
    return {
      name: t.name,
      duration: t.duration,
      earliestStart: es,
      earliestFinish: ef,
      latestStart: ls,
      latestFinish: lf,
      slack,
      critical: Math.abs(slack) < 1e-6,
    };
  });

  const criticalPath = result
    .filter((t) => t.critical)
    .sort((a, b) => a.earliestStart - b.earliestStart)
    .map((t) => t.name);

  return { tasks: result, makespan, criticalPath };
}