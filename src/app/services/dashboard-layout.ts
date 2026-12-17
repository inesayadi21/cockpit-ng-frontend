/** Placement des widgets sur la grille (porté du prototype). Colonnes et lignes commencent à 1. */
export interface GridBox {
  id: string;
  col: number;
  row: number;
  width: number;
  height: number;
}

const overlap = (a: GridBox, b: GridBox) =>
  a.col < b.col + b.width &&
  a.col + a.width > b.col &&
  a.row < b.row + b.height &&
  a.row + a.height > b.row;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(Math.round(Number(value)) || min, min), max);

export function clampBox<T extends GridBox>(box: T, columns: number): T {
  const width = clamp(box.width, 1, columns);
  return {
    ...box,
    width,
    height: clamp(box.height, 1, 100),
    col: clamp(box.col, 1, columns - width + 1),
    row: clamp(box.row, 1, 10_000),
  };
}

/** Première place libre, en partant de la position souhaitée puis en descendant. */
export function findFreePlace<T extends GridBox>(box: T, occupied: GridBox[], columns: number): T {
  const wanted = clampBox(box, columns);
  const maxCol = columns - wanted.width + 1;
  for (let row = wanted.row; ; row++) {
    for (const col of [wanted.col, ...Array.from({ length: maxCol }, (_, i) => i + 1)]) {
      const candidate = { ...wanted, col, row };
      if (!occupied.some((o) => overlap(candidate, o))) return candidate;
    }
  }
}

/**
 * Supprime les chevauchements. Le widget `editedId` garde sa place ;
 * les autres ne bougent que si leur case est prise.
 */
export function resolveCollisions<T extends GridBox>(
  boxes: T[],
  columns: number,
  editedId?: string,
): T[] {
  const placed = new Map<string, T>();
  const order = [...boxes].sort(
    (a, b) =>
      Number(b.id === editedId) - Number(a.id === editedId) || a.row - b.row || a.col - b.col,
  );
  for (const box of order) {
    placed.set(box.id, findFreePlace(box, [...placed.values()], columns));
  }
  return boxes.map((b) => placed.get(b.id)!);
}

/** Lignes de la grille où un bord du widget déplacé s'aligne sur celui d'un voisin. */
export function alignmentGuides(moving: GridBox, others: GridBox[]): { cols: number[]; rows: number[] } {
  const edges = (start: number, size: number) => [start, start + size];
  const common = (mine: number[], theirs: number[]) => mine.filter((x) => theirs.includes(x));
  return {
    cols: common(edges(moving.col, moving.width), others.flatMap((o) => edges(o.col, o.width))),
    rows: common(edges(moving.row, moving.height), others.flatMap((o) => edges(o.row, o.height))),
  };
}
