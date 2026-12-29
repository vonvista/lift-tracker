import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { addLogs, type Profile } from '../lib/data';
import { atDay, dayKey } from '../lib/dates';
import { Field, Icon, useAction } from './common';
import { newDraft, toEntry, type Draft } from './entry';
import { EntryFields } from './EntryFields';
import type { SaveProfile } from './Shell';

/** Each profile has its own unsaved workout. */
const storageKey = (profileId: string) => `lift-workout:${profileId}`;

interface Workout {
  day: string;
  drafts: Draft[];
}

/** An unsaved workout survives locking and reloading, until the tab is closed. */
function restore(profile: Profile): Workout {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(profile.id)) ?? '') as Workout;
    if (saved.day && saved.drafts.length) return saved;
  } catch {
    // Nothing saved.
  }
  return { day: dayKey(new Date()), drafts: [newDraft(profile.unit)] };
}

export function LogForm({ profile, save, onAddExercise }: { profile: Profile; save: SaveProfile; onAddExercise: () => void }) {
  const [workout, setWorkout] = useState(() => restore(profile));
  const { day, drafts } = workout;
  const { busy, error, submit } = useAction();

  useEffect(() => {
    const started = drafts.some((d) => d.exerciseId || d.weight || d.reps);
    if (started) sessionStorage.setItem(storageKey(profile.id), JSON.stringify(workout));
    else sessionStorage.removeItem(storageKey(profile.id));
  }, [workout, drafts, profile.id]);

  const setDrafts = (next: (drafts: Draft[]) => Draft[]) => setWorkout((w) => ({ ...w, drafts: next(w.drafts) }));

  const saveWorkout = async () => {
    const entries = drafts.map((d) => toEntry(d, profile));
    const performedAt = atDay(day, new Date());
    const count = entries.length === 1 ? '1 exercise' : `${entries.length} exercises`;
    await save((c) => addLogs(c, performedAt, entries), `Saved ${count}`);
    sessionStorage.removeItem(storageKey(profile.id));
    setWorkout({ day: dayKey(new Date()), drafts: [newDraft(profile.unit)] });
  };

  if (profile.exercises.length === 0) {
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
              <EntryFields draft={draft} profile={profile} autofill onChange={(next) => setDrafts((all) => all.map((d) => (d.id === next.id ? next : d)))} />
            </motion.section>
          ))}
        </AnimatePresence>

        <button type="button" className="dashed" onClick={() => setDrafts((all) => [...all, newDraft(profile.unit)])}>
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
