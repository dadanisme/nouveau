import { useId, useState } from 'react';

import { FormMessage } from '@/components/auth/form-message';
import { ConfirmDialog } from '@/components/workspaces/confirm-dialog';
import { CurrencySelect } from '@/components/workspaces/currency-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Workspace } from '@/contexts/workspace-context';
import { WORKSPACE_NAME_MAX_LENGTH } from '@/hooks/use-create-workspace-form';
import { useWorkspaceSettings } from '@/hooks/use-workspace-settings';
import { copy } from '@/locales';

const t = copy.workspaces;

/**
 * Everything about one workspace that is not its members: details (owner edits), leaving
 * (members) and deleting (owner). Personal workspaces only get the details.
 */
export function WorkspaceDetails({
  workspace,
  children,
}: {
  workspace: Workspace;
  /** Rendered between the details and the leave/delete sections (members and invites). */
  children?: React.ReactNode;
}) {
  const settings = useWorkspaceSettings(workspace);
  const nameId = useId();
  const currencyId = useId();
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);

  return (
    <>
      <section aria-labelledby="workspace-details-heading" className="flex flex-col gap-3">
        <h2 id="workspace-details-heading" className="font-semibold">
          {t.details}
        </h2>
        {workspace.is_personal && <p className="text-muted-foreground">{t.personalHint}</p>}
        {!settings.canEdit && !workspace.is_personal && (
          <p className="text-muted-foreground">{t.readOnlyHint}</p>
        )}

        <form
          noValidate
          className="flex max-w-md flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void settings.save();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={nameId}>{t.nameLabel}</Label>
            <Input
              id={nameId}
              value={settings.name}
              maxLength={WORKSPACE_NAME_MAX_LENGTH}
              autoComplete="off"
              disabled={!settings.canEdit || settings.isSaving}
              aria-invalid={settings.saveError ? true : undefined}
              onChange={(event) => settings.setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={currencyId}>{t.currencyLabel}</Label>
            <CurrencySelect
              id={currencyId}
              value={settings.homeCurrency}
              disabled={!settings.canEdit || settings.isSaving}
              onChange={settings.setHomeCurrency}
            />
          </div>
          {settings.saveError && (
            <FormMessage variant="error" title={t.updateFailed} message={settings.saveError} />
          )}
          {settings.canEdit && (
            <div>
              <Button type="submit" disabled={!settings.isDirty || settings.isSaving}>
                {settings.isSaving ? t.saving : t.save}
              </Button>
            </div>
          )}
        </form>
      </section>

      {children}

      {settings.canLeave && (
        <DangerSection
          title={t.leaveTitle}
          hint={t.leaveHint}
          action={t.leave}
          onClick={() => {
            settings.clearLeaveError();
            setConfirm('leave');
          }}
        />
      )}
      {settings.canDelete && (
        <DangerSection
          title={t.deleteTitle}
          hint={t.deleteHint}
          action={t.delete}
          onClick={() => {
            settings.clearDeleteError();
            setConfirm('delete');
          }}
        />
      )}

      <ConfirmDialog
        open={confirm === 'leave'}
        title={t.confirmLeave}
        description={t.confirmLeaveMessage}
        confirmLabel={t.leave}
        isPending={settings.isLeaving}
        error={settings.leaveError}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          if (await settings.leave()) setConfirm(null);
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title={t.confirmDelete}
        description={t.confirmDeleteMessage}
        confirmLabel={t.delete}
        isPending={settings.isDeleting}
        error={settings.deleteError}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          if (await settings.remove()) setConfirm(null);
        }}
      />
    </>
  );
}

interface DangerSectionProps {
  title: string;
  hint: string;
  action: string;
  onClick: () => void;
}

function DangerSection({ title, hint, action, onClick }: DangerSectionProps) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-muted-foreground">{hint}</p>
      </div>
      <Button variant="destructive" onClick={onClick}>
        {action}
      </Button>
    </section>
  );
}
