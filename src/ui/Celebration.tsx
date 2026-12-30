import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import type { RecordKind } from '../lib/pr';
import { Icon } from './common';
import { sounds } from './sounds';

export interface Win {
  name: string;
  kind: RecordKind;
  /** For example "185 lb × 5". */
  figures: string;
}

const COLOURS = ['#f7b500', '#2f6feb', '#e5484d', '#30a46c', '#8e4ec6'];
const PIECES = 90;

/** Where each piece of confetti flies. Spread by index, which looks random enough. */
const confetti = Array.from({ length: PIECES }, (_, i) => {
  const angle = (i * 137.5 * Math.PI) / 180;
  const reach = 140 + ((i * 53) % 260);
  return {
    x: Math.cos(angle) * reach,
    y: Math.sin(angle) * reach * 0.8 - 80,
    turn: ((i * 97) % 720) - 360,
    colour: COLOURS[i % COLOURS.length]!,
  };
});

function Overlay({ wins, onClose }: { wins: Win[]; onClose: () => void }) {
  const still = useReducedMotion();

  useEffect(() => {
    const timer = window.setTimeout(onClose, 4500);
    return () => window.clearTimeout(timer);
  }, [wins, onClose]);

  return (
    <motion.button type="button" className="celebration" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {!still &&
        confetti.map((c, i) => (
          <motion.i
            key={i}
            aria-hidden="true"
            style={{ background: c.colour }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            animate={{ x: c.x, y: [0, c.y, c.y + 320], opacity: [1, 1, 0], rotate: c.turn }}
            transition={{ duration: 2.4, ease: 'easeOut', delay: (i % 6) * 0.04 }}
          />
        ))}
      <motion.span
        className="trophy-card"
        role="alert"
        initial={still ? false : { scale: 0.4, rotate: -8 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14 }}
      >
        <motion.span className="trophy" animate={still ? {} : { rotate: [0, -12, 12, -8, 8, 0] }} transition={{ duration: 0.9, delay: 0.3 }}>
          <Icon name="trophy" />
        </motion.span>
        <strong>New personal record!</strong>
        {wins.map((w) => (
          <span key={w.name} className="win">
            <b>{w.name}</b>
            {w.figures}
            <small>{w.kind === 'weight' ? 'Heaviest ever' : 'Best estimated 1RM'}</small>
          </span>
        ))}
        <span className="hint">Tap to close</span>
      </motion.span>
    </motion.button>
  );
}

export function useCelebration() {
  const [wins, setWins] = useState<Win[]>([]);
  const close = useCallback(() => setWins([]), []);
  const celebrate = useCallback((next: Win[]) => {
    if (next.length === 0) return;
    sounds.fanfare();
    navigator.vibrate?.([100, 60, 100, 60, 300]);
    setWins(next);
  }, []);
  const view = <AnimatePresence>{wins.length > 0 && <Overlay wins={wins} onClose={close} />}</AnimatePresence>;
  return { celebrate, view };
}
