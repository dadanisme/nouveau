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

export interface WorkspaceInviteSheetParams {
  workspaceId: string;
}

/**
 * Screen hook for the `workspace-invite` sheet route: invites an email address to the workspace,
 * then confirms with that address. The invite token is never shown: the phone app has no paste
 * screen, and the invitee is matched by email and accepts under Settings > Workspaces > Invitations.
 * A failed invite shows a native alert. Leaving with a typed, unsent address (Cancel, swipe-down)
 * is confirmed first.
 */
export function useWorkspaceInviteSheet() {
  const { workspaceId } = useLocalSearchParams<Partial<WorkspaceInviteSheetParams>>();
  const createInvite = useCreateInvite();
  const [email, setEmail] = useState('');
  const [sentEmail, setSentEmail] = useState<string | null>(null);

  const canSubmit = !!workspaceId && !!email.trim() && !createInvite.isPending;
  const leave = useDiscardGuard(!sentEmail && !!email.trim());

  function submit() {
    const trimmed = email.trim();
    if (!workspaceId || !trimmed || createInvite.isPending) return;
    createInvite.mutate(
      { workspace_id: workspaceId, email: trimmed },
      {
        onSuccess: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setEmail('');
          setSentEmail(trimmed);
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

  return {
    email,
    setEmail,
    sentEmail,
    canSubmit,
    isPending: createInvite.isPending,
    submit,
    /** Cancel (before sending) or Close (after): unsent input is confirmed first. */
    close: () => leave(goBackOrHome, { confirm: true }),
  };
}
