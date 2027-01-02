/**
 * Binary Plantation Matrix M[r][c]: rows × cols.
 * 1 = active plant, 0 = buffer / pest trap.
 * `inside[r][c] = false` marks cells outside the drawn field polygon (excluded).
 */

export type CellType = 0 | 1;

export type Cell = {
  r: number;
  c: number;
  type: CellType;
  pest: boolean;
};

export type Matrix = {
  rows: number;
  cols: number;
  data: CellType[][];
  pest: boolean[][];
  /** field mask — false = outside the polygon, excluded from all ops */
  inside: boolean[][];
};

function emptyBool(rows: number, cols: number, val: boolean): boolean[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => val));
}

/** Default: every 3rd column is a buffer; all cells inside. */
export function defaultMatrix(rows: number, cols: number): Matrix {
  const data: CellType[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: CellType[] = [];
    for (let c = 0; c < cols; c++) row.push(c % 3 === 2 ? 0 : 1);
    data.push(row);
  }
  return {
    rows,
    cols,
    data,
    pest: emptyBool(rows, cols, false),
    inside: emptyBool(rows, cols, true),
  };
}

/** Build from explicit rectangular 0/1 array. */
export function matrixFromArray(rows: CellType[][]): Matrix {
  const rCount = rows.length;
  if (rCount === 0) throw new Error("Matrix must be non-empty");
  const cCount = rows[0]!.length;
  if (cCount === 0) throw new Error("Matrix must have at least one column");
  for (let r = 0; r < rCount; r++) {
    const row = rows[r]!;
    if (row.length !== cCount) {
      throw new Error(`Row ${r} has ${row.length} cols, expected ${cCount}`);
    }
    for (let c = 0; c < cCount; c++) {
      const v = row[c];
      if (v !== 0 && v !== 1) throw new Error(`Invalid cell value ${String(v)} at [${r}][${c}]`);
    }
  }
  return {
    rows: rCount,
    cols: cCount,
    data: rows.map((row) => [...row]),
    pest: emptyBool(rCount, cCount, false),
    inside: emptyBool(rCount, cCount, true),
  };
}

/** Force a rectangular region to buffer (0) or plant (1). */
export function setRegion(
  m: Matrix,
  r0: number, c0: number, r1: number, c1: number,
  value: CellType,
): Matrix {
  const data = m.data.map((row) => [...row]);
  const pest = m.pest.map((row) => [...row]);
  for (let r = Math.max(0, r0); r <= Math.min(m.rows - 1, r1); r++) {
    for (let c = Math.max(0, c0); c <= Math.min(m.cols - 1, c1); c++) {
      data[r]![c] = value;
      pest[r]![c] = false;
    }
  }
  return { rows: m.rows, cols: m.cols, data, pest, inside: m.inside };
}

/** Designate rectangular region as pest traps: buffer (0) + pest=true. */
export function setPestZone(
  m: Matrix,
  r0: number, c0: number, r1: number, c1: number,
): Matrix {
  const data = m.data.map((row) => [...row]);
  const pest = m.pest.map((row) => [...row]);
  for (let r = Math.max(0, r0); r <= Math.min(m.rows - 1, r1); r++) {
    for (let c = Math.max(0, c0); c <= Math.min(m.cols - 1, c1); c++) {
      data[r]![c] = 0;
      pest[r]![c] = true;
    }
  }
  return { rows: m.rows, cols: m.cols, data, pest, inside: m.inside };
}

/** Apply a per-cell inside/outside mask (false = excluded). */
export function setMask(m: Matrix, inside: boolean[][]): Matrix {
  if (inside.length !== m.rows) throw new Error("mask rows mismatch");
  const mask = inside.map((row) => {
    if (row.length !== m.cols) throw new Error("mask cols mismatch");
    return [...row];
  });
  return { rows: m.rows, cols: m.cols, data: m.data, pest: m.pest, inside: mask };
}

export function isInside(m: Matrix, r: number, c: number): boolean {
  return m.inside[r]?.[c] === true;
}

export function getCell(m: Matrix, r: number, c: number): Cell {
  const v = m.data[r]?.[c];
  if (v === undefined) throw new Error(`Cell [${r},${c}] out of bounds for ${m.rows}×${m.cols}`);
  return { r, c, type: v, pest: m.pest[r]?.[c] ?? false };
}

export function plantCells(m: Matrix): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r < m.rows; r++)
    for (let c = 0; c < m.cols; c++)
      if (m.inside[r]![c] && m.data[r]![c] === 1) out.push({ r, c, type: 1, pest: false });
  return out;
}

export function bufferCells(m: Matrix): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r < m.rows; r++)
    for (let c = 0; c < m.cols; c++)
      if (m.inside[r]![c] && m.data[r]![c] === 0) out.push({ r, c, type: 0, pest: m.pest[r]![c]! });
  return out;
}

export function pestZoneCells(m: Matrix): Cell[] {
  return bufferCells(m).filter((c) => c.pest);
}

export function rowMajorOrder(m: Matrix): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r < m.rows; r++)
    for (let c = 0; c < m.cols; c++)
      if (m.inside[r]![c])
        out.push({ r, c, type: m.data[r]![c]!, pest: m.pest[r]![c] ?? false });
  return out;
}

export function snakeOrder(m: Matrix): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r < m.rows; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < m.cols; c++)
        if (m.inside[r]![c])
          out.push({ r, c, type: m.data[r]![c]!, pest: m.pest[r]![c] ?? false });
    } else {
      for (let c = m.cols - 1; c >= 0; c--)
        if (m.inside[r]![c])
          out.push({ r, c, type: m.data[r]![c]!, pest: m.pest[r]![c] ?? false });
    }
  }
  return out;
}