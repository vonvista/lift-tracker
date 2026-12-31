import { MUSCLE_OPTIONS, type Muscle } from '../lib/data';

/** A block of the figure: x, y, width, height. */
type Block = readonly [number, number, number, number];

/** Both of a left and right pair, mirrored about the middle. */
const pair = (x: number, y: number, width: number, height: number): Block[] => [
  [x, y, width, height],
  [24 - x - width, y, width, height],
];

const HEAD: Block = [9.5, 0, 5, 5];
const SHOULDERS = pair(3.75, 6, 4, 3.5);
const UPPER_ARMS = pair(3.75, 10.25, 3, 6);
const FOREARMS = pair(2.75, 17, 3, 6);
const CHEST = pair(8.5, 6, 3.25, 4.5);
const ABS = [11.25, 13.5, 15.75].flatMap((y) => pair(9.25, y, 2.5, 1.75));
const BACK = pair(8.5, 6, 3.25, 11.5);
const HIPS: Block = [8.5, 18.25, 7, 3];
const GLUTES = pair(8.5, 18.25, 3.25, 3);
const THIGHS = pair(8.5, 22, 3.25, 5);
const CALVES = pair(9, 27.75, 2.75, 4.25);

interface Part {
  blocks: readonly Block[];
  /** The muscle groups that light it up. */
  muscles: readonly Muscle[];
}

const LIMBS: Part[] = [
  { blocks: [HEAD], muscles: [] },
  { blocks: SHOULDERS, muscles: ['Shoulders'] },
  { blocks: UPPER_ARMS, muscles: ['Biceps', 'Triceps'] },
  { blocks: FOREARMS, muscles: ['Forearms'] },
  { blocks: THIGHS, muscles: ['Quads', 'Hamstrings'] },
  { blocks: CALVES, muscles: ['Calves'] },
];
const FRONT: Part[] = [
  ...LIMBS,
  { blocks: CHEST, muscles: ['Chest'] },
  { blocks: ABS, muscles: ['Core'] },
  { blocks: [HIPS], muscles: ['Glutes'] },
];
const REAR: Part[] = [...LIMBS, { blocks: BACK, muscles: ['Back', 'Core'] }, { blocks: GLUTES, muscles: ['Glutes'] }];

const SEEN_FROM_BEHIND: readonly Muscle[] = ['Back', 'Triceps', 'Glutes', 'Hamstrings', 'Calves'];

/** A figure with `muscle` lit, and any in `also` more faintly. It faces the way `muscle` is seen. */
export function MuscleIcon({ muscle, also = [] }: { muscle: Muscle; also?: readonly Muscle[] }) {
  const tone = ({ muscles }: Part) => {
    if (muscle === 'Full body' || muscles.includes(muscle)) return 'target';
    if (also.includes('Full body') || muscles.some((m) => also.includes(m))) return 'also';
    return undefined;
  };
  return (
    <svg className="muscle-icon" viewBox="0 0 24 32" aria-hidden="true">
      {(SEEN_FROM_BEHIND.includes(muscle) ? REAR : FRONT).flatMap((part) =>
        part.blocks.map(([x, y, width, height]) => <rect key={`${x}-${y}`} className={tone(part)} x={x} y={y} width={width} height={height} />),
      )}
    </svg>
  );
}

/** The muscle groups as dropdown options, each with its icon. */
export const MUSCLE_CHOICES = MUSCLE_OPTIONS.map((o) => ({ ...o, icon: <MuscleIcon muscle={o.value} /> }));
