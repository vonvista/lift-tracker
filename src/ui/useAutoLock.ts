import { useEffect } from 'react';
import { IDLE_LOCK_MS } from '../config';

/** Locks after inactivity. Compares timestamps so that a sleeping device also locks. */
export function useAutoLock(lock: (notice: string) => void) {
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (Date.now() - last >= IDLE_LOCK_MS) lock('Locked after inactivity.');
    };
    const activity = () => {
      check();
      last = Date.now();
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll'];
    events.forEach((name) => window.addEventListener(name, activity, { passive: true }));
    document.addEventListener('visibilitychange', check);
    const timer = window.setInterval(check, 5000);
    return () => {
      events.forEach((name) => window.removeEventListener(name, activity));
      document.removeEventListener('visibilitychange', check);
      window.clearInterval(timer);
    };
  }, [lock]);
}
