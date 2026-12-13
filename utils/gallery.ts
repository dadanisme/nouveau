import { PermissionsAndroid, Platform } from 'react-native';
import * as MediaLibrary from 'expo-media-library/legacy';

import { saveImageToGallery } from '@/modules/gallery-save';

/**
 * Asks for what saving to the gallery needs, and resolves whether saving may go ahead.
 *
 * - iOS: add-only photo access (`writeOnly`), as before.
 * - Android 10+ (API 29+): nothing to ask. `modules/gallery-save` saves through MediaStore, so the
 *   app declares no READ_MEDIA_* / READ_EXTERNAL_STORAGE permission.
 * - Android 9 and below: the runtime WRITE_EXTERNAL_STORAGE request (declared with
 *   `maxSdkVersion="28"` by `plugins/with-android-write-storage-max-sdk.js`).
 */
export async function requestGallerySavePermission(): Promise<boolean> {
  if (Platform.OS === 'ios') {
    const { status } = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
    return status === 'granted';
  }
  if (Platform.OS === 'android' && Number(Platform.Version) < 29) {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  return true;
}

/** Saves a local image file to the photo library (iOS) or `Pictures/Nouveau` (Android). */
export async function saveImageFileToGallery(fileUri: string, displayName: string): Promise<void> {
  if (Platform.OS === 'android') {
    await saveImageToGallery(fileUri, displayName);
    return;
  }
  await MediaLibrary.saveToLibraryAsync(fileUri);
}
