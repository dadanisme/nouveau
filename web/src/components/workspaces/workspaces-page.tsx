import { PlusIcon } from 'lucide-react';
import { useState } from 'react';

import { Page } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CreateWorkspaceDialog } from '@/components/workspaces/create-workspace-dialog';
import { IncomingInvitesSection } from '@/components/workspaces/incoming-invites-section';
import { SentInvitesSection } from '@/components/workspaces/sent-invites-section';
import { WorkspaceDetails } from '@/components/workspaces/workspace-details-form';
import { WorkspaceInviteSection } from '@/components/workspaces/workspace-invite-section';
import { WorkspaceMembersSection } from '@/components/workspaces/workspace-members-section';
import { useWorkspace } from '@/contexts/workspace-context';
import { useSession } from '@/hooks/use-auth';
import { getWorkspacePermissions } from '@/hooks/use-workspace-settings';
import { copy } from '@/locales';

const t = copy.workspaces;

/**
 * Shared workspaces: my invitations first, then the active workspace (details, members, invites,
 * leave/delete). Creating a workspace is here and in the sidebar switcher.
 */
export function WorkspacesPage() {
  const { currentWorkspace, isLoading } = useWorkspace();
  const [creating, setCreating] = useState(false);

  return (
    <Page title={t.title}>
      <div className="flex max-w-3xl flex-col gap-8">
        <IncomingInvitesSection />

        <div className="flex flex-col gap-6 border-t pt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{t.current}</h2>
              {currentWorkspace && (
                <p className="truncate text-muted-foreground">
                  {currentWorkspace.name} · {currentWorkspace.home_currency}
                </p>
              )}
              <p className="text-muted-foreground">{t.currentHint}</p>
            </div>
            <Button variant="outline" onClick={() => setCreating(true)}>
              <PlusIcon />
              {t.create}
            </Button>
          </div>

          {currentWorkspace ? (
            // Everything below belongs to one workspace, so switching starts it afresh.
            <CurrentWorkspace key={currentWorkspace.id} />
          ) : isLoading ? (
            <Skeleton aria-hidden className="h-24 w-full" />
          ) : (
            <div>
              <p className="font-medium">{copy.workspace.none}</p>
              <p className="text-muted-foreground">{copy.workspace.noneMessage}</p>
            </div>
          )}
        </div>
      </div>

      <CreateWorkspaceDialog open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function CurrentWorkspace() {
  const { currentWorkspace } = useWorkspace();
  const { session } = useSession();
  if (!currentWorkspace) return null;
  const permissions = getWorkspacePermissions(currentWorkspace, session?.user.id);

  return (
    <div className="flex flex-col gap-6">
      <WorkspaceDetails workspace={currentWorkspace}>
        {permissions.showMembers && (
          <>
            <WorkspaceMembersSection
              workspaceId={currentWorkspace.id}
              canRemove={permissions.isOwner}
            />
            {permissions.canShare && (
              <>
                <WorkspaceInviteSection workspaceId={currentWorkspace.id} />
                <SentInvitesSection workspaceId={currentWorkspace.id} />
              </>
            )}
          </>
        )}
      </WorkspaceDetails>
    </div>
  );
}
