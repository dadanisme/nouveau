import { useCallback, useEffect, useState } from 'react';

import { RESEND_COOLDOWN_SECONDS, tickCooldown } from '@/utils/auth';

/** A seconds countdown that blocks "send again" buttons. `start()` arms it. */
export function useCooldown(seconds = RESEND_COOLDOWN_SECONDS) {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRemaining(tickCooldown), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  const start = useCallback(() => setRemaining(seconds), [seconds]);

  return { remaining, isActive: remaining > 0, start };
}
