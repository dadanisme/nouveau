import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { useWorkspace } from '@/contexts/workspace';
import { GUEST_SESSION_KEY, useGuestSession, useSession } from '@/hooks/use-auth';
import { endGuest } from '@/lib/guest';
import { createSupabaseUploadServer, runGuestUpload } from '@/lib/guest-upload';
import { showAlertDialog } from '@/lib/alert-dialog';
import i18n from '@/lib/i18n';
import { getLocalDb } from '@/lib/local-db';
import { supabase } from '@/lib/supabase';
import { k } from '@/locales/keys';
import {
  FAILED_OUTCOME,
  getAttemptKey,
  getNoticeContent,
  getNoticeToShow,
  getOutcomeForCount,
  shouldRunUpload,
  type GuestUploadOutcome,
} from '@/utils/guest-upload-status';

/** The query roots whose data the upload changes (the account's transactions and categories). */
const UPLOADED_DATA_KEYS = [
  'transactions',
  'transactions-year',
  'transaction',
  'recent-transactions',
  'balance',
  'monthly-totals',
  'workspace-balance',
  'workspace-monthly-totals',
  'categories',
  'category-transaction-count',
];

/** Long enough for the handover's fade (300 ms) to finish before the alert comes up. */
const NOTICE_DELAY_MS = 400;

// One upload at a time across mounts (and React's double effects in development).
let inFlight: { userId: string; promise: Promise<number> } | null = null;

function uploadOnce(userId: string, onWorkspace: (id: string) => Promise<void>): Promise<number> {
  if (inFlight?.userId === userId) return inFlight.promise;
  const promise = (async () => {
    const db = await getLocalDb();
    return runGuestUpload({
      local: { exportGuestData: () => db.exportGuestData(), endGuest },
      server: createSupabaseUploadServer(supabase, userId),
      onWorkspace: (workspace) => onWorkspace(workspace.id),
    });
  })().finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });
  inFlight = { userId, promise };
  return promise;
}

export interface GuestUpload {
  /**
   * A guest signed in and the first upload attempt for that sign-in hasn't finished: Login and
   * Signup stay open until it has (`useAuthRoutes`). A Try Again doesn't raise it again.
   */
  isUploading: boolean;
  /** How the last attempt ended (success with a count, or a failure), until its notice is shown. */
  outcome: GuestUploadOutcome | null;
  /** The notice was shown. */
  clearOutcome: () => void;
  /** Try Again after a failure: runs the upload now, without a relaunch. */
  retry: () => void;
}

/**
 * Uploads a guest's on-device data once they sign in (#100), mounted once in the root layout.
 * Pending means a guest id and a session together: it runs once per sign-in (again after a
 * sign-out and sign-in, and on the next launch while it's still pending). It first makes the
 * account's Personal workspace the active one (the stored id is the device workspace's). On
 * success the account's data refetches, then the guest session clears, so the app never sees the
 * account without its uploaded rows. A failure leaves everything on the device and pending (the
 * app runs on the account meanwhile) and becomes a `failed` outcome, which `useGuestUploadNotice`
 * tells the person about: Try Again calls `retry` (a new attempt now), Not Now leaves it for the
 * next launch. A failed attempt never re-runs by itself, so there is one alert per failure.
 */
export function useGuestUpload(): GuestUpload {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const { guestId } = useGuestSession();
  const { switchWorkspace } = useWorkspace();
  const userId = session?.user.id ?? null;
  const pendingFor = userId && guestId ? userId : null;

  // The user whose first attempt for this sign-in has finished; a sign-out resets it.
  const [finishedFor, setFinishedFor] = useState<string | null>(null);
  // How many times the person chose Try Again, and the last attempt (user + retry count) that ended.
  const [retries, setRetries] = useState(0);
  const [endedKey, setEndedKey] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<GuestUploadOutcome | null>(null);
  if (!userId && (finishedFor !== null || retries !== 0 || endedKey !== null || outcome !== null)) {
    setFinishedFor(null);
    setRetries(0);
    setEndedKey(null);
    setOutcome(null);
  }

  const attemptKey = getAttemptKey(pendingFor, retries);

  useEffect(() => {
    if (!pendingFor || !attemptKey || !shouldRunUpload(attemptKey, endedKey)) return;
    let cancelled = false;

    uploadOnce(pendingFor, switchWorkspace)
      .then(async (count) => {
        await queryClient.refetchQueries({ queryKey: ['workspaces'], type: 'active' });
        queryClient.removeQueries({ queryKey: ['has-transactions'] });
        for (const key of UPLOADED_DATA_KEYS) queryClient.invalidateQueries({ queryKey: [key] });
        // Last: the app now sees the account alone, with its workspaces already fresh, so the
        // new-account currency step can't mistake it for an untouched one.
        queryClient.setQueryData(GUEST_SESSION_KEY, null);
        if (cancelled) return;
        // No guest data (0) is a success with nothing to say.
        setOutcome(getOutcomeForCount(count));
        setFinishedFor(pendingFor);
        setEndedKey(attemptKey);
      })
      .catch((error) => {
        // Nothing was erased: the device data and the guest id are still there.
        console.warn('Guest upload failed; the device data is kept', error);
        if (cancelled) return;
        setOutcome(FAILED_OUTCOME);
        setFinishedFor(pendingFor);
        setEndedKey(attemptKey);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingFor, attemptKey, endedKey, queryClient, switchWorkspace]);

  const clearOutcome = useCallback(() => setOutcome(null), []);
  const retry = useCallback(() => {
    setOutcome(null);
    setRetries((count) => count + 1);
  }, []);

  return {
    isUploading: !!pendingFor && finishedFor !== pendingFor,
    outcome,
    clearOutcome,
    retry,
  };
}

/**
 * Tells the person how the upload ended, once `isSettled` (the handover to the tabs is over), a
 * moment after so it doesn't land mid-transition: their device's transactions are now in the
 * account, or (a failure) they are not yet, nothing was lost, with Try Again and Not Now. Nothing
 * when there was no guest data.
 */
export function useGuestUploadNotice(upload: GuestUpload, isSettled: boolean) {
  const { outcome, clearOutcome, retry } = upload;
  const notice = getNoticeToShow(outcome, isSettled);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => {
      clearOutcome();
      const content = getNoticeContent(notice);
      const title = i18n.t(content.titleKey);
      const message = i18n.t(content.messageKey, content.params);
      if (content.actions.length === 0) {
        showAlertDialog(title, message);
        return;
      }
      showAlertDialog(title, message, [
        { text: i18n.t(k.guestUpload.notNow), style: 'cancel' },
        { text: i18n.t(k.guestUpload.tryAgain), onPress: retry },
      ]);
    }, NOTICE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [notice, clearOutcome, retry]);
}
