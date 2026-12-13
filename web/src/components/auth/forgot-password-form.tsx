import { Link } from '@tanstack/react-router';

import { AuthLayout } from '@/components/auth/auth-layout';
import { FormMessage } from '@/components/auth/form-message';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForgotPassword } from '@/hooks/use-forgot-password';
import { copy } from '@/locales';
import { interpolate } from '@/utils/string';

export function ForgotPasswordForm() {
  const form = useForgotPassword();
  const t = copy.forgotPassword;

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
          <Label htmlFor="email">{t.email}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            className="bg-card"
            value={form.email}
            onChange={(event) => form.setEmail(event.target.value)}
            disabled={form.isSubmitting}
          />
        </div>

        {form.error && <FormMessage variant="error" title={t.sendFailed} message={form.error} />}
        {form.sent && <FormMessage variant="info" title={t.sentTitle} message={t.sentMessage} />}

        <Button type="submit" size="lg" disabled={form.isSubmitting || form.isCoolingDown}>
          {form.isSubmitting
            ? copy.common.pleaseWait
            : form.isCoolingDown
              ? interpolate(t.resendIn, { seconds: form.cooldownRemaining })
              : form.sent
                ? t.resend
                : t.send}
        </Button>
      </form>

      <p className="mt-6 text-center">
        <Link
          to="/login"
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {t.backToSignIn}
        </Link>
      </p>
    </AuthLayout>
  );
}
