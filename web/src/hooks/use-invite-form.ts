import { useCallback, useEffect, useRef, useState } from 'react';

import { useCreateInvite } from '@/hooks/use-workspace-invites';
import { copyToClipboard } from '@/lib/clipboard';
import { copy } from '@/locales';
import { buildInviteLink, isPlausibleEmail, normalizeInviteEmail } from '@/utils/invite';
import { workspaceErrorMessage } from '@/utils/workspace-errors';

export interface CreatedInvite {
  email: string;
  token: string;
  link: string;
  expiresAt: string | null;
}

export type CopyTarget = 'link' | 'token';

const COPIED_FEEDBACK_MS = 2000;

/**
 * Copy feedback for the link and token buttons: `copied` names what was just copied,
 * `copyFailed` is set when the browser refused so the UI can ask for a manual copy.
 */
export function useCopyFeedback() {
  const [copied, setCopied] = useState<CopyTarget | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copyText = useCallback(async (target: CopyTarget, text: string) => {
    clearTimeout(timer.current);
    const ok = await copyToClipboard(text);
    setCopyFailed(!ok);
    setCopied(ok ? target : null);
    if (ok) timer.current = setTimeout(() => setCopied(null), COPIED_FEEDBACK_MS);
  }, []);

  const reset = useCallback(() => {
    clearTimeout(timer.current);
    setCopied(null);
    setCopyFailed(false);
  }, []);

  return { copied, copyFailed, copyText, reset };
}

/**
 * The invite form. A created invite lives in component state only (never storage or the URL)
 * until the owner dismisses it.
 */
export function useInviteForm(workspaceId: string) {
  const createInvite = useCreateInvite();
  const clipboard = useCopyFeedback();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedInvite | null>(null);

  const submit = async () => {
    const normalized = normalizeInviteEmail(email);
    if (!isPlausibleEmail(normalized)) {
      setError(copy.workspaces.errors.invalidEmail);
      return;
    }
    setError(null);
    clipboard.reset();
    try {
      const invite = await createInvite.mutateAsync({ workspaceId, email: normalized });
      if (!invite?.token) {
        setError(copy.workspaces.inviteFailed);
        return;
      }
      setCreated({
        email: normalized,
        token: invite.token,
        link: buildInviteLink(window.location.origin, invite.token),
        expiresAt: invite.expires_at ?? null,
      });
      setEmail('');
    } catch (err) {
      setError(workspaceErrorMessage(err));
    }
  };

  const dismissCreated = () => {
    clipboard.reset();
    setCreated(null);
  };

  return {
    email,
    setEmail: (value: string) => {
      setEmail(value);
      setError(null);
    },
    error,
    isSubmitting: createInvite.isPending,
    submit,
    created,
    dismissCreated,
    ...clipboard,
  };
}
