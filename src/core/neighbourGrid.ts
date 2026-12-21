/**
 * A uniform grid over the World for finding the Boids near a point without testing every pair.
 * Cells are at least `cellSize` wide, so a lookup within that reach visits only a point's own cell
 * and the eight around it; a longer reach visits a wider block. Its buffers are reused across
 * ticks to keep the hot path allocation-free.
 */
export interface NeighbourGrid {
  /** Files the first `count` Boids into cells by position. Call once per tick before lookups. */
  rebuild(xs: Float64Array, ys: Float64Array, count: number): void;
  /**
   * Writes the index of every Boid in the cells within `reach` of (x, y) to the start of `found`
   * and returns how many there are. With `wraparound`, cells wrap across the World edges. It may
   * include Boids beyond `reach`; the caller does the exact distance test.
   */
  collectNear(x: number, y: number, reach: number, wraparound: boolean): number;
  /** The Boid indices from the latest `collectNear`, valid until the next call. */
  readonly found: Int32Array;
}

export function createNeighbourGrid(
  width: number,
  height: number,
  cellSize: number,
): NeighbourGrid {
  const columns = Math.max(1, Math.floor(width / cellSize));
  const rows = Math.max(1, Math.floor(height / cellSize));
  const cellWidth = width / columns;
  const cellHeight = height / rows;
  const cellCount = columns * rows;
  // cellStart[c] .. cellStart[c + 1] indexes into `members` for the Boids in cell c.
  const cellStart = new Int32Array(cellCount + 1);
  const cellFill = new Int32Array(cellCount);
  let cellOf = new Int32Array(0);
  let members = new Int32Array(0);
  let found = new Int32Array(0);
  // Scratch lists of the columns and rows to visit, so lookups allocate nothing.
  const nearColumns = new Int32Array(columns);
  const nearRows = new Int32Array(rows);

  function columnOf(x: number): number {
    return Math.min(columns - 1, Math.max(0, Math.floor(x / cellWidth)));
  }

  function rowOf(y: number): number {
    return Math.min(rows - 1, Math.max(0, Math.floor(y / cellHeight)));
  }

  /** Fills `into` with the cells within `span` of `centre`, returning how many there are. */
  function near(
    centre: number,
    span: number,
    size: number,
    into: Int32Array,
    wraps: boolean,
  ): number {
    // When the span covers every cell, listing each once avoids double visits across a wrap.
    if (size <= 2 * span + 1) {
      for (let i = 0; i < size; i++) into[i] = i;
      return size;
    }
    let n = 0;
    for (let offset = -span; offset <= span; offset++) {
      let cell = centre + offset;
      if (cell < 0 || cell >= size) {
        if (!wraps) continue;
        cell = (cell + size) % size;
      }
      into[n++] = cell;
    }
    return n;
  }

  return {
    rebuild(xs, ys, count) {
      if (cellOf.length < xs.length) {
        cellOf = new Int32Array(xs.length);
        members = new Int32Array(xs.length);
        found = new Int32Array(xs.length);
      }
      cellStart.fill(0);
      for (let i = 0; i < count; i++) {
        const cell = rowOf(ys[i] ?? 0) * columns + columnOf(xs[i] ?? 0);
        cellOf[i] = cell;
        cellStart[cell + 1] = (cellStart[cell + 1] ?? 0) + 1;
      }
      for (let c = 0; c < cellCount; c++) {
        cellStart[c + 1] = (cellStart[c + 1] ?? 0) + (cellStart[c] ?? 0);
      }
      cellFill.fill(0);
      for (let i = 0; i < count; i++) {
        const cell = cellOf[i] ?? 0;
        members[(cellStart[cell] ?? 0) + (cellFill[cell] ?? 0)] = i;
        cellFill[cell] = (cellFill[cell] ?? 0) + 1;
      }
    },

    get found() {
      return found;
    },

    collectNear(x, y, reach, wraparound) {
      let count = 0;
      const columnSpan = Math.max(1, Math.ceil(reach / cellWidth));
      const rowSpan = Math.max(1, Math.ceil(reach / cellHeight));
      const columnCount = near(columnOf(x), columnSpan, columns, nearColumns, wraparound);
      const rowCount = near(rowOf(y), rowSpan, rows, nearRows, wraparound);
      for (let r = 0; r < rowCount; r++) {
        const rowBase = (nearRows[r] ?? 0) * columns;
        for (let c = 0; c < columnCount; c++) {
          const cell = rowBase + (nearColumns[c] ?? 0);
          const end = cellStart[cell + 1] ?? 0;
          for (let m = cellStart[cell] ?? 0; m < end; m++) found[count++] = members[m] ?? 0;
        }
      }
      return count;
    },
  };
}
