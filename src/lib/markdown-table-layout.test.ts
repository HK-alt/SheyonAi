import assert from 'node:assert/strict';

import { preprocessMarkdown } from './markdown-cleanup.ts';
import { createMarkdownItWithMath } from './markdown-math.ts';
import {
  TABLE_COMPACT_MIN_CELL,
  TABLE_WIDE_MIN_CELL,
  tableColumnLayout,
} from './markdown-table-layout.ts';

function expectEqual<T>(actual: T, expected: T, label: string) {
  assert.deepEqual(actual, expected, label);
}

expectEqual(
  tableColumnLayout(3, 0),
  {
    cellWidth: TABLE_COMPACT_MIN_CELL,
    tableWidth: TABLE_COMPACT_MIN_CELL * 3,
    scrollable: false,
    useFlex: true,
  },
  'unmeasured container uses flex until onLayout',
);

expectEqual(
  tableColumnLayout(2, 360),
  {
    cellWidth: 180,
    tableWidth: 360,
    scrollable: false,
    useFlex: false,
  },
  '2-column table stretches to full width with equal columns',
);

expectEqual(
  tableColumnLayout(3, 327),
  {
    cellWidth: 109,
    tableWidth: 327,
    scrollable: false,
    useFlex: false,
  },
  '3-column table divides remaining pixels evenly without scrolling',
);

const fourCol = tableColumnLayout(4, 360);
assert.equal(fourCol.scrollable, true, '4 columns on a narrow bubble must scroll horizontally');
assert.equal(fourCol.useFlex, false, 'scrolling tables never use flexGrow');
assert.equal(fourCol.cellWidth, TABLE_WIDE_MIN_CELL, 'wide tables keep a readable min cell width');
assert.equal(fourCol.tableWidth, TABLE_WIDE_MIN_CELL * 4, 'scrolled table width is min cell times columns');

const md = createMarkdownItWithMath();

function tokenTypes(source: string): string[] {
  return md.parse(source, {}).map((token) => token.type);
}

const afterList = preprocessMarkdown(`- **Process:** This is a carbon-fixation cycle with three main phases:

| Phase | Role |
| --- | --- |
| Carbon fixation | CO2 + RuBP |
| Reduction | 3-PGA to G3P |
`);

assert.ok(
  tokenTypes(afterList).includes('table_open'),
  'preprocess keeps a markdown table that follows a bullet list',
);
assert.ok(
  tokenTypes(afterList).includes('list_item_open'),
  'preprocess keeps the bullet list before the table',
);

const nestedTable = preprocessMarkdown(`- **Process:** three phases:

  | Phase | Role |
  | --- | --- |
  | Fixation | CO2 |
`);

assert.ok(
  tokenTypes(nestedTable).includes('table_open'),
  'indented table nested under a list item still parses as a table',
);

console.log('markdown-table-layout tests passed');
