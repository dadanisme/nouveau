import { Link } from '@tanstack/react-router';

import { AuthLayout } from '@/components/auth/auth-layout';
import { FormMessage } from '@/components/auth/form-message';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useResetPassword } from '@/hooks/use-reset-password';
import { copy } from '@/locales';

export function ResetPasswordForm() {
  const form = useResetPassword();
  const t = copy.resetPassword;

  if (form.isLoading) return null;

  if (!form.hasValidLink) {
    return (
      <AuthLayout heading={t.invalidHeading} subtitle={t.invalidSubtitle}>
        <div className="flex flex-col gap-3">
          <FormMessage variant="error" title={t.invalidTitle} message={t.invalidMessage} />
          <Button size="lg" asChild>
            <Link to="/forgot-password">{t.requestNew}</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  if (form.isUpdated) {
    return (
      <AuthLayout heading={t.heading} subtitle={t.subtitle}>
        <div className="flex flex-col gap-3">
          <FormMessage variant="info" title={t.updatedTitle} message={t.updatedMessage} />
          <Button size="lg" onClick={form.goToApp}>
            {t.continue}
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout heading={t.heading} subtitle={t.subtitle}>
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-password">{t.password}</Label>
          <PasswordInput
            id="new-password"
            autoComplete="new-password"
            autoFocus
            value={form.password}
            onChange={(event) => form.setPassword(event.target.value)}
            disabled={form.isSubmitting}
            visible={form.showPassword}
            onToggleVisible={form.toggleShowPassword}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirm-password">{t.confirmPassword}</Label>
          <PasswordInput
            id="confirm-password"
            autoComplete="new-password"
            value={form.confirmation}
            onChange={(event) => form.setConfirmation(event.target.value)}
            disabled={form.isSubmitting}
            visible={form.showPassword}
            onToggleVisible={form.toggleShowPassword}
          />
        </div>

        {form.error && <FormMessage variant="error" title={t.updateFailed} message={form.error} />}

        <Button type="submit" size="lg" disabled={form.isSubmitting}>
          {form.isSubmitting ? copy.common.pleaseWait : t.submit}
        </Button>
      </form>
    </AuthLayout>
  );
}
