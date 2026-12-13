import { useState } from 'react';
import { toast } from 'sonner';

import { useWorkspace, type Workspace } from '@/contexts/workspace-context';
import { useSession } from '@/hooks/use-auth';
import { useLeaveWorkspace } from '@/hooks/use-workspace-members';
import { useDeleteWorkspace, useUpdateWorkspace } from '@/hooks/use-workspace-mutations';
import { copy } from '@/locales';
import { interpolate } from '@/utils/string';
import { pickFallbackWorkspaceId } from '@/utils/workspace';
import { workspaceErrorMessage } from '@/utils/workspace-errors';

/** What a person may do with one workspace. Personal workspaces are never shared. */
export function getWorkspacePermissions(workspace: Workspace, userId: string | undefined) {
  const isOwner = !!userId && workspace.owner_id === userId;
  return {
    isOwner,
    canEdit: isOwner,
    canShare: isOwner && !workspace.is_personal,
    canLeave: !isOwner && !workspace.is_personal,
    canDelete: isOwner && !workspace.is_personal,
    showMembers: !workspace.is_personal,
  };
}

/** Rename / currency form for the workspace, plus leaving and deleting it. */
export function useWorkspaceSettings(workspace: Workspace) {
  const { session } = useSession();
  const { workspaces, currentWorkspaceId, switchWorkspace } = useWorkspace();
  const updateWorkspace = useUpdateWorkspace();
  const leaveWorkspace = useLeaveWorkspace();
  const deleteWorkspace = useDeleteWorkspace();
  const permissions = getWorkspacePermissions(workspace, session?.user.id);

  const [name, setName] = useState(workspace.name);
  const [homeCurrency, setHomeCurrency] = useState(workspace.home_currency);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const isDirty = trimmedName !== workspace.name || homeCurrency !== workspace.home_currency;

  const save = async () => {
    if (!trimmedName) {
      setSaveError(copy.workspaces.nameRequired);
      return;
    }
    setSaveError(null);
    try {
      await updateWorkspace.mutateAsync({
        id: workspace.id,
        name: trimmedName,
        homeCurrency,
      });
      setName(trimmedName);
      toast.success(copy.workspaces.saved);
    } catch (err) {
      setSaveError(workspaceErrorMessage(err));
    }
  };

  /** After the workspace is gone for this person, land somewhere that still exists. */
  const moveAway = () => {
    if (currentWorkspaceId !== workspace.id) return;
    const fallback = pickFallbackWorkspaceId(workspaces, workspace.id);
    if (fallback) switchWorkspace(fallback);
  };

  const leave = async (): Promise<boolean> => {
    setLeaveError(null);
    try {
      await leaveWorkspace.mutateAsync({ workspaceId: workspace.id });
      toast.success(interpolate(copy.workspaces.left, { name: workspace.name }));
      moveAway();
      return true;
    } catch (err) {
      setLeaveError(workspaceErrorMessage(err));
      return false;
    }
  };

  const remove = async (): Promise<boolean> => {
    setDeleteError(null);
    try {
      await deleteWorkspace.mutateAsync({ id: workspace.id });
      toast.success(interpolate(copy.workspaces.deleted, { name: workspace.name }));
      moveAway();
      return true;
    } catch (err) {
      setDeleteError(workspaceErrorMessage(err));
      return false;
    }
  };

  return {
    ...permissions,
    name,
    setName: (value: string) => {
      setName(value);
      setSaveError(null);
    },
    homeCurrency,
    setHomeCurrency: (value: string) => {
      setHomeCurrency(value);
      setSaveError(null);
    },
    isDirty,
    save,
    isSaving: updateWorkspace.isPending,
    saveError,
    leave,
    isLeaving: leaveWorkspace.isPending,
    leaveError,
    clearLeaveError: () => setLeaveError(null),
    remove,
    isDeleting: deleteWorkspace.isPending,
    deleteError,
    clearDeleteError: () => setDeleteError(null),
  };
}
