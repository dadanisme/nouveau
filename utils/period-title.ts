/** A Material header action (icon button) is 48dp wide. */
const HEADER_ACTION_WIDTH_DP = 48;
/** Start inset plus the gap before the first action, in dp. */
const HEADER_TITLE_INSET_DP = 32;
/** Average glyph width of a 22sp Material title, in dp per character (digits are the widest). */
const TITLE_CHAR_WIDTH_DP = 11.5;

/**
 * Whether a header title of `label` would not fit beside `actionCount` header actions on a
 * window `windowWidth` dp wide at the system `fontScale`. A heuristic (the title is drawn by
 * the native header, so there is no measure), leaning toward "short" so the title is never cut.
 */
export function isHeaderTitleTight(
  label: string,
  {
    windowWidth,
    fontScale,
    actionCount,
  }: { windowWidth: number; fontScale: number; actionCount: number },
): boolean {
  const available = windowWidth - actionCount * HEADER_ACTION_WIDTH_DP - HEADER_TITLE_INSET_DP;
  return label.length * TITLE_CHAR_WIDTH_DP * fontScale > available;
}
