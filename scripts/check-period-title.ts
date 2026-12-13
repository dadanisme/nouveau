/**
 * Checks when the Android header swaps a month title for its short form (`isHeaderTitleTight`,
 * `utils/period-title.ts`): Transactions has four actions, so "December 2026" at 360dp and font
 * scale 1.3 must go short, while a wide window at the default scale keeps the full month.
 *
 * Run: bun scripts/check-period-title.ts (exits 1 on any failure).
 */
import { isHeaderTitleTight } from '../utils/period-title';

let failures = 0;

function eq(name: string, actual: unknown, expected: unknown) {
  if (actual !== expected) {
    failures += 1;
    console.error(`FAIL ${name}: got ${String(actual)}, want ${String(expected)}`);
  }
}

const four = { actionCount: 4 };
eq(
  '360dp x1.3 full',
  isHeaderTitleTight('December 2026', { ...four, windowWidth: 360, fontScale: 1.3 }),
  true,
);
eq(
  '360dp x1.3 short fits',
  isHeaderTitleTight('Dec 2026', { ...four, windowWidth: 360, fontScale: 1.3 }),
  false,
);
eq(
  '360dp x1.3 short id fits',
  isHeaderTitleTight('Des 2026', { ...four, windowWidth: 360, fontScale: 1.3 }),
  false,
);
eq(
  '411dp x1.0 full fits',
  isHeaderTitleTight('September 2026', { ...four, windowWidth: 411, fontScale: 1 }),
  false,
);
eq(
  '600dp x1.3 full fits',
  isHeaderTitleTight('September 2026', { ...four, windowWidth: 600, fontScale: 1.3 }),
  false,
);
eq(
  '360dp x1.3 three actions',
  isHeaderTitleTight('December 2026', { actionCount: 3, windowWidth: 360, fontScale: 1.3 }),
  true,
);

if (failures > 0) process.exit(1);
console.log('check-period-title: ok');
