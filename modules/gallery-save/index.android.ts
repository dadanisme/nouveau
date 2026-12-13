import { requireNativeModule } from 'expo';

type GallerySaveModule = {
  saveImageAsync(fileUri: string, displayName: string): Promise<string>;
};

const GallerySave = requireNativeModule<GallerySaveModule>('GallerySave');

/**
 * Saves a local image file (`file://` URI) to the gallery under `Pictures/Nouveau` and resolves
 * with the new item's URI (`content://` on Android 10+). It uses MediaStore, so on Android 10+ it
 * needs no permission. On Android 9 and below the caller must hold WRITE_EXTERNAL_STORAGE first
 * (see `utils/gallery.ts`). Never reads the gallery.
 */
export function saveImageToGallery(fileUri: string, displayName: string): Promise<string> {
  return GallerySave.saveImageAsync(fileUri, displayName);
}
