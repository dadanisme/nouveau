/**
 * Checks the Android closed-testing build setup that must survive `expo prebuild --clean`:
 * - `app.json` registers `plugins/with-android-release-signing`, sets `android.versionCode`, and
 *   blocks `SYSTEM_ALERT_WINDOW` (no `READ_MEDIA_VIDEO`/`AUDIO` or `ACCESS_MEDIA_LOCATION` via the
 *   `expo-media-library` plugin options);
 * - `eas.json` builds an AAB for `production` and an APK for `preview`;
 * - the plugin block is idempotent, reads credentials from env / `keystore.properties` only, and
 *   never contains a secret value;
 * - `.gitignore` covers keystores and signing credentials;
 * - when a generated `android/` exists (gitignored, so absent in CI), `app/build.gradle` carries the
 *   signing block exactly once and the main manifest has the `tools:node="remove"` entries.
 *
 * Run: bun scripts/check-android-release-signing.ts (exits 1 on any failure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import appJson from '../app.json';
import easJson from '../eas.json';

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

const { expo } = appJson;
const plugins = expo.plugins ?? [];
check(
  'app.json registers ./plugins/with-android-release-signing',
  plugins.some((plugin) => plugin === './plugins/with-android-release-signing'),
);
check('app.json sets android.versionCode', Number.isInteger(expo.android.versionCode));
check(
  'app.json blocks SYSTEM_ALERT_WINDOW',
  expo.android.blockedPermissions?.includes('android.permission.SYSTEM_ALERT_WINDOW') === true,
);
const mediaLibrary = plugins.find(
  (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-media-library',
);
const mediaOptions = (Array.isArray(mediaLibrary) ? mediaLibrary[1] : {}) as Record<
  string,
  unknown
>;
check(
  'expo-media-library does not request media location',
  mediaOptions.isAccessMediaLocationEnabled === false,
);
check(
  'expo-media-library requests no granular permission (saves only; see check-android-permissions)',
  JSON.stringify(mediaOptions.granularPermissions) === JSON.stringify([]),
);

check(
  'eas.json production builds an app-bundle',
  easJson.build.production.android?.buildType === 'app-bundle',
);
check('eas.json preview builds an apk', easJson.build.preview.android?.buildType === 'apk');
check(
  'eas.json submit.production has no service account path',
  !JSON.stringify(easJson.submit).includes('serviceAccount'),
);

const require = createRequire(import.meta.url);
const plugin = require('../plugins/with-android-release-signing.js') as {
  applySigningBlock: (contents: string) => string;
  MARKER: string;
};
const template =
  'android {\n    buildTypes {\n        release {\n            signingConfig signingConfigs.debug\n        }\n    }\n}\n';
const once = plugin.applySigningBlock(template);
const twice = plugin.applySigningBlock(once);
const count = (text: string) => text.split(plugin.MARKER).length - 1;
check('plugin adds the block once', count(once) === 1);
check('plugin is idempotent', twice === once && count(twice) === 1);
check('plugin keeps the original content', once.startsWith(template.trimEnd()));
check(
  'plugin reads the four NOUVEAU_UPLOAD_* env vars',
  ['STORE_FILE', 'STORE_PASSWORD', 'KEY_ALIAS', 'KEY_PASSWORD'].every((name) =>
    once.includes(`NOUVEAU_UPLOAD_${name}`),
  ),
);
check('plugin reads keystore.properties', once.includes('keystore.properties'));
check(
  'plugin warns that the debug-signed build must not go to Play',
  /DEBUG key/.test(once) && /Do NOT upload/.test(once),
);
check('plugin hard-codes no password', !/(storePassword|keyPassword)\s+['"]/.test(once));

const gitignore = read('.gitignore')
  .split('\n')
  .map((line) => line.trim());
for (const entry of [
  '*.keystore',
  '*.jks',
  'keystore.properties',
  '.playwright-mcp/',
  '/android',
  '/ios',
]) {
  check(`.gitignore has ${entry}`, gitignore.includes(entry));
}

const gradlePath = path.join(root, 'android', 'app', 'build.gradle');
if (fs.existsSync(gradlePath)) {
  check(
    'generated build.gradle carries the signing block exactly once',
    count(read('android', 'app', 'build.gradle')) === 1,
  );
  const manifest = read('android', 'app', 'src', 'main', 'AndroidManifest.xml');
  check(
    'generated manifest removes SYSTEM_ALERT_WINDOW',
    /SYSTEM_ALERT_WINDOW"[^>]*tools:node="remove"/.test(manifest),
  );
  for (const blocked of ['READ_MEDIA_VIDEO', 'READ_MEDIA_AUDIO', 'ACCESS_MEDIA_LOCATION']) {
    check(`generated manifest does not declare ${blocked}`, !manifest.includes(blocked));
  }
} else {
  check(
    'generated android/ absent: build.gradle checks skipped (run expo prebuild -p android)',
    true,
  );
}

console.log(`${passes} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
