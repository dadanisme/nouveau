import { Link } from '@tanstack/react-router';
import { Check, ChevronsUpDown, Plus, Settings2, User, Users } from 'lucide-react';
import { useState } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CreateWorkspaceDialog } from '@/components/workspaces/create-workspace-dialog';
import { useWorkspace } from '@/contexts/workspace-context';
import { usePendingInviteCount } from '@/hooks/use-workspace-invites';
import { copy } from '@/locales';
import { interpolate } from '@/utils/string';

export function WorkspaceSwitcher() {
  const { currentWorkspace, currentWorkspaceId, workspaces, switchWorkspace, isLoading } =
    useWorkspace();
  const [creating, setCreating] = useState(false);
  const pendingInvites = usePendingInviteCount();

  const label = currentWorkspace?.name ?? (isLoading ? copy.common.loading : copy.workspace.none);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={copy.workspace.switch}
          className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left font-medium text-sidebar-accent-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-accent"
        >
          <span
            aria-hidden
            className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-primary text-xs font-bold text-primary-foreground"
          >
            {label.charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {pendingInvites > 0 && (
            <span
              role="img"
              aria-label={interpolate(copy.workspaces.pendingInvitesBadge, {
                count: pendingInvites,
              })}
              className="size-2 shrink-0 rounded-full bg-primary"
            />
          )}
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>{copy.workspace.switch}</DropdownMenuLabel>
          {workspaces.length === 0 && !isLoading && (
            <p className="px-2 py-1.5 text-muted-foreground">{copy.workspace.noneMessage}</p>
          )}
          {workspaces.map((workspace) => {
            const Icon = workspace.is_personal ? User : Users;
            const isActive = workspace.id === currentWorkspaceId;
            return (
              <DropdownMenuItem
                key={workspace.id}
                onSelect={() => {
                  if (!isActive) switchWorkspace(workspace.id);
                }}
              >
                <Icon className="text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{workspace.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {workspace.is_personal ? copy.workspace.personal : copy.workspace.shared}
                    {' · '}
                    {workspace.home_currency}
                  </p>
                </div>
                {isActive && <Check className="text-primary-strong" />}
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreating(true)}>
            <Plus className="text-muted-foreground" />
            {copy.workspaces.create}
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/workspaces">
              <Settings2 className="text-muted-foreground" />
              <span className="flex-1">{copy.workspaces.manage}</span>
              {pendingInvites > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums">
                  <span aria-hidden>{pendingInvites}</span>
                  <span className="sr-only">
                    {interpolate(copy.workspaces.pendingInvitesBadge, { count: pendingInvites })}
                  </span>
                </span>
              )}
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateWorkspaceDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
