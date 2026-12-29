import { useState } from 'react';
import { addExercise, removeExercise, updateExercise, type Profile, type Exercise, type Muscle } from '../lib/data';
import { dayKey, formatDay } from '../lib/dates';
import { Field, Icon, useAction } from './common';
import { MUSCLE_CHOICES, MuscleIcon } from './MuscleIcon';
import { Select } from './Select';
import type { SaveProfile } from './Shell';

/** Adds a new exercise, or edits `exercise`. */
function ExerciseForm({ exercise, save, onDone }: { exercise?: Exercise; save: SaveProfile; onDone?: () => void }) {
  const [id, setId] = useState(() => exercise?.id ?? crypto.randomUUID());
  const [name, setName] = useState(exercise?.name ?? '');
  const [muscle, setMuscle] = useState<Muscle | ''>(exercise?.muscle ?? '');
  const { busy, error, submit } = useAction();

  const store = async () => {
    if (!muscle) throw new Error('Choose a muscle group.');
    const next = { id, name, muscle };
    if (exercise) await save((c) => updateExercise(c, next), 'Exercise updated');
    else {
      await save((c) => addExercise(c, next), `Added ${name.trim()}`);
      setId(crypto.randomUUID());
      setName('');
    }
    onDone?.();
  };

  return (
    <form onSubmit={submit(store)}>
      <fieldset disabled={busy}>
        <div className="pair">
          <Field label="Name" autoComplete="off" maxLength={60} required placeholder="Bench press" value={name} onValue={setName} />
          <Select label="Muscle group" value={muscle} groups={[{ options: MUSCLE_CHOICES }]} onChange={(m) => setMuscle(m as Muscle)} />
        </div>
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="primary">{busy ? 'Saving…' : exercise ? 'Save changes' : 'Add exercise'}</button>
          {exercise && (
            <button type="button" onClick={onDone}>
              Cancel
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
}

export function Exercises({ profile, save }: { profile: Profile; save: SaveProfile }) {
  const [editing, setEditing] = useState('');
  const [deleting, setDeleting] = useState('');
  const { busy, error, run } = useAction();

  const exercises = [...profile.exercises].sort((a, b) => a.name.localeCompare(b.name));

  const remove = (id: string) => {
    if (deleting !== id) return setDeleting(id);
    void run(() => save((c) => removeExercise(c, id), 'Exercise deleted'));
  };

  const describe = (id: string) => {
    const logs = profile.logs.filter((l) => l.exerciseId === id);
    const latest = logs.map((l) => l.performedAt).sort().at(-1);
    if (!latest) return 'No logs yet';
    return `${logs.length} ${logs.length === 1 ? 'log' : 'logs'}, last on ${formatDay(dayKey(new Date(latest)))}`;
  };

  return (
    <>
      <section className="card">
        <h2>New exercise</h2>
        <ExerciseForm save={save} />
      </section>
      {error && <p className="error">{error}</p>}
      {exercises.length > 0 && (
        <section className="card">
          <h2>Your exercises</h2>
          <ul>
            {exercises.map((e) => (
              <li key={e.id}>
                {editing === e.id ? (
                  <ExerciseForm exercise={e} save={save} onDone={() => setEditing('')} />
                ) : (
                  <div className="log">
                    <MuscleIcon muscle={e.muscle} />
                    <div>
                      <strong>{e.name}</strong>
                      <span className="tag">{e.muscle}</span>
                      <div className="figures">{describe(e.id)}</div>
                    </div>
                    <button className="icon-button" aria-label={`Edit ${e.name}`} onClick={() => setEditing(e.id)}>
                      <Icon name="edit" />
                    </button>
                    <button
                      className={deleting === e.id ? 'danger' : 'icon-button'}
                      aria-label={`Delete ${e.name}`}
                      disabled={busy}
                      onClick={() => remove(e.id)}
                      onBlur={() => setDeleting('')}
                    >
                      {deleting === e.id ? 'Delete with its logs?' : <Icon name="trash" />}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
