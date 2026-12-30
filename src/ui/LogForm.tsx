import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { addLogs, DEFAULT_REST, type Journal, type Routine } from '../lib/data';
import { atDay, dayKey } from '../lib/dates';
import { Field, Icon, useAction } from './common';
import { fromRoutine, newDraft, toEntry, withSupersets, type Draft } from './entry';
import { EntryFields } from './EntryFields';
import type { SaveJournal } from './Shell';

/** Each user has their own unsaved workout. */
const storageKey = (userId: string) => `lift-workout:${userId}`;

const hasEntries = (drafts: Draft[]) => drafts.some((d) => d.exerciseId || d.sets.some((s) => s.weight || s.reps));

interface Workout {
  day: string;
  drafts: Draft[];
}

/** An unsaved workout survives locking and reloading, until the tab is closed. */
function restore(userId: string, journal: Journal): Workout {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(userId)) ?? '') as Workout;
    // Ignore a workout left by an older version, which had no list of sets.
    if (saved.day && saved.drafts.length && saved.drafts.every((d) => Array.isArray(d.sets))) return saved;
  } catch {
    // Nothing saved.
  }
  return { day: dayKey(new Date()), drafts: [newDraft(journal.unit)] };
}

export function LogForm({
  userId,
  journal,
  save,
  onRest,
  onAddExercise,
}: {
  userId: string;
  journal: Journal;
  save: SaveJournal;
  onRest: (seconds: number) => void;
  onAddExercise: () => void;
}) {
  const [replacing, setReplacing] = useState('');
  const [workout, setWorkout] = useState(() => restore(userId, journal));
  const { day, drafts } = workout;
  const { busy, error, submit } = useAction();

  useEffect(() => {
    const started = hasEntries(drafts);
    if (started) sessionStorage.setItem(storageKey(userId), JSON.stringify(workout));
    else sessionStorage.removeItem(storageKey(userId));
  }, [workout, drafts, userId]);

  const setDrafts = (next: (drafts: Draft[]) => Draft[]) => setWorkout((w) => ({ ...w, drafts: next(w.drafts) }));

  const saveWorkout = async () => {
    const entries = withSupersets(drafts.map((d) => toEntry(d, journal)), drafts);
    const performedAt = atDay(day, new Date());
    const count = entries.length === 1 ? '1 exercise' : `${entries.length} exercises`;
    await save((c) => addLogs(c, performedAt, entries), `Saved ${count}`);
    sessionStorage.removeItem(storageKey(userId));
    setWorkout({ day: dayKey(new Date()), drafts: [newDraft(journal.unit)] });
  };

  // Starting a routine over typed numbers takes a second tap.
  const startRoutine = (routine: Routine) => {
    if (hasEntries(drafts) && replacing !== routine.id) return setReplacing(routine.id);
    setReplacing('');
    setDrafts(() => fromRoutine(routine, journal));
  };

  /** In a superset, the rest comes after its last exercise. */
  const rest = (index: number) => {
    if (drafts[index + 1]?.linked) return;
    const seconds = journal.exercises.find((e) => e.id === drafts[index]?.exerciseId)?.rest ?? DEFAULT_REST;
    if (seconds) onRest(seconds);
  };

  if (journal.exercises.length === 0) {
    return (
      <section className="card">
        <h2>Add an exercise first</h2>
        <p className="hint">Pick some from the library, or make your own. After that you log sets against them.</p>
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

        {journal.routines.length > 0 && (
          <div className="chips" role="group" aria-label="Start a routine">
            <span className="hint">Start a routine</span>
            {journal.routines.map((r) => (
              <button type="button" key={r.id} className="chip" onClick={() => startRoutine(r)} onBlur={() => setReplacing('')}>
                {replacing === r.id ? `Replace with ${r.name}?` : r.name}
              </button>
            ))}
          </div>
        )}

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
              {i > 0 && (
                <label className="check">
                  <input type="checkbox" checked={draft.linked} onChange={(e) => setDrafts((all) => all.map((d) => (d.id === draft.id ? { ...d, linked: e.target.checked } : d)))} />
                  Superset with exercise {i}
                </label>
              )}
              <EntryFields draft={draft} journal={journal} autofill onDone={() => rest(i)} onChange={(next) => setDrafts((all) => all.map((d) => (d.id === next.id ? next : d)))} />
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
