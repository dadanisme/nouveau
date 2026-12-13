const { withAndroidManifest } = require('expo/config-plugins');

const WRITE_EXTERNAL_STORAGE = 'android.permission.WRITE_EXTERNAL_STORAGE';
const MAX_SDK = '28';

/**
 * Saving a receipt photo to the gallery needs `WRITE_EXTERNAL_STORAGE` only on Android 9 (API 28)
 * and below: from Android 10 `modules/gallery-save` writes through MediaStore with no permission.
 * The Expo template, `expo-file-system` and `expo-media-library` all declare it up to API 32, so
 * this caps it at 28 in the app manifest (`tools:replace` wins over the library manifests).
 * Idempotent; the read permissions are removed through `android.blockedPermissions` in app.json.
 */
function applyWriteStorageMaxSdk(manifest) {
  const root = manifest.manifest;
  root.$ = { ...root.$, 'xmlns:tools': 'http://schemas.android.com/tools' };
  const permissions = root['uses-permission'] ?? [];
  let entry = permissions.find((item) => item.$?.['android:name'] === WRITE_EXTERNAL_STORAGE);
  if (!entry) {
    entry = { $: { 'android:name': WRITE_EXTERNAL_STORAGE } };
    permissions.push(entry);
  }
  entry.$['android:maxSdkVersion'] = MAX_SDK;
  entry.$['tools:replace'] = 'android:maxSdkVersion';
  root['uses-permission'] = permissions;
  return manifest;
}

function withAndroidWriteStorageMaxSdk(config) {
  return withAndroidManifest(config, (config) => {
    config.modResults = applyWriteStorageMaxSdk(config.modResults);
    return config;
  });
}

module.exports = withAndroidWriteStorageMaxSdk;
module.exports.applyWriteStorageMaxSdk = applyWriteStorageMaxSdk;
module.exports.WRITE_EXTERNAL_STORAGE = WRITE_EXTERNAL_STORAGE;
module.exports.MAX_SDK = MAX_SDK;
