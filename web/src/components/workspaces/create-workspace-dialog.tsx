import { useId } from 'react';

import { FormMessage } from '@/components/auth/form-message';
import { CurrencySelect } from '@/components/workspaces/currency-select';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  useCreateWorkspaceForm,
  WORKSPACE_NAME_MAX_LENGTH,
} from '@/hooks/use-create-workspace-form';
import { copy } from '@/locales';

const t = copy.workspaces;

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateWorkspaceDialog({ open, onOpenChange }: CreateWorkspaceDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        {/* Mounted with the dialog, so closing it also resets the form. */}
        <CreateWorkspaceForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CreateWorkspaceForm({ onClose }: { onClose: () => void }) {
  const form = useCreateWorkspaceForm(onClose);
  const nameId = useId();
  const currencyId = useId();

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
    >
      <div className="flex flex-col gap-1">
        <DialogTitle>{t.create}</DialogTitle>
        <DialogDescription>{t.createDescription}</DialogDescription>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={nameId}>{t.nameLabel}</Label>
        <Input
          id={nameId}
          value={form.name}
          maxLength={WORKSPACE_NAME_MAX_LENGTH}
          placeholder={t.namePlaceholder}
          autoComplete="off"
          autoFocus
          disabled={form.isSubmitting}
          aria-invalid={form.error ? true : undefined}
          onChange={(event) => form.setName(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={currencyId}>{t.currencyLabel}</Label>
        <CurrencySelect
          id={currencyId}
          value={form.homeCurrency}
          disabled={form.isSubmitting}
          onChange={form.setHomeCurrency}
        />
      </div>

      {form.error && <FormMessage variant="error" title={t.createFailed} message={form.error} />}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={form.isSubmitting} onClick={onClose}>
          {t.cancel}
        </Button>
        <Button type="submit" disabled={form.isSubmitting}>
          {form.isSubmitting ? t.creating : t.createAction}
        </Button>
      </div>
    </form>
  );
}
