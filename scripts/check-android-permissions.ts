/**
 * Guards the Android Play "Photo and Video Permissions" fix (data-safety CHECK C12): the release
 * manifest must not request READ_MEDIA_IMAGES, READ_MEDIA_VISUAL_USER_SELECTED or
 * READ_EXTERNAL_STORAGE, because the app only SAVES receipt photos to the gallery.
 *
 * Static checks (always run):
 * - `app.json` blocks the three read permissions, asks `expo-media-library` for no granular
 *   permission, and registers the plugin that caps WRITE_EXTERNAL_STORAGE at API 28;
 * - `modules/gallery-save` is an Android-only local Expo module (MediaStore, no read permission),
 *   reached only through the Android branch of `utils/gallery.ts` and a platform file, so iOS never
 *   requires it, and iOS keeps the `expo-media-library` add-only flow and its Info.plist strings.
 *
 * Build checks (when a generated `android/` exists; it is gitignored, so absent in CI): the source
 * manifest removes the read permissions and every merged manifest found under
 * `android/app/build/intermediates/merged_manifest*` for the release variant has none of them.
 * With no build on disk that part is skipped with a notice.
 *
 * It also guards data-safety CHECK C16: Android Auto Backup is off (`android.allowBackup: false`),
 * so `guest.db` and the Supabase session in SQLite localStorage never leave the device. The
 * generated source manifest and the merged release manifest must say `android:allowBackup="false"`
 * and carry no `android:fullBackupContent` / `android:dataExtractionRules`.
 *
 * Run: bun scripts/check-android-permissions.ts (exits 1 on any failure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import appJson from '../app.json';

let passes = 0;
let failures = 0;

function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    passes += 1;
  } else {
    failures += 1;
    console.error(`FAIL ${name}${detail ? `: ${detail}` : ''}`);
  }
}

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (...parts: string[]) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const stripComments = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const READ_PERMISSIONS = [
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
  'android.permission.READ_EXTERNAL_STORAGE',
];

const { expo } = appJson;
const plugins = expo.plugins ?? [];

// app.json
for (const permission of READ_PERMISSIONS) {
  check(
    `app.json blocks ${permission}`,
    (expo.android.blockedPermissions ?? []).includes(permission),
  );
}
const mediaLibrary = plugins.find(
  (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-media-library',
);
const mediaOptions = (Array.isArray(mediaLibrary) ? mediaLibrary[1] : {}) as Record<
  string,
  unknown
>;
check(
  'expo-media-library asks for no granular (READ_MEDIA_*) permission',
  Array.isArray(mediaOptions.granularPermissions) && mediaOptions.granularPermissions.length === 0,
  JSON.stringify(mediaOptions.granularPermissions),
);
check(
  'app.json registers ./plugins/with-android-write-storage-max-sdk',
  plugins.includes('./plugins/with-android-write-storage-max-sdk'),
);
check(
  'app.json sets android.allowBackup to false (no Google Auto Backup)',
  (expo.android as { allowBackup?: boolean }).allowBackup === false,
  String((expo.android as { allowBackup?: boolean }).allowBackup),
);
const iosInfoPlist = expo.ios.infoPlist as Record<string, unknown>;
check(
  'iOS keeps NSPhotoLibraryAddUsageDescription',
  typeof iosInfoPlist.NSPhotoLibraryAddUsageDescription === 'string',
);
check(
  'iOS keeps NSPhotoLibraryUsageDescription',
  typeof iosInfoPlist.NSPhotoLibraryUsageDescription === 'string',
);
check(
  'expo-media-library plugin is registered for iOS',
  mediaLibrary !== undefined && typeof mediaOptions.savePhotosPermission === 'string',
);

// WRITE_EXTERNAL_STORAGE cap plugin
const require = createRequire(import.meta.url);
const writePlugin = require('../plugins/with-android-write-storage-max-sdk.js') as {
  applyWriteStorageMaxSdk: (manifest: unknown) => {
    manifest: { 'uses-permission': { $: Record<string, string> }[] };
  };
  WRITE_EXTERNAL_STORAGE: string;
  MAX_SDK: string;
};
const template = () => ({
  manifest: {
    $: {},
    'uses-permission': [
      { $: { 'android:name': writePlugin.WRITE_EXTERNAL_STORAGE, 'android:maxSdkVersion': '32' } },
    ],
  },
});
const capped = writePlugin.applyWriteStorageMaxSdk(template());
const cappedTwice = writePlugin.applyWriteStorageMaxSdk(JSON.parse(JSON.stringify(capped)));
const writeEntries = (m: typeof capped) =>
  m.manifest['uses-permission'].filter(
    (p) => p.$['android:name'] === writePlugin.WRITE_EXTERNAL_STORAGE,
  );
check('write-storage plugin caps WRITE_EXTERNAL_STORAGE at API 28', writePlugin.MAX_SDK === '28');
check(
  'write-storage plugin sets maxSdkVersion 28 with tools:replace',
  writeEntries(capped).length === 1 &&
    writeEntries(capped)[0].$['android:maxSdkVersion'] === '28' &&
    writeEntries(capped)[0].$['tools:replace'] === 'android:maxSdkVersion',
);
check('write-storage plugin is idempotent', JSON.stringify(capped) === JSON.stringify(cappedTwice));
const added = writePlugin.applyWriteStorageMaxSdk({ manifest: { $: {} } });
check(
  'write-storage plugin adds the permission when missing',
  writeEntries(added).length === 1 && writeEntries(added)[0].$['android:maxSdkVersion'] === '28',
);

// gallery-save module: Android only
const moduleConfig = JSON.parse(read('modules', 'gallery-save', 'expo-module.config.json')) as {
  platforms: string[];
  android?: { modules?: string[] };
  apple?: unknown;
};
check(
  'gallery-save is an Android-only module',
  JSON.stringify(moduleConfig.platforms) === JSON.stringify(['android']) &&
    moduleConfig.apple === undefined,
);
check(
  'gallery-save registers its Kotlin module',
  moduleConfig.android?.modules?.includes('expo.modules.gallerysave.GallerySaveModule') === true,
);
const kotlin = read(
  'modules',
  'gallery-save',
  'android',
  'src',
  'main',
  'java',
  'expo',
  'modules',
  'gallerysave',
  'GallerySaveModule.kt',
);
check(
  'gallery-save inserts through MediaStore.Images.Media.EXTERNAL_CONTENT_URI',
  kotlin.includes('MediaStore.Images.Media.EXTERNAL_CONTENT_URI'),
);
check(
  'gallery-save uses RELATIVE_PATH and IS_PENDING',
  kotlin.includes('RELATIVE_PATH') && kotlin.includes('IS_PENDING'),
);
check(
  'gallery-save Kotlin names no READ_* permission',
  !/READ_MEDIA|READ_EXTERNAL_STORAGE/.test(stripComments(kotlin)),
);
const moduleManifest = read(
  'modules',
  'gallery-save',
  'android',
  'src',
  'main',
  'AndroidManifest.xml',
);
check('gallery-save manifest declares no permission', !moduleManifest.includes('uses-permission'));
check(
  'gallery-save native module is required only in index.android.ts',
  read('modules', 'gallery-save', 'index.android.ts').includes('requireNativeModule') &&
    !read('modules', 'gallery-save', 'index.ts').includes('requireNativeModule'),
);

// JS wiring: iOS flow unchanged, Android goes through the module
const gallery = read('utils', 'gallery.ts');
check(
  'utils/gallery keeps the iOS add-only request (writeOnly + photo)',
  /Platform\.OS === 'ios'[\s\S]*requestPermissionsAsync\(true, \['photo'\]\)/.test(gallery),
);
check(
  'utils/gallery saves with expo-media-library on iOS',
  /MediaLibrary\.saveToLibraryAsync\(fileUri\)/.test(gallery),
);
check(
  'utils/gallery uses the gallery-save module only on Android',
  /Platform\.OS === 'android'[\s\S]*saveImageToGallery\(/.test(gallery),
);
check(
  'utils/gallery asks for WRITE_EXTERNAL_STORAGE only below API 29',
  /Number\(Platform\.Version\) < 29[\s\S]*PermissionsAndroid\.PERMISSIONS\.WRITE_EXTERNAL_STORAGE/.test(
    gallery,
  ),
);
check(
  'utils/gallery never requests a read permission',
  !/READ_MEDIA|READ_EXTERNAL_STORAGE|READ_VISUAL/.test(stripComments(gallery)),
);
const hook = read('hooks', 'use-proof-download.ts');
check(
  'use-proof-download goes through utils/gallery, not expo-media-library',
  hook.includes("from '@/utils/gallery'") && !hook.includes('expo-media-library'),
);

const applicationTag = (manifest: string) => /<application\b[^>]*>/.exec(manifest)?.[0] ?? '';
function checkBackupOff(label: string, manifest: string) {
  const application = applicationTag(manifest);
  check(`${label} has an <application> element`, application !== '');
  check(
    `${label} sets android:allowBackup="false"`,
    /android:allowBackup="false"/.test(application),
    (/android:allowBackup="[^"]*"/.exec(application)?.[0] ?? 'attribute missing') +
      ' (guest.db and the session must not be backed up)',
  );
  check(
    `${label} has no android:fullBackupContent`,
    !/android:fullBackupContent=/.test(application),
  );
  check(
    `${label} has no android:dataExtractionRules`,
    !/android:dataExtractionRules=/.test(application),
  );
}

// Generated android/ and builds (gitignored, so absent in CI)
const androidDir = path.join(root, 'android');
const sourceManifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(sourceManifestPath)) {
  const source = fs.readFileSync(sourceManifestPath, 'utf8');
  for (const permission of READ_PERMISSIONS) {
    check(
      `generated source manifest removes ${permission}`,
      new RegExp(`"${permission}"[^>]*tools:node="remove"`).test(source),
    );
  }
  check(
    'generated source manifest caps WRITE_EXTERNAL_STORAGE at 28',
    /WRITE_EXTERNAL_STORAGE"[^>]*android:maxSdkVersion="28"/.test(source),
  );
  checkBackupOff('generated source manifest', source);
} else {
  console.log(
    'NOTICE android/ absent: generated source manifest checks skipped (run expo prebuild)',
  );
}

function findMergedReleaseManifests(dir: string): string[] {
  const intermediates = path.join(dir, 'app', 'build', 'intermediates');
  if (!fs.existsSync(intermediates)) return [];
  const found: string[] = [];
  const walk = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'AndroidManifest.xml') found.push(full);
    }
  };
  for (const top of fs.readdirSync(intermediates)) {
    if (top.startsWith('merged_manifest')) walk(path.join(intermediates, top));
  }
  return found.filter((file) => /[\\/]release/i.test(path.relative(intermediates, file)));
}

const merged = findMergedReleaseManifests(androidDir);
if (merged.length === 0) {
  console.log(
    'NOTICE no merged release manifest on disk: skipped (run ./gradlew :app:processReleaseMainManifest)',
  );
}
for (const file of merged) {
  const manifest = fs.readFileSync(file, 'utf8');
  const label = path.relative(root, file);
  for (const permission of READ_PERMISSIONS) {
    check(
      `merged release manifest has no ${permission} (${label})`,
      !manifest.includes(`"${permission}"`),
    );
  }
  check(
    `merged release manifest caps WRITE_EXTERNAL_STORAGE at 28 (${label})`,
    /WRITE_EXTERNAL_STORAGE"\s+android:maxSdkVersion="28"/.test(manifest),
  );
  checkBackupOff(`merged release manifest (${label})`, manifest);
}

console.log(`${passes} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
