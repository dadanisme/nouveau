/**
 * Copies text with the async Clipboard API. Resolves to false when it is unavailable (an
 * insecure context, older browsers) or the browser refuses, so the caller can tell the person
 * to copy by hand. The text is never logged.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
