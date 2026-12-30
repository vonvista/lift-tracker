import { Fragment } from 'react';
import { MUSCLE_OPTIONS, type Muscle } from '../lib/data';

/** Parts of the figure, as strokes (limbs) or filled shapes. */
const HEAD = 'M12 1a3 3 0 1 1 0 6a3 3 0 1 1 0-6z';
const TORSO = 'M7 8h10l-1.5 9h-7z';
const HIPS = 'M8.5 17h7l.5 3.5H8z';
const UPPER_ARMS = 'M6.3 9.5L5 14.5M17.7 9.5L19 14.5';
const FOREARMS = 'M4.8 15.5L3.8 20M19.2 15.5L20.2 20';
const THIGHS = 'M10 21.5L9.5 25M14 21.5L14.5 25';
const SHINS = 'M9.4 26L9.2 30.5M14.6 26L14.8 30.5';

const SHAPES: Partial<Record<Muscle, string>> = {
  Chest: 'M8 9h3.6v3.6L8.6 12zM16 9h-3.6v3.6l3-.6z',
  Back: 'M7.5 8.5h9L13 17h-2z',
  Shoulders: 'M4.8 10a2.2 2.2 0 1 1 4.4 0a2.2 2.2 0 1 1-4.4 0zM14.8 10a2.2 2.2 0 1 1 4.4 0a2.2 2.2 0 1 1-4.4 0z',
  Core: 'M9.8 12h4.4l-.4 5h-3.6z',
  Glutes: HIPS,
};

const STROKES: Partial<Record<Muscle, string>> = {
  Biceps: UPPER_ARMS,
  Triceps: UPPER_ARMS,
  Forearms: FOREARMS,
  Quads: THIGHS,
  Hamstrings: THIGHS,
  Calves: SHINS,
};

const SEEN_FROM_BEHIND: readonly Muscle[] = ['Back', 'Triceps', 'Glutes', 'Hamstrings', 'Calves'];

/** A figure with `muscle` highlighted, along with any in `also`. */
export function MuscleIcon({ muscle, also = [] }: { muscle: Muscle; also?: readonly Muscle[] }) {
  const worked = [...new Set([muscle, ...also])];
  const all = worked.includes('Full body');
  return (
    <svg className={all ? 'muscle-icon full' : 'muscle-icon'} viewBox="0 0 24 32" aria-hidden="true">
      <g className="body">
        <path d={HEAD + TORSO + HIPS} />
        <path className="limb" d={UPPER_ARMS + FOREARMS + THIGHS + SHINS} />
      </g>
      {worked.map((m) => (
        <Fragment key={m}>
          {SHAPES[m] && <path className="target" d={SHAPES[m]} />}
          {STROKES[m] && <path className="target limb" d={STROKES[m]} />}
        </Fragment>
      ))}
      {SEEN_FROM_BEHIND.includes(muscle) && <path className="spine" d="M12 8.5v12" />}
    </svg>
  );
}

/** The muscle groups as dropdown options, each with its icon. */
export const MUSCLE_CHOICES = MUSCLE_OPTIONS.map((o) => ({ ...o, icon: <MuscleIcon muscle={o.value} /> }));
