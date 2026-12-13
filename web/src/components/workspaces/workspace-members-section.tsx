import { UserMinusIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/workspaces/confirm-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/hooks/use-auth';
import { useRemoveMember, useWorkspaceMembers } from '@/hooks/use-workspace-members';
import { copy } from '@/locales';
import { formatDate, toDateKey } from '@/utils/date';
import { interpolate, getInitials } from '@/utils/string';
import { isOwnerRole, memberDisplayName, type WorkspaceMember } from '@/utils/workspace-member';
import { workspaceErrorMessage } from '@/utils/workspace-errors';

const t = copy.workspaces;

interface WorkspaceMembersSectionProps {
  workspaceId: string;
  /** Only the owner removes people. */
  canRemove: boolean;
}

export function WorkspaceMembersSection({ workspaceId, canRemove }: WorkspaceMembersSectionProps) {
  const { session } = useSession();
  const members = useWorkspaceMembers(workspaceId);
  const removeMember = useRemoveMember();
  const [removing, setRemoving] = useState<WorkspaceMember | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const confirmRemove = async () => {
    if (!removing) return;
    setRemoveError(null);
    try {
      await removeMember.mutateAsync({ workspaceId, userId: removing.userId });
      toast.success(interpolate(t.removed, { name: memberDisplayName(removing, t.unknownMember) }));
      setRemoving(null);
    } catch (err) {
      setRemoveError(workspaceErrorMessage(err));
    }
  };

  return (
    <section aria-labelledby="workspace-members-heading" className="flex flex-col gap-2">
      <h2 id="workspace-members-heading" className="flex items-center gap-2 font-semibold">
        {t.members}
        {members.data && (
          <span className="text-xs font-normal text-muted-foreground tabular-nums">
            {members.data.length}
          </span>
        )}
      </h2>

      {members.isPending && (
        <div aria-hidden className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {members.error && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-destructive">{t.membersLoadFailed}</p>
          <Button variant="outline" size="sm" onClick={() => void members.refetch()}>
            {t.retry}
          </Button>
        </div>
      )}

      {members.data && (
        <ul className="divide-y rounded-lg border">
          {members.data.map((member) => {
            const name = memberDisplayName(member, t.unknownMember);
            const isMe = member.userId === session?.user.id;
            const isOwner = isOwnerRole(member.role);
            return (
              <li key={member.userId} className="flex items-center gap-3 px-3 py-2">
                <Avatar className="size-8">
                  {member.imageUrl && <AvatarImage src={member.imageUrl} alt="" />}
                  <AvatarFallback className="bg-primary-soft text-xs font-semibold text-foreground">
                    {getInitials(name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-medium">{name}</span>
                    {isMe && <Badge>{t.you}</Badge>}
                    <Badge tone={isOwner ? 'primary' : 'muted'}>
                      {isOwner ? t.owner : t.member}
                    </Badge>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {member.email && member.email !== name ? `${member.email} · ` : ''}
                    {member.joinedAt
                      ? interpolate(t.joined, { date: formatDate(toDateKey(member.joinedAt)) })
                      : ''}
                  </p>
                </div>
                {canRemove && !isMe && !isOwner && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={interpolate(t.removeNamed, { name })}
                    title={t.remove}
                    onClick={() => {
                      setRemoveError(null);
                      setRemoving(member);
                    }}
                  >
                    <UserMinusIcon />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!removing}
        title={interpolate(t.confirmRemove, {
          name: removing ? memberDisplayName(removing, t.unknownMember) : '',
        })}
        description={t.confirmRemoveMessage}
        confirmLabel={t.remove}
        isPending={removeMember.isPending}
        error={removeError}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
      />
    </section>
  );
}

function Badge({
  tone = 'muted',
  children,
}: {
  tone?: 'muted' | 'primary';
  children: React.ReactNode;
}) {
  return (
    <span
      className={
        tone === 'primary'
          ? 'shrink-0 rounded-sm bg-primary-soft px-1.5 py-0.5 text-xs font-medium text-foreground'
          : 'shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground'
      }
    >
      {children}
    </span>
  );
}
