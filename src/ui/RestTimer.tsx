import { useCallback, useEffect, useRef, useState } from 'react';

interface Rest {
  endsAt: number;
  total: number;
}

function beep(audio: AudioContext) {
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = 880;
  volume.gain.value = 0.15;
  tone.connect(volume).connect(audio.destination);
  tone.start();
  tone.stop(audio.currentTime + 0.4);
}

/** A countdown between sets. `start` must be called from a tap, so that it may beep later. */
export function useRestTimer() {
  const [rest, setRest] = useState<Rest | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const audio = useRef<AudioContext>(null);

  const start = useCallback((seconds: number) => {
    audio.current ??= new AudioContext();
    void audio.current.resume();
    setNow(Date.now());
    setRest({ endsAt: Date.now() + seconds * 1000, total: seconds });
  }, []);

  useEffect(() => {
    if (!rest) return;
    // Counts from the end time, so that a sleeping screen does not stretch the rest.
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() < rest.endsAt) return;
      if (audio.current) beep(audio.current);
      navigator.vibrate?.([200, 100, 200]);
      setRest(null);
    }, 250);
    return () => window.clearInterval(timer);
  }, [rest]);

  const left = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0;
  const adjust = (seconds: number) => setRest((r) => r && { ...r, endsAt: r.endsAt + seconds * 1000 });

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
