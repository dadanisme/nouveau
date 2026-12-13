import { getShareExtensionKey } from 'expo-share-intent';

export function redirectSystemPath({ path }: { path: string; initial: string }) {
  try {
    if (path.includes(`dataUrl=${getShareExtensionKey()}`)) {
      return '/shareintent';
    }
    return path;
  } catch {
    // The share extension key can't be read (native module missing): open Home instead of failing
    // the route, so a bad incoming URL never crashes the launch.
    return '/';
  }
}
