import { useEffect, useState } from 'react';
import { AtmosphereClock, periodAt } from '@/services/atmosphere/atmosphere';
import type { AtmospherePeriod, AtmospherePreference } from '@/types/settings.types';

/**
 * The room's light. `auto` follows the local clock and changes by itself at 05:00, 11:00, 17:00
 * and 21:00 while the app stays open (one timer aimed at the next change, rechecked when the tab
 * becomes visible or focused again, since timers are delayed in background tabs and in sleep).
 */
export function useAtmosphere(preference: AtmospherePreference): AtmospherePeriod {
  const [auto, setAuto] = useState<AtmospherePeriod>(() => periodAt(new Date()));

  useEffect(() => {
    const clock = new AtmosphereClock(setAuto);
    clock.start();
    const recheck = () => {
      if (document.visibilityState === 'visible') clock.recheck();
    };
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
      clock.stop();
    };
  }, []);

  return preference === 'auto' ? auto : preference;
}
