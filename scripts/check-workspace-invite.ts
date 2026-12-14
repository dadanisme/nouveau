/**
 * Guards the workspace invite flow on iOS/Android:
 * - `workspace.inviteShareHint` (`id` and `en`) tells the owner what really happens: the invitee
 *   signs in with that email, then accepts under Settings > Workspaces > Invitations. It never
 *   mentions a token or pasting something on an accept screen, because the phone app has no such
 *   screen (pasting a token or link exists on web only);
 * - the invite sheet and its hook never show, copy or clipboard the raw invite token;
 * - `hooks/use-workspace-invites.ts` still creates and accepts invites through the two RPCs;
 * - `supabase/migrations/20261214010000_document_workspace_invite_rpcs.sql` documents both RPCs
 *   (owner-only create, email-matched accept) and makes no network call: no `pg_net`/`http`/
 *   `pg_cron`/`dblink`, no `CREATE EXTENSION`, no trigger, no `NOTIFY`. Invites send no email.
 *
 * Run: bun scripts/check-workspace-invite.ts (exits 1 on any failure).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../locales/en';
import id from '../locales/id';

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
  code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^\s*--.*$/gm, '');

// --- Post-send hint (id + en) ---------------------------------------------------------------
const hints = {
  id: {
    text: id.workspace.inviteShareHint,
    path: /Pengaturan\s*>\s*Workspace\s*>\s*Undangan/,
    accept: /Terima/,
  },
  en: {
    text: en.workspace.inviteShareHint,
    path: /Settings\s*>\s*Workspaces\s*>\s*Invitations/,
    accept: /Accept/,
  },
};
for (const [lang, { text, path: navPath, accept }] of Object.entries(hints)) {
  check(`${lang} inviteShareHint is set`, typeof text === 'string' && text.trim().length > 0);
  check(`${lang} inviteShareHint names the phone route`, navPath.test(text), text);
  check(`${lang} inviteShareHint names the accept action`, accept.test(text), text);
  check(`${lang} inviteShareHint mentions the web app`, /app\.nouveau\.my\.id/.test(text), text);
  check(`${lang} inviteShareHint does not mention a token`, !/token/i.test(text), text);
  check(
    `${lang} inviteShareHint does not say to paste on an accept screen`,
    !/tempel|paste|layar terima|accept screen/i.test(text),
    text,
  );
}

// --- Sheet and hook never expose the raw token ----------------------------------------------
const sheet = stripComments(read('app', '(sheets)', 'workspace-invite.tsx'));
const sheetHook = stripComments(read('hooks', 'use-workspace-invite-sheet.ts'));
for (const [file, code] of [
  ['app/(sheets)/workspace-invite.tsx', sheet],
  ['hooks/use-workspace-invite-sheet.ts', sheetHook],
] as const) {
  check(`${file} has no token variable`, !/createdToken|\.token\b|\btoken\b/.test(code));
  check(`${file} does not copy to the clipboard`, !/Clipboard|copyToken|tokenCopied/.test(code));
}
check('invite sheet shows the post-send hint', /k\.workspace\.inviteShareHint/.test(sheet));

// --- RPC call sites --------------------------------------------------------------------------
const invitesHook = stripComments(read('hooks', 'use-workspace-invites.ts'));
check('create invite uses the RPC', /rpc\('create_workspace_invite'/.test(invitesHook));
check('accept invite uses the RPC', /rpc\('accept_workspace_invite'/.test(invitesHook));

// --- Migration documents both RPCs and sends nothing ----------------------------------------
const migrationPath = path.join(
  'supabase',
  'migrations',
  '20261214010000_document_workspace_invite_rpcs.sql',
);
const migrationExists = fs.existsSync(path.join(root, migrationPath));
check('invite RPC migration exists', migrationExists, migrationPath);
if (migrationExists) {
  const sql = stripComments(read(migrationPath));
  check(
    'migration defines create_workspace_invite',
    /CREATE OR REPLACE FUNCTION public\.create_workspace_invite\(/i.test(sql),
  );
  check(
    'migration defines accept_workspace_invite',
    /CREATE OR REPLACE FUNCTION public\.accept_workspace_invite\(/i.test(sql),
  );
  check(
    'both RPCs are SECURITY DEFINER with search_path public',
    (sql.match(/SECURITY DEFINER/gi) ?? []).length === 2 &&
      (sql.match(/SET search_path TO 'public'/gi) ?? []).length === 2,
  );
  check('create is owner only', /only the workspace owner can invite/.test(sql));
  check('create rejects existing members', /user is already a member/.test(sql));
  check(
    'create stores a pending invite',
    /INSERT INTO public\.workspace_invites[\s\S]*'pending'/.test(sql),
  );
  check('accept matches the caller email', /lower\(inv\.email\) <> caller_email/.test(sql));
  check('accept locks the invite row', /workspace_invites\.token = [\s\S]*?FOR UPDATE/.test(sql));
  check(
    'accept adds the caller as a member',
    /INSERT INTO public\.workspace_members[\s\S]*'member'/.test(sql),
  );

  const networkCall =
    /\bnet\.http_|\bhttp_(get|post|put|delete|head|request)\s*\(|\bpg_net\b|\bpg_cron\b|\bcron\.schedule|\bdblink|\bhttp\s*\(|\bCREATE\s+EXTENSION\b|\bCREATE\s+(OR\s+REPLACE\s+)?TRIGGER\b|\bpg_notify\b|\bNOTIFY\b|\bsmtp\b|\bsend_email\b/i;
  const match = sql.match(networkCall);
  check('migration makes no network call or trigger', !match, match?.[0]);
}

console.log(`check-workspace-invite: ${passes} passed, ${failures} failed`);
if (failures > 0) process.exit(1);
