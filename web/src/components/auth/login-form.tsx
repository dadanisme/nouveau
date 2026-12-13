import { Link } from '@tanstack/react-router';

import { AuthLayout } from '@/components/auth/auth-layout';
import { AppleIcon } from '@/components/auth/apple-icon';
import { FormMessage } from '@/components/auth/form-message';
import { GoogleIcon } from '@/components/auth/google-icon';
import { PasswordInput } from '@/components/auth/password-input';
import { ResendVerification } from '@/components/auth/resend-verification';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLoginForm } from '@/hooks/use-login-form';
import { APPLE_SIGNIN_ENABLED } from '@/lib/features';
import { copy } from '@/locales';

export function LoginForm() {
  const form = useLoginForm();

  return (
    <AuthLayout heading={copy.login.heading} subtitle={copy.login.subtitle}>
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">{copy.login.email}</Label>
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
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between">
            <Label htmlFor="password">{copy.login.password}</Label>
            <Link
              to="/forgot-password"
              className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {copy.login.forgotPassword}
            </Link>
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            value={form.password}
            onChange={(event) => form.setPassword(event.target.value)}
            disabled={form.isSubmitting}
            visible={form.showPassword}
            onToggleVisible={form.toggleShowPassword}
          />
        </div>

        {form.error && (
          <FormMessage variant="error" title={copy.login.signInFailed} message={form.error} />
        )}
        {form.unconfirmedEmail && (
          <ResendVerification
            key={form.unconfirmedEmail}
            email={form.unconfirmedEmail}
            source="login"
          />
        )}

        <Button type="submit" size="lg" disabled={form.isSubmitting}>
          {form.isSubmitting ? copy.common.pleaseWait : copy.login.signIn}
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {copy.login.orContinueWith}
        <span className="h-px flex-1 bg-border" />
      </div>

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full bg-card"
        onClick={form.submitGoogle}
        disabled={form.isSubmitting}
      >
        <GoogleIcon className="size-4" />
        {copy.login.signInWithGoogle}
      </Button>

      {APPLE_SIGNIN_ENABLED && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="mt-3 w-full bg-card"
          onClick={form.submitApple}
          disabled={form.isSubmitting}
        >
          <AppleIcon className="size-4" />
          {copy.login.signInWithApple}
        </Button>
      )}

      <p className="mt-6 text-center text-muted-foreground">
        {copy.login.noAccount}{' '}
        <Link
          to="/signup"
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {copy.login.signUp}
        </Link>
      </p>
    </AuthLayout>
  );
}
