/**
 * Checks which way each account re-authenticates to delete itself (`utils/account-deletion.ts`),
 * for every provider combination on iOS and Android:
 * - iOS: an Apple-linked account signs in with Apple again, others with their own method;
 * - Android: Sign in with Apple isn't offered, so an Apple-linked account confirms with a method
 *   it has (password when an email identity is linked and the session is a password one, else
 *   Google when linked, else password), never one it lacks; Apple-only is `unsupported` (no loop
 *   through an unlinked Google account), and Apple's tokens aren't revoked there;
 * - the strings the unsupported and not-revoked states show, in en, id and Android sentence case.
 *
 * Run: bun scripts/check-account-deletion.ts (exits 1 on any failure).
 */
import { androidOverrides } from '../locales/android';
import en from '../locales/en';
import id from '../locales/id';
import {
  isAppleRevokeSkipped,
  resolveReauthProvider,
  type DeviceReauth,
  type ReauthProvider,
} from '../utils/reauth-provider';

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

function expectReauth(name: string, actual: DeviceReauth, expected: DeviceReauth) {
  check(name, actual === expected, `got ${actual}, want ${expected}`);
}

// The server says `apple` when an Apple identity is linked, else the session's own provider.
const serverProvider = (linked: string[], sessionIsPassword: boolean): ReauthProvider =>
  linked.includes('apple')
    ? 'apple'
    : sessionIsPassword
      ? 'email'
      : linked.includes('google')
        ? 'google'
        : 'email';

type Case = {
  name: string;
  linked: string[];
  methods: string[];
  ios: DeviceReauth;
  android: DeviceReauth;
};
const CASES: Case[] = [
  {
    name: 'apple only',
    linked: ['apple'],
    methods: ['oauth'],
    ios: 'apple',
    android: 'unsupported',
  },
  {
    name: 'apple + email, password session',
    linked: ['apple', 'email'],
    methods: ['password'],
    ios: 'apple',
    android: 'email',
  },
  {
    name: 'apple + email, recovery session',
    linked: ['apple', 'email'],
    methods: ['recovery'],
    ios: 'apple',
    android: 'email',
  },
  {
    name: 'apple + google, google session',
    linked: ['apple', 'google'],
    methods: ['oauth'],
    ios: 'apple',
    android: 'google',
  },
  {
    name: 'apple + email + google, password session',
    linked: ['apple', 'email', 'google'],
    methods: ['password'],
    ios: 'apple',
    android: 'email',
  },
  {
    name: 'apple + email + google, google session',
    linked: ['apple', 'email', 'google'],
    methods: ['oauth'],
    ios: 'apple',
    android: 'google',
  },
  { name: 'email only', linked: ['email'], methods: ['password'], ios: 'email', android: 'email' },
  { name: 'google only', linked: ['google'], methods: ['oauth'], ios: 'google', android: 'google' },
];

for (const c of CASES) {
  const server = serverProvider(c.linked, c.methods.includes('password'));
  expectReauth(`iOS: ${c.name}`, resolveReauthProvider(server, 'ios', c.methods, c.linked), c.ios);
  expectReauth(
    `Android: ${c.name}`,
    resolveReauthProvider(server, 'android', c.methods, c.linked),
    c.android,
  );
  // Never a method the account doesn't have: Google needs a Google identity, the password an email one.
  const android = resolveReauthProvider(server, 'android', c.methods, c.linked);
  check(
    `Android never asks for an unlinked method: ${c.name}`,
    android === 'unsupported' || c.linked.includes(android),
  );
}

// Apple's tokens are revoked only where the Apple sheet runs (iOS).
check('revoke skipped: apple on android', isAppleRevokeSkipped('apple', 'android'));
check('revoke not skipped: apple on ios', !isAppleRevokeSkipped('apple', 'ios'));
check('revoke not skipped: email on android', !isAppleRevokeSkipped('email', 'android'));
check('revoke not skipped: google on android', !isAppleRevokeSkipped('google', 'android'));

// The strings: present in both locales, `help` also in Android sentence case.
for (const [locale, strings] of Object.entries({ en, id })) {
  const d = strings.deleteAccount as Record<string, unknown>;
  for (const key of ['appleOnlyAndroid', 'appleNotRevoked', 'help']) {
    check(
      `${locale} deleteAccount.${key}`,
      typeof d[key] === 'string' && (d[key] as string).trim().length > 0,
    );
  }
  const android = (androidOverrides[locale as 'en' | 'id'].deleteAccount ?? {}) as Record<
    string,
    string
  >;
  check(`${locale} Android deleteAccount.help`, !!android.help?.trim());
  const words = (android.help ?? '').split(/\s+/).slice(1);
  check(
    `${locale} Android help is sentence case`,
    words.every((w) => w[0] === w[0]?.toLowerCase()),
    android.help,
  );
}

console.log(`${passes} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
