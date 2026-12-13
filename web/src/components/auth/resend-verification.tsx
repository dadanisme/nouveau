import { FormMessage } from '@/components/auth/form-message';
import { Button } from '@/components/ui/button';
import { useResendVerification } from '@/hooks/use-resend-verification';
import { copy } from '@/locales';
import { interpolate } from '@/utils/string';

interface ResendVerificationProps {
  email: string;
  /** Which screen shows it, for analytics. */
  source: 'login' | 'signup';
}

export function ResendVerification({ email, source }: ResendVerificationProps) {
  const resend = useResendVerification(email, source);
  const blocked = resend.isSending || resend.isCoolingDown;

  return (
    <div className="flex flex-col gap-3">
      {resend.isSent && (
        <FormMessage
          variant="info"
          title={copy.resendVerification.sentTitle}
          message={copy.resendVerification.sentMessage}
        />
      )}
      {resend.errorMessage && (
        <FormMessage
          variant="error"
          title={copy.resendVerification.failedTitle}
          message={resend.errorMessage}
        />
      )}
      <Button type="button" variant="outline" size="lg" disabled={blocked} onClick={resend.resend}>
        {resend.isSending
          ? copy.resendVerification.sending
          : resend.isCoolingDown
            ? interpolate(copy.resendVerification.resendIn, { seconds: resend.cooldownRemaining })
            : copy.resendVerification.resend}
      </Button>
    </div>
  );
}
