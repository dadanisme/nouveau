import { CheckIcon, CopyIcon } from 'lucide-react';
import { useId } from 'react';

import { FormMessage } from '@/components/auth/form-message';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { type CreatedInvite, useInviteForm } from '@/hooks/use-invite-form';
import { copy } from '@/locales';
import { formatDateTime } from '@/utils/date';
import { interpolate } from '@/utils/string';

const t = copy.workspaces;

/** Owner invites by email; the new invite's link and token are shown once to hand over. */
export function WorkspaceInviteSection({ workspaceId }: { workspaceId: string }) {
  const form = useInviteForm(workspaceId);
  const emailId = useId();

  return (
    <section aria-labelledby="workspace-invite-heading" className="flex flex-col gap-3">
      <div>
        <h2 id="workspace-invite-heading" className="font-semibold">
          {t.inviteTitle}
        </h2>
        <p className="text-muted-foreground">{t.inviteHint}</p>
      </div>

      <form
        noValidate
        className="flex max-w-md flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={emailId}>{t.emailLabel}</Label>
          <div className="flex gap-2">
            <Input
              id={emailId}
              type="email"
              inputMode="email"
              autoComplete="off"
              value={form.email}
              placeholder={t.emailPlaceholder}
              disabled={form.isSubmitting}
              aria-invalid={form.error ? true : undefined}
              onChange={(event) => form.setEmail(event.target.value)}
            />
            <Button type="submit" disabled={form.isSubmitting || !form.email.trim()}>
              {form.isSubmitting ? t.sending : t.sendInvite}
            </Button>
          </div>
        </div>
        {form.error && <FormMessage variant="error" title={t.inviteFailed} message={form.error} />}
      </form>

      {form.created && (
        <CreatedInviteCard
          invite={form.created}
          copied={form.copied}
          copyFailed={form.copyFailed}
          onCopy={form.copyText}
          onDone={form.dismissCreated}
        />
      )}
    </section>
  );
}

interface CreatedInviteCardProps {
  invite: CreatedInvite;
  copied: 'link' | 'token' | null;
  copyFailed: boolean;
  onCopy: (target: 'link' | 'token', text: string) => void;
  onDone: () => void;
}

function CreatedInviteCard({ invite, copied, copyFailed, onCopy, onDone }: CreatedInviteCardProps) {
  const linkId = useId();
  const tokenId = useId();
  const expires = invite.expiresAt ? formatDateTime(invite.expiresAt) : '';

  return (
    <div className="flex max-w-xl flex-col gap-3 rounded-lg border bg-primary-soft p-3">
      <div>
        <p className="font-medium">{interpolate(t.inviteCreated, { email: invite.email })}</p>
        <p className="text-muted-foreground">{interpolate(t.inviteShareHint, { date: expires })}</p>
      </div>

      <CopyField
        id={linkId}
        label={t.inviteLink}
        value={invite.link}
        buttonLabel={t.copyLink}
        isCopied={copied === 'link'}
        onCopy={() => onCopy('link', invite.link)}
      />
      <CopyField
        id={tokenId}
        label={t.inviteToken}
        value={invite.token}
        buttonLabel={t.copyToken}
        isCopied={copied === 'token'}
        onCopy={() => onCopy('token', invite.token)}
      />

      <p role="status" aria-live="polite" className="min-h-5 text-muted-foreground">
        {copied ? t.copied : copyFailed ? t.copyFailed : ''}
      </p>

      <div>
        <Button variant="outline" onClick={onDone}>
          {t.inviteDone}
        </Button>
      </div>
    </div>
  );
}

interface CopyFieldProps {
  id: string;
  label: string;
  value: string;
  buttonLabel: string;
  isCopied: boolean;
  onCopy: () => void;
}

function CopyField({ id, label, value, buttonLabel, isCopied, onCopy }: CopyFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          readOnly
          value={value}
          className="font-mono text-xs"
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button type="button" variant="outline" className="shrink-0" onClick={onCopy}>
          {isCopied ? <CheckIcon /> : <CopyIcon />}
          {isCopied ? copy.workspaces.copied : buttonLabel}
        </Button>
      </div>
    </div>
  );
}
