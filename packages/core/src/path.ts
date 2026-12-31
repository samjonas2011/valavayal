import type { Cell, Matrix } from "./matrix.js";
import { rowMajorOrder, snakeOrder } from "./matrix.js";

export type Point = { r: number; c: number };

export function manhattan(a: Point, b: Point): number {
  return Math.abs(a.r - b.r) + Math.abs(a.c - b.c);
}

export function pathLength(order: Point[], start: Point = { r: 0, c: 0 }): number {
  let d = 0;
  let prev = start;
  for (const p of order) {
    d += manhattan(prev, p);
    prev = p;
  }
  return d;
}

export function tspHeldKarp(
  targets: Point[],
  start: Point = { r: 0, c: 0 },
): { order: Point[]; distance: number } {
  const n = targets.length;
  if (n === 0) return { order: [], distance: 0 };
  if (n === 1) return { order: [targets[0]!], distance: manhattan(start, targets[0]!) };
  if (n > 15) throw new Error("Held-Karp exact limit is 15 targets; use tspHeuristic");

  const dist: number[][] = Array.from({ length: n + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i < n; i++) {
    dist[0]![i + 1] = manhattan(start, targets[i]!);
    dist[i + 1]![0] = dist[0]![i + 1]!;
    for (let j = 0; j < n; j++) {
      dist[i + 1]![j + 1] = manhattan(targets[i]!, targets[j]!);
    }
  }

  const full = 1 << n;
  const dp: number[][] = Array.from({ length: full }, () => Array(n).fill(Infinity));
  const parent: number[][] = Array.from({ length: full }, () => Array(n).fill(-1));

  for (let i = 0; i < n; i++) dp[1 << i]![i] = dist[0]![i + 1]!;

  for (let mask = 1; mask < full; mask++) {
    for (let last = 0; last < n; last++) {
      if (!(mask & (1 << last))) continue;
      const cur = dp[mask]![last]!;
      if (cur === Infinity) continue;
      for (let next = 0; next < n; next++) {
        if (mask & (1 << next)) continue;
        const nmask = mask | (1 << next);
        const nd = cur + dist[last + 1]![next + 1]!;
        if (nd < dp[nmask]![next]!) {
          dp[nmask]![next] = nd;
          parent[nmask]![next] = last;
        }
      }
    }
  }

  const allMask = full - 1;
  let best = Infinity;
  let bestLast = -1;
  for (let i = 0; i < n; i++) {
    if (dp[allMask]![i]! < best) {
      best = dp[allMask]![i]!;
      bestLast = i;
    }
  }

  const orderIdx: number[] = [];
  let mask = allMask;
  let last = bestLast;
  while (last !== -1) {
    orderIdx.push(last);
    const p = parent[mask]![last]!;
    mask ^= 1 << last;
    last = p;
  }
  orderIdx.reverse();
  return { order: orderIdx.map((i) => targets[i]!), distance: best };
}

export function tspHeuristic(
  targets: Point[],
  start: Point = { r: 0, c: 0 },
): { order: Point[]; distance: number } {
  const n = targets.length;
  if (n === 0) return { order: [], distance: 0 };
  if (n === 1) return { order: [targets[0]!], distance: manhattan(start, targets[0]!) };

  const remaining = new Set(targets.map((_, i) => i));
  const orderIdx: number[] = [];
  let cur = start;
  while (remaining.size > 0) {
    let bestI = -1;
    let bestD = Infinity;
    for (const i of remaining) {
      const d = manhattan(cur, targets[i]!);
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
    orderIdx.push(bestI);
    remaining.delete(bestI);
    cur = targets[bestI]!;
  }

  const order = orderIdx.map((i) => targets[i]!);
  let distance = pathLength(order, start);

  if (n <= 200) {
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < n - 1; i++) {
        for (let j = i + 1; j < n; j++) {
          const candidate = order.slice();
          const segment = candidate.slice(i, j + 1).reverse();
          candidate.splice(i, segment.length, ...segment);
          const d = pathLength(candidate, start);
          if (d < distance - 1e-9) {
            order.splice(0, order.length, ...candidate);
            distance = d;
            improved = true;
          }
        }
      }
    }
  }

  return { order, distance };
}

export function solveRoute(
  targets: Point[],
  start: Point = { r: 0, c: 0 },
): { order: Point[]; distance: number } {
  return targets.length <= 15 ? tspHeldKarp(targets, start) : tspHeuristic(targets, start);
}

export type RouteReport = {
  targets: number;
  smartDistance: number;
  naiveDistance: number;
  savedPct: number;
  order: Point[];
};

export function routeSavings(targets: Point[], matrix: Matrix): RouteReport {
  const targetSet = new Set(targets.map((t) => `${t.r},${t.c}`));
  const naiveOrder = rowMajorOrder(matrix).filter((cell) =>
    targetSet.has(`${cell.r},${cell.c}`),
  );
  const naiveDistance = pathLength(naiveOrder);

  let smart: { order: Point[]; distance: number };
  if (targets.length <= 500) {
    smart = solveRoute(targets);
  } else {
    const snake = snakeOrder(matrix).filter((cell) =>
      targetSet.has(`${cell.r},${cell.c}`),
    );
    smart = { order: snake, distance: pathLength(snake) };
  }

  const savedPct =
    naiveDistance > 0 ? Math.max(0, (naiveDistance - smart.distance) / naiveDistance) : 0;
  return {
    targets: targets.length,
    smartDistance: smart.distance,
    naiveDistance,
    savedPct,
    order: smart.order,
  };
}

export function cellToPoint(c: Cell): Point {
  return { r: c.r, c: c.c };
}