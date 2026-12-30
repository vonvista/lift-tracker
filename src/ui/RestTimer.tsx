import { useCallback, useEffect, useState } from 'react';
import { sounds, unlockAudio } from './sounds';

interface Rest {
  endsAt: number;
}

/** A countdown between sets, with beeps for the last three seconds. `start` must follow a tap. */
export function useRestTimer() {
  const [rest, setRest] = useState<Rest | null>(null);
  const [left, setLeft] = useState(0);

  const start = useCallback((seconds: number) => {
    unlockAudio();
    setLeft(seconds);
    setRest({ endsAt: Date.now() + seconds * 1000 });
  }, []);

  useEffect(() => {
    if (!rest) return;
    let last = 0;
    // Counts from the end time, so that a sleeping screen does not stretch the rest.
    const timer = window.setInterval(() => {
      const seconds = Math.ceil((rest.endsAt - Date.now()) / 1000);
      if (seconds > 0) {
        setLeft(seconds);
        if (seconds <= 3 && seconds !== last) sounds.countdown();
        last = seconds;
        return;
      }
      sounds.restOver();
      navigator.vibrate?.([200, 100, 200]);
      setRest(null);
    }, 200);
    return () => window.clearInterval(timer);
  }, [rest]);

  const adjust = (seconds: number) => {
    setLeft((l) => Math.max(0, l + seconds));
    setRest((r) => r && { endsAt: r.endsAt + seconds * 1000 });
  };

  const view = rest && (
    <div className="rest" role="timer" aria-label="Rest">
      <button type="button" onClick={() => adjust(-15)}>
        −15
      </button>
      <strong>
        Rest {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
      </strong>
      <button type="button" onClick={() => adjust(15)}>
        +15
      </button>
      <button type="button" onClick={() => setRest(null)}>
        Skip
      </button>
    </div>
  );

  return { start, view };
}
