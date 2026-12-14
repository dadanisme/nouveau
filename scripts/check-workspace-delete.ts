/**
 * Guards deleting a workspace (iOS/Android and the DB trigger that makes it work):
 * - `workspace.errorDeleteHasData` in `locales/id.ts` and `locales/en.ts` is set and names
 *   transactions, not categories (the default categories are removed by the DB trigger, so they
 *   never block a delete);
 * - `hooks/use-workspace-settings-screen.ts` still maps Postgres `23503` to that message and
 *   `lib/data/remote.ts` still deletes through `from('workspaces').delete()` and throws the error;
 * - `supabase/migrations/20261214000000_allow_delete_empty_workspace_with_categories.sql` keeps the
 *   `FOR UPDATE` lock on `categories`, the `transactions` and `receipt_proofs` guard that raises
 *   `ERRCODE = '23503'`, the `categories` cleanup, and the BEFORE DELETE trigger on `workspaces`.
 *
 * Run: bun scripts/check-workspace-delete.ts (exits 1 on any failure).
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

// Locale messages: set, and about transactions rather than categories.
const messages: Array<[string, string, RegExp, RegExp]> = [
  ['id', id.workspace.errorDeleteHasData, /transaksi/i, /kategori/i],
  ['en', en.workspace.errorDeleteHasData, /transactions?/i, /categor/i],
];
for (const [lang, message, mustMention, mustNotMention] of messages) {
  check(`locales/${lang}: errorDeleteHasData is not empty`, message.trim().length > 0);
  check(
    `locales/${lang}: errorDeleteHasData mentions transactions`,
    mustMention.test(message),
    JSON.stringify(message),
  );
  check(
    `locales/${lang}: errorDeleteHasData does not mention categories`,
    !mustNotMention.test(message),
    JSON.stringify(message),
  );
}

// Screen hook: 23503 still maps to the friendly message.
const screen = stripComments(read('hooks', 'use-workspace-settings-screen.ts'));
check('screen hook keeps the 23503 constant', /FOREIGN_KEY_VIOLATION\s*=\s*'23503'/.test(screen));
check(
  'screen hook compares the error code with FOREIGN_KEY_VIOLATION',
  /getErrorCode\(error\)\s*===\s*FOREIGN_KEY_VIOLATION/.test(screen),
);
check(
  'screen hook shows errorDeleteHasData for it',
  /k\.workspace\.errorDeleteHasData/.test(screen),
);
check('screen hook still calls deleteWorkspace.mutate', /deleteWorkspace\.mutate\(/.test(screen));

// Remote data source: the delete goes to `workspaces` and rethrows the PostgREST error unchanged.
const remote = stripComments(read('lib', 'data', 'remote.ts'));
const remoteDelete = remote.match(/async deleteWorkspace\(id\)\s*\{[\s\S]*?\n {2}\},/)?.[0] ?? '';
check('remote.ts defines deleteWorkspace', remoteDelete.length > 0);
check(
  "remote.ts deleteWorkspace deletes from 'workspaces' by id",
  /from\('workspaces'\)\.delete\(\)\.eq\('id',\s*id\)/.test(remoteDelete),
);
check('remote.ts deleteWorkspace throws the error', /if \(error\) throw error;/.test(remoteDelete));
check(
  'use-workspaces.ts useDeleteWorkspace calls deleteWorkspace',
  /\.deleteWorkspace\(id\)/.test(stripComments(read('hooks', 'use-workspaces.ts'))),
);

// Migration documenting the DB trigger.
const migrationName = '20261214000000_allow_delete_empty_workspace_with_categories.sql';
const migrationPath = path.join(root, 'supabase', 'migrations', migrationName);
check('migration file exists', fs.existsSync(migrationPath));
if (fs.existsSync(migrationPath)) {
  const sql = stripComments(fs.readFileSync(migrationPath, 'utf8'));
  check(
    'migration defines cleanup_empty_workspace_before_delete()',
    /CREATE OR REPLACE FUNCTION public\.cleanup_empty_workspace_before_delete\(\)/i.test(sql),
  );
  check(
    'migration locks categories with FOR UPDATE',
    /FROM public\.categories\s+WHERE workspace_id = OLD\.id\s+FOR UPDATE/i.test(sql),
  );
  check(
    'migration guards transactions',
    /EXISTS\s*\(SELECT 1 FROM public\.transactions WHERE workspace_id = OLD\.id\)/i.test(sql),
  );
  check(
    'migration guards receipt_proofs',
    /EXISTS\s*\(SELECT 1 FROM public\.receipt_proofs WHERE workspace_id = OLD\.id\)/i.test(sql),
  );
  check(
    "migration raises ERRCODE = '23503'",
    /RAISE EXCEPTION[^;]*ERRCODE\s*=\s*'23503'/i.test(sql),
  );
  check(
    'migration deletes the workspace categories',
    /DELETE FROM public\.categories WHERE workspace_id = OLD\.id/i.test(sql),
  );
  const lock = sql.search(/FOR UPDATE/i);
  const raise = sql.search(/RAISE EXCEPTION/i);
  const cleanup = sql.search(/DELETE FROM public\.categories/i);
  check(
    'migration order: lock, then guard, then cleanup',
    lock >= 0 && lock < raise && raise < cleanup,
  );
  check(
    'migration creates the BEFORE DELETE trigger on workspaces',
    /CREATE TRIGGER workspaces_cleanup_empty_categories_before_delete\s+BEFORE DELETE ON public\.workspaces\s+FOR EACH ROW\s+EXECUTE FUNCTION public\.cleanup_empty_workspace_before_delete\(\)/i.test(
      sql,
    ),
  );
}

if (failures > 0) {
  console.error(`${failures} check(s) failed, ${passes} passed.`);
  process.exit(1);
}
console.log(`check-workspace-delete: ${passes} checks passed.`);
