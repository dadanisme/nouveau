/**
 * Saves an image to the device gallery through MediaStore. Android only (`index.android.ts`);
 * iOS saves with `expo-media-library`, so this fallback is never called there and does not need
 * the native module.
 */
export async function saveImageToGallery(_fileUri: string, _displayName: string): Promise<string> {
  throw new Error('gallery-save is only available on Android');
}
