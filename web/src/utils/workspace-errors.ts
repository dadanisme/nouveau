import { copy } from '@/locales';

/** Thrown when an update or delete matched no row: row-level security hides it from the caller. */
export class NoRowsAffectedError extends Error {
  constructor() {
    super('No rows affected');
    this.name = 'NoRowsAffectedError';
  }
}

export type WorkspaceErrorKind =
  | 'not_allowed'
  | 'only_owner'
  | 'has_data'
  | 'expired'
  | 'revoked'
  | 'accepted'
  | 'already_member'
  | 'email_mismatch'
  | 'invalid_email'
  | 'not_found'
  | 'other';

/** Postgres foreign key violation: the workspace still has categories or transactions. */
const FOREIGN_KEY_VIOLATION = '23503';
const INSUFFICIENT_PRIVILEGE = '42501';

const RULES: [WorkspaceErrorKind, RegExp][] = [
  ['expired', /expired/],
  ['revoked', /revoked/],
  ['accepted', /accepted/],
  ['already_member', /already.*member|member.*already/],
  ['invalid_email', /invalid.*e-?mail|e-?mail.*invalid|valid e-?mail/],
  [
    'email_mismatch',
    /(different|another|other|wrong|mismatch).*e-?mail|e-?mail.*(mismatch|different|another|(does ?n[o']t|not) match)/,
  ],
  ['only_owner', /only.*owner|not.*(the )?(workspace )?owner|owner.*only/],
  ['not_allowed', /permission denied|not authori[sz]ed|forbidden|row-level security/],
  ['not_found', /not found|no such|invalid (invite|token)|does not exist|unknown (invite|token)/],
];

function readField(error: unknown, field: string): string {
  if (typeof error !== 'object' || error === null || !(field in error)) return '';
  const value = (error as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : '';
}

/**
 * Sorts a failed workspace, member or invite call into the cases the UI explains. The RPCs'
 * real error texts are not known, so after the stable signals (the no-rows marker, Postgres
 * codes) it matches keywords in the message, in the order of `RULES`.
 */
export function classifyWorkspaceError(error: unknown): WorkspaceErrorKind {
  if (error instanceof NoRowsAffectedError) return 'not_allowed';
  const code = readField(error, 'code');
  if (code === FOREIGN_KEY_VIOLATION) return 'has_data';
  if (code === INSUFFICIENT_PRIVILEGE) return 'not_allowed';
  const message = (
    error instanceof Error ? error.message : readField(error, 'message')
  ).toLowerCase();
  return RULES.find(([, pattern]) => pattern.test(message))?.[0] ?? 'other';
}

const KIND_COPY = {
  not_allowed: 'notAllowed',
  only_owner: 'onlyOwner',
  has_data: 'hasData',
  expired: 'expired',
  revoked: 'revoked',
  accepted: 'accepted',
  already_member: 'alreadyMember',
  email_mismatch: 'emailMismatch',
  invalid_email: 'invalidEmail',
  not_found: 'notFound',
} as const satisfies Record<
  Exclude<WorkspaceErrorKind, 'other'>,
  keyof typeof copy.workspaces.errors
>;

/**
 * Text for a failed workspace call: the friendly sentence for a known case, otherwise the
 * server's own message, otherwise the generic one.
 */
export function workspaceErrorMessage(error: unknown): string {
  const kind = classifyWorkspaceError(error);
  if (kind !== 'other') return copy.workspaces.errors[KIND_COPY[kind]];
  const message = error instanceof Error ? error.message : readField(error, 'message');
  return message.trim() || copy.common.unexpectedError;
}
