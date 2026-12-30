/** Small sounds made on the spot, so that there are no audio files to load. */
const MUTE_KEY = 'lift-muted';

let audio: AudioContext | undefined;

export const isMuted = () => localStorage.getItem(MUTE_KEY) === '1';
export const setMuted = (muted: boolean) => localStorage.setItem(MUTE_KEY, muted ? '1' : '0');

/** Browsers only allow sound after a tap, so call this from one before sounds that come later. */
export function unlockAudio() {
  audio ??= new AudioContext();
  void audio.resume();
}

/** Frequency in Hz, then when it starts and how long it lasts, in seconds. */
type Note = [number, number, number];

function play(notes: Note[], type: OscillatorType = 'sine', level = 0.18) {
  if (isMuted() || !audio) return;
  const now = audio.currentTime;
  for (const [frequency, at, length] of notes) {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = type;
    tone.frequency.value = frequency;
    // Fades in and out, so that the note does not click.
    volume.gain.setValueAtTime(0.0001, now + at);
    volume.gain.exponentialRampToValueAtTime(level, now + at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
    tone.connect(volume).connect(audio.destination);
    tone.start(now + at);
    tone.stop(now + at + length);
  }
}

export const sounds = {
  tick: () => play([[660, 0, 0.08], [990, 0.06, 0.1]]),
  countdown: () => play([[740, 0, 0.12]]),
  restOver: () => play([[784, 0, 0.18], [1047, 0.18, 0.18], [1319, 0.36, 0.45]], 'triangle', 0.3),
  fanfare: () =>
    play(
      [
        [523, 0, 0.14], [659, 0.14, 0.14], [784, 0.28, 0.14], [1047, 0.42, 0.3],
        [784, 0.74, 0.12], [1047, 0.88, 0.8], [659, 0.88, 0.8], [784, 0.88, 0.8],
      ],
      'triangle',
      0.2,
    ),
};
