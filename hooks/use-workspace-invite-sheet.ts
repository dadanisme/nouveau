import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { useCreateInvite } from '@/hooks/use-workspace-invites';
import { showAlertDialog } from '@/lib/alert-dialog';
import i18n from '@/lib/i18n';
import { goBackOrHome } from '@/lib/navigation';
import { k } from '@/locales/keys';
import { getErrorMessage } from '@/utils/error';

/** A copied invite token is cleared from the clipboard after this long, if it's still there. */
const CLIPBOARD_CLEAR_DELAY_MS = 60_000;

export interface WorkspaceInviteSheetParams {
  workspaceId: string;
}

/**
 * Screen hook for the `workspace-invite` sheet route: invites an email address to the workspace,
 * then shows the invite token to copy. A failed invite shows a native alert. Leaving with a typed,
 * unsent address (Cancel, swipe-down) is confirmed first.
 */
export function useWorkspaceInviteSheet() {
  const { workspaceId } = useLocalSearchParams<Partial<WorkspaceInviteSheetParams>>();
  const createInvite = useCreateInvite();
  const [email, setEmail] = useState('');
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  const canSubmit = !!workspaceId && !!email.trim() && !createInvite.isPending;
  const leave = useDiscardGuard(!createdToken && !!email.trim());

  function submit() {
    const trimmed = email.trim();
    if (!workspaceId || !trimmed || createInvite.isPending) return;
    createInvite.mutate(
      { workspace_id: workspaceId, email: trimmed },
      {
        onSuccess: (invite) => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setEmail('');
          if (invite?.token) setCreatedToken(invite.token);
        },
        onError: (error) => {
          showAlertDialog(
            i18n.t(k.workspace.failedToInvite),
            getErrorMessage(error, i18n.t(k.common.unexpectedError)),
          );
        },
      },
    );
  }

  async function copyToken() {
    if (!createdToken) return;
    const token = createdToken;
    try {
      await Clipboard.setStringAsync(token);
    } catch {
      showAlertDialog(i18n.t(k.workspace.copyFailed), i18n.t(k.workspace.copyFailedMessage));
      return;
    }
    setIsCopied(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(async () => {
      try {
        if ((await Clipboard.getStringAsync()) === token) {
          await Clipboard.setStringAsync('');
        }
      } catch {
        // Best-effort hygiene a minute later; nobody is waiting on it, so a failure stays silent.
      }
    }, CLIPBOARD_CLEAR_DELAY_MS);
  }

  return {
    email,
    setEmail,
    createdToken,
    isCopied,
    canSubmit,
    isPending: createInvite.isPending,
    submit,
    copyToken,
    /** Cancel (before sending) or Close (after): unsent input is confirmed first. */
    close: () => leave(goBackOrHome, { confirm: true }),
  };
}
