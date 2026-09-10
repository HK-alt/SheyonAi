/** Minimum readable cell width for 1–3 column study tables. */
export const TABLE_COMPACT_MIN_CELL = 108;
/** Minimum readable cell width when a table has 4+ columns. */
export const TABLE_WIDE_MIN_CELL = 136;

export type TableColumnLayout = {
  cellWidth: number;
  tableWidth: number;
  scrollable: boolean;
  /** True only before the container is measured — flex is unsafe inside horizontal ScrollView. */
  useFlex: boolean;
};

/**
 * Native tables cannot use flexGrow inside an unbounded horizontal ScrollView
 * (Yoga collapses or blanks following content). Once the bubble width is known,
 * every column gets the same explicit width so header and body stay aligned.
 */
export function tableColumnLayout(
  columnCount: number,
  containerWidth: number,
): TableColumnLayout {
  const count = Math.max(1, columnCount);
  const minCell = count <= 3 ? TABLE_COMPACT_MIN_CELL : TABLE_WIDE_MIN_CELL;
  const minTableWidth = minCell * count;
  const available = Math.max(0, Math.floor(containerWidth));

  if (available <= 0) {
    return {
      cellWidth: minCell,
      tableWidth: minTableWidth,
      scrollable: false,
      useFlex: true,
    };
  }

  if (available >= minTableWidth) {
    const cellWidth = Math.floor(available / count);
    return {
      cellWidth,
      tableWidth: cellWidth * count,
      scrollable: false,
      useFlex: false,
    };
  }

  return {
    cellWidth: minCell,
    tableWidth: minTableWidth,
    scrollable: true,
    useFlex: false,
  };
}
