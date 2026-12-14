import { describe, expect, it } from 'vitest';

import { copy } from '@/locales';
import { en } from '@/locales/en';
import { id } from '@/locales/id';

import {
  classifyWorkspaceError,
  NoRowsAffectedError,
  workspaceErrorMessage,
} from './workspace-errors';

const err = (message: string, code?: string) => ({ message, code });

describe('classifyWorkspaceError', () => {
  it('maps the stable signals', () => {
    expect(classifyWorkspaceError(new NoRowsAffectedError())).toBe('not_allowed');
    expect(classifyWorkspaceError(err('violates foreign key constraint', '23503'))).toBe(
      'has_data',
    );
    expect(classifyWorkspaceError(err('whatever', '42501'))).toBe('not_allowed');
  });

  it('maps invite keywords in the server message, case-insensitively', () => {
    expect(classifyWorkspaceError(err('Invite has expired'))).toBe('expired');
    expect(classifyWorkspaceError(err('INVITE_EXPIRED'))).toBe('expired');
    expect(classifyWorkspaceError(err('Invite was revoked'))).toBe('revoked');
    expect(classifyWorkspaceError(err('Invite already accepted'))).toBe('accepted');
    expect(classifyWorkspaceError(err('User is already a member of this workspace'))).toBe(
      'already_member',
    );
    expect(classifyWorkspaceError(err('Invalid email address'))).toBe('invalid_email');
    expect(classifyWorkspaceError(err('Invite was sent to a different email'))).toBe(
      'email_mismatch',
    );
    expect(classifyWorkspaceError(err('email does not match invite'))).toBe('email_mismatch');
    expect(classifyWorkspaceError(err('Only the workspace owner can invite'))).toBe('only_owner');
    expect(classifyWorkspaceError(err('permission denied for table workspaces'))).toBe(
      'not_allowed',
    );
    expect(classifyWorkspaceError(err('Invite not found'))).toBe('not_found');
  });

  it('checks the more specific cases first', () => {
    expect(classifyWorkspaceError(err('Invite revoked or expired'))).toBe('expired');
    expect(classifyWorkspaceError(err('Invalid email: already a member'))).toBe('already_member');
  });

  it('leaves unknown errors as other', () => {
    expect(classifyWorkspaceError(err('boom'))).toBe('other');
    expect(classifyWorkspaceError(err('Email is required'))).toBe('other');
    expect(classifyWorkspaceError(new Error('Failed to fetch'))).toBe('other');
    expect(classifyWorkspaceError(null)).toBe('other');
    expect(classifyWorkspaceError('text')).toBe('other');
    expect(classifyWorkspaceError(undefined)).toBe('other');
  });

  it('reads Error instances too', () => {
    expect(classifyWorkspaceError(new Error('This invite has expired'))).toBe('expired');
  });
});

describe('workspaceErrorMessage', () => {
  it('uses the friendly copy for known cases', () => {
    expect(workspaceErrorMessage(err('Invite has expired'))).toBe(copy.workspaces.errors.expired);
    expect(workspaceErrorMessage(err('x', '23503'))).toBe(copy.workspaces.errors.hasData);
    expect(workspaceErrorMessage(new NoRowsAffectedError())).toBe(
      copy.workspaces.errors.notAllowed,
    );
  });

  it('shows the server message for unknown errors, else the generic text', () => {
    expect(workspaceErrorMessage(err('Something odd happened'))).toBe('Something odd happened');
    expect(workspaceErrorMessage(err('   '))).toBe(copy.common.unexpectedError);
    expect(workspaceErrorMessage(null)).toBe(copy.common.unexpectedError);
    expect(workspaceErrorMessage({})).toBe(copy.common.unexpectedError);
  });
});

describe('has_data copy (workspace delete blocked by 23503)', () => {
  it('maps 23503 to the transactions message', () => {
    expect(workspaceErrorMessage(err('violates foreign key constraint', '23503'))).toBe(
      copy.workspaces.errors.hasData,
    );
    expect(workspaceErrorMessage(err('workspace still has transactions', '23503'))).toBe(
      copy.workspaces.errors.hasData,
    );
  });

  it('names transactions and no longer mentions categories, in both languages', () => {
    expect(id.workspaces.errors.hasData).toMatch(/transaksi/i);
    expect(id.workspaces.errors.hasData).not.toMatch(/kategori/i);
    expect(en.workspaces.errors.hasData).toMatch(/transactions/i);
    expect(en.workspaces.errors.hasData).not.toMatch(/categor/i);
  });
});
