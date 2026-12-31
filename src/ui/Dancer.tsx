import { useEffect, useState } from 'react';
import { poseAt } from './dance';

type Point = [number, number];

/** A flat block from one joint to the next. */
function Limb({ from, to, width, tone }: { from: Point; to: Point; width: number; tone?: string }) {
  return <line className={tone} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} strokeWidth={width} />;
}

/** A block figure, like the muscle icons, dancing through a list of poses. */
export function Dancer() {
  const [pose, setPose] = useState(() => poseAt(0));

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let request = 0;
    let start: number | undefined;
    // Once per screen refresh, and by the clock, so the speed is the same on any screen.
    const step = (now: number) => {
      start ??= now;
      setPose(poseAt(now - start));
      request = window.requestAnimationFrame(step);
    };
    request = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(request);
  }, []);

  const at = (i: number): Point => [pose[i * 2]!, pose[i * 2 + 1]!];
  const [head, shoulderA, elbowA, handA, shoulderB, elbowB, handB, hips, kneeA, footA, kneeB, footB] = [
    at(0), at(1), at(2), at(3), at(4), at(5), at(6), at(7), at(8), at(9), at(10), at(11),
  ];
  const chest: Point = [(shoulderA[0] + shoulderB[0]) / 2, (shoulderA[1] + shoulderB[1]) / 2];
  const waist: Point = [(chest[0] + hips[0]) / 2, (chest[1] + hips[1]) / 2];

  const leg = (side: number, knee: Point, foot: Point) => (
    <>
      <Limb from={[hips[0] + side * 7, hips[1]]} to={knee} width={12} tone="slate" />
      <Limb from={knee} to={foot} width={10} />
    </>
  );
  const arm = (shoulder: Point, elbow: Point, hand: Point) => (
    <>
      <Limb from={shoulder} to={elbow} width={9} tone="greige" />
      <Limb from={elbow} to={hand} width={8} />
      <rect className="slate" x={shoulder[0] - 6} y={shoulder[1] - 5} width={12} height={10} />
    </>
  );

  return (
    <svg className="dancer" viewBox="54 0 116 156" aria-hidden="true">
      {leg(-1, kneeA, footA)}
      {leg(1, kneeB, footB)}
      <Limb from={chest} to={waist} width={24} tone="slate" />
      <Limb from={waist} to={hips} width={18} tone="greige" />
      <rect x={hips[0] - 12} y={hips[1] - 5} width={24} height={10} />
      <rect x={head[0] - 9} y={head[1] - 9} width={18} height={18} />
      {arm(shoulderA, elbowA, handA)}
      {arm(shoulderB, elbowB, handB)}
    </svg>
  );
}
