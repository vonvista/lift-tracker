import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { addLogs, type Journal } from '../lib/data';
import { atDay, dayKey } from '../lib/dates';
import { Field, Icon, useAction } from './common';
import { newDraft, toEntry, type Draft } from './entry';
import { EntryFields } from './EntryFields';
import type { SaveJournal } from './Shell';

/** Each user has their own unsaved workout. */
const storageKey = (userId: string) => `lift-workout:${userId}`;

interface Workout {
  day: string;
  drafts: Draft[];
}

/** An unsaved workout survives locking and reloading, until the tab is closed. */
function restore(userId: string, journal: Journal): Workout {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(userId)) ?? '') as Workout;
    if (saved.day && saved.drafts.length) return saved;
  } catch {
    // Nothing saved.
  }
  return { day: dayKey(new Date()), drafts: [newDraft(journal.unit)] };
}

export function LogForm({ userId, journal, save, onAddExercise }: { userId: string; journal: Journal; save: SaveJournal; onAddExercise: () => void }) {
  const [workout, setWorkout] = useState(() => restore(userId, journal));
  const { day, drafts } = workout;
  const { busy, error, submit } = useAction();

  useEffect(() => {
    const started = drafts.some((d) => d.exerciseId || d.weight || d.reps);
    if (started) sessionStorage.setItem(storageKey(userId), JSON.stringify(workout));
    else sessionStorage.removeItem(storageKey(userId));
  }, [workout, drafts, userId]);

  const setDrafts = (next: (drafts: Draft[]) => Draft[]) => setWorkout((w) => ({ ...w, drafts: next(w.drafts) }));

  const saveWorkout = async () => {
    const entries = drafts.map((d) => toEntry(d, journal));
    const performedAt = atDay(day, new Date());
    const count = entries.length === 1 ? '1 exercise' : `${entries.length} exercises`;
    await save((c) => addLogs(c, performedAt, entries), `Saved ${count}`);
    sessionStorage.removeItem(storageKey(userId));
    setWorkout({ day: dayKey(new Date()), drafts: [newDraft(journal.unit)] });
  };

  if (journal.exercises.length === 0) {
    return (
      <section className="card">
        <h2>Add an exercise first</h2>
        <p className="hint">Each exercise is set up once. After that you log weights and reps against it.</p>
        <button type="button" className="primary" onClick={onAddExercise}>
          Add an exercise
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={submit(saveWorkout)}>
      <fieldset disabled={busy}>
        <div className="card">
          <Field label="Date" type="date" required max={dayKey(new Date())} value={day} onValue={(value) => setWorkout((w) => ({ ...w, day: value }))} />
        </div>

        <AnimatePresence initial={false}>
          {drafts.map((draft, i) => (
            <motion.section
              key={draft.id}
              className="card"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
            >
              <div className="row">
                <h2>Exercise {i + 1}</h2>
                {drafts.length > 1 && (
                  <button type="button" className="icon-button" aria-label={`Remove exercise ${i + 1}`} onClick={() => setDrafts((all) => all.filter((d) => d.id !== draft.id))}>
                    <Icon name="close" />
                  </button>
                )}
              </div>
              <EntryFields draft={draft} journal={journal} autofill onChange={(next) => setDrafts((all) => all.map((d) => (d.id === next.id ? next : d)))} />
            </motion.section>
          ))}
        </AnimatePresence>

        <button type="button" className="dashed" onClick={() => setDrafts((all) => [...all, newDraft(journal.unit)])}>
          + Add another exercise
        </button>
        {error && <p className="error">{error}</p>}
        <motion.button className="primary large" whileTap={{ scale: 0.97 }}>
          {busy ? 'Saving…' : 'Save workout'}
        </motion.button>
      </fieldset>
    </form>
  );
}
