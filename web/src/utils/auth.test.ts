import { describe, expect, it } from 'vitest';

import {
  classifyAuthError,
  RESEND_COOLDOWN_SECONDS,
  tickCooldown,
  validateNewPassword,
} from '@/utils/auth';

describe('classifyAuthError', () => {
  it('recognises an unconfirmed email by code', () => {
    expect(classifyAuthError({ code: 'email_not_confirmed', message: 'whatever' })).toBe(
      'email_not_confirmed',
    );
  });

  it('recognises an unconfirmed email by the Supabase message', () => {
    expect(classifyAuthError(new Error('Email not confirmed'))).toBe('email_not_confirmed');
  });

  it('recognises rate limits by status, code or message', () => {
    expect(classifyAuthError({ status: 429, message: 'x' })).toBe('rate_limited');
    expect(classifyAuthError({ code: 'over_email_send_rate_limit', message: 'x' })).toBe(
      'rate_limited',
    );
    expect(
      classifyAuthError(
        new Error('For security purposes, you can only request this after 52 seconds.'),
      ),
    ).toBe('rate_limited');
  });

  it('treats everything else as other', () => {
    expect(classifyAuthError(new Error('Invalid login credentials'))).toBe('other');
    expect(classifyAuthError({ code: 'invalid_credentials', status: 400 })).toBe('other');
    expect(classifyAuthError(null)).toBe('other');
    expect(classifyAuthError('Email not confirmed')).toBe('other');
  });
});

describe('validateNewPassword', () => {
  it('requires both fields', () => {
    expect(validateNewPassword('', '')).toBe('missing');
    expect(validateNewPassword('secret1', '')).toBe('missing');
    expect(validateNewPassword('   ', '   ')).toBe('missing');
  });

  it('requires the confirmation to match exactly', () => {
    expect(validateNewPassword('secret1', 'secret2')).toBe('mismatch');
    expect(validateNewPassword('secret1', 'Secret1')).toBe('mismatch');
  });

  it('accepts matching passwords', () => {
    expect(validateNewPassword('secret1', 'secret1')).toBeNull();
  });
});

describe('tickCooldown', () => {
  it('counts down and stops at zero', () => {
    expect(tickCooldown(RESEND_COOLDOWN_SECONDS)).toBe(RESEND_COOLDOWN_SECONDS - 1);
    expect(tickCooldown(1)).toBe(0);
    expect(tickCooldown(0)).toBe(0);
  });
});
