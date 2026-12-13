import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useShareIntentContext } from 'expo-share-intent';
import type { ShareIntentFile } from 'expo-share-intent';
import { useEffect, useMemo, useRef, useState } from 'react';

import { showAlertDialog } from '@/lib/alert-dialog';
import i18n from '@/lib/i18n';
import { leaveToHome } from '@/lib/navigation';
import { k } from '@/locales/keys';
import { useGuestSession } from '@/hooks/use-auth';
import { useScanReceipt } from '@/hooks/use-scan-receipt';
import { useRequireAiConsent } from '@/hooks/use-require-ai-consent';
import { useRequirePremium } from '@/hooks/use-require-premium';
import { isAiConsentRequiredError } from '@/utils/ai-consent';
import { isPremiumRequiredError } from '@/utils/premium';
import { getMimeKind, getShareNotices, selectScanFiles } from '@/utils/share-scan';

/**
 * How long to wait before scanning again when the server says `premium_required` but this device
 * already sees Premium (a purchase moments ago): the server re-checks RevenueCat on each request.
 */
const PREMIUM_RECHECK_DELAY_MS = 2000;

export type CategorizedFile = ShareIntentFile & {
  isImage: boolean;
  isPdf: boolean;
};

/**
 * Screen hook for a share intent: the shared content by kind, Close, and Scan Receipt. Scanning is
 * Premium (#79, `useRequirePremium`): a free account gets the paywall, and buying there scans
 * right away; a server `premium_required` refusal opens it too, unless this device already sees
 * Premium (bought moments ago, not yet seen by the server): then it scans once more after a moment,
 * and says Premium couldn't be confirmed if the server still refuses. It's also account only (#100):
 * without a session (a guest, or before onboarding) Scan Receipt opens the sign-in prompt instead. Its Sign In drops the share for Login. Its Not Now leaves a guest here,
 * and closes this screen too when nobody is signed in (there's nothing else to do with the share).
 * After Premium comes the AI consent (#122, `useRequireAiConsent`): unless it's granted, each tap
 * asks, Allow stores it and scans, Not Now cancels that scan. A server `ai_consent_required`
 * refusal (consent turned off on another device) asks again too.
 */
export function useShareIntentScreen() {
  const router = useRouter();
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntentContext();
  const scanReceipt = useScanReceipt();
  const { guestId } = useGuestSession();
  const premiumGate = useRequirePremium({
    // Drops the share and closes the prompt with this screen, then Login pushes over home in the
    // same tick: the tab shell for a guest, the signed-out start (Welcome) otherwise.
    onSignIn: () => {
      handleDismiss();
      router.push('/login');
    },
    // A guest keeps the share screen (the default just closes the prompt).
    onNotNow: guestId ? undefined : () => handleDismiss(),
  });
  const consentGate = useRequireAiConsent();

  const [isRechecking, setIsRechecking] = useState(false);
  // The latest status for the scan's error handler: a scan held by the paywall runs with the
  // closure from before the purchase, when Premium wasn't active yet.
  const isPremiumRef = useRef(premiumGate.isPremium);
  useEffect(() => {
    isPremiumRef.current = premiumGate.isPremium;
  }, [premiumGate.isPremium]);

  const sharedText = shareIntent.text ?? null;
  const sharedUrl = shareIntent.webUrl ?? null;

  const { imageFiles, pdfFiles, otherFiles } = useMemo(() => {
    const images: CategorizedFile[] = [];
    const pdfs: CategorizedFile[] = [];
    const others: CategorizedFile[] = [];

    for (const file of shareIntent.files ?? []) {
      // A share can arrive with no mime type (the native side reports what it can read).
      const kind = getMimeKind(file.mimeType);
      const isImage = kind === 'image';
      const isPdf = kind === 'pdf';
      const categorized: CategorizedFile = { ...file, isImage, isPdf };

      if (isImage) images.push(categorized);
      else if (isPdf) pdfs.push(categorized);
      else others.push(categorized);
    }

    return { imageFiles: images, pdfFiles: pdfs, otherFiles: others };
  }, [shareIntent.files]);

  // Only formats the API accepts, at most the first 5: a lone GIF would otherwise send a scan with
  // no files, and the notices say what is left out (too many files, unsupported types).
  const selection = useMemo(
    () => selectScanFiles([...imageFiles, ...pdfFiles, ...otherFiles]),
    [imageFiles, pdfFiles, otherFiles],
  );
  const canScan = selection.scannable.length > 0;
  const notices = getShareNotices(selection).map(({ kind, max, total }) =>
    i18n.t(k.shareIntent[kind], { max, total }),
  );
  const isScanning = scanReceipt.isPending || isRechecking;

  /**
   * Home (`leaveToHome`): the tab shell, or signed out the value pages or Welcome, with nothing
   * left behind. Resetting a share leaves through the provider's `onResetShareIntent`, so it's
   * called once; with no share left (the empty state) there's no reset, so it leaves directly.
   */
  function handleDismiss() {
    if (hasShareIntent) resetShareIntent();
    else leaveToHome();
  }

  function handleScanReceipt() {
    // Account, then Premium, then consent, then the scan.
    premiumGate.requirePremium(
      'scanReceipt',
      () => void consentGate.requireAiConsent(() => scan()),
    );
  }

  /** `isRecheck`: the one retry after the server refused a Premium this device already sees. */
  function scan(isRecheck = false) {
    const scannableFiles = [...imageFiles, ...pdfFiles] as ShareIntentFile[];
    const text = sharedText ?? sharedUrl ?? undefined;

    scanReceipt.mutate(
      { files: scannableFiles, text },
      {
        onSuccess: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          // Leaves through the provider's `onResetShareIntent` (`leaveToHome`).
          resetShareIntent();
        },
        onError: (error) => {
          if (isPremiumRequiredError(error)) {
            // Premium lapsed, or the status hadn't loaded: the paywall, then the scan again.
            if (!isPremiumRef.current) {
              premiumGate.openPaywall(
                'scanReceipt',
                () => void consentGate.requireAiConsent(() => scan()),
              );
              return;
            }
            // This device sees Premium but the server doesn't yet (it was just bought): once
            // more after a moment, never the paywall again.
            if (!isRecheck) {
              setIsRechecking(true);
              setTimeout(() => {
                setIsRechecking(false);
                scan(true);
              }, PREMIUM_RECHECK_DELAY_MS);
              return;
            }
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            showAlertDialog(i18n.t(k.premium.notConfirmed), i18n.t(k.premium.notConfirmedMessage));
            return;
          }
          if (isAiConsentRequiredError(error)) {
            // Consent was turned off on another device: a scan always asks again.
            void consentGate.recheck('scanReceipt', () => scan());
            return;
          }
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          showAlertDialog(
            i18n.t(k.shareIntent.scanFailed),
            error instanceof Error ? error.message : i18n.t(k.common.unexpectedError),
          );
        },
      },
    );
  }

  return {
    hasShareIntent,
    sharedText,
    sharedUrl,
    imageFiles,
    pdfFiles,
    otherFiles,
    canScan,
    notices,
    isScanning,
    handleDismiss,
    handleScanReceipt,
  };
}
