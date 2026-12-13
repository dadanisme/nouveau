import { useState } from 'react';
import { toast } from 'sonner';

import { useWorkspace } from '@/contexts/workspace-context';
import { useCreateWorkspace } from '@/hooks/use-workspace-mutations';
import { copy } from '@/locales';
import { interpolate } from '@/utils/string';
import { DEFAULT_HOME_CURRENCY } from '@/utils/workspace';
import { workspaceErrorMessage } from '@/utils/workspace-errors';

export const WORKSPACE_NAME_MAX_LENGTH = 60;

/** State of the "Create workspace" form; on success the new workspace becomes the active one. */
export function useCreateWorkspaceForm(onCreated: () => void) {
  const { switchWorkspace } = useWorkspace();
  const createWorkspace = useCreateWorkspace();

  const [name, setName] = useState('');
  const [homeCurrency, setHomeCurrency] = useState(DEFAULT_HOME_CURRENCY);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(copy.workspaces.nameRequired);
      return;
    }
    setError(null);
    try {
      const id = await createWorkspace.mutateAsync({ name: trimmed, homeCurrency });
      toast.success(interpolate(copy.workspaces.created, { name: trimmed }));
      // The list has been refetched by now, so the new id resolves as the active workspace.
      if (id) switchWorkspace(id);
      onCreated();
    } catch (err) {
      setError(workspaceErrorMessage(err));
    }
  };

  return {
    name,
    setName: (value: string) => {
      setName(value);
      setError(null);
    },
    homeCurrency,
    setHomeCurrency,
    error,
    isSubmitting: createWorkspace.isPending,
    submit,
  };
}
