import { useState } from 'react';
import { addExercise, MUSCLES, musclesOf, removeExercise, updateExercise, type Journal, type Exercise, type Muscle } from '../lib/data';
import { dayKey, formatDay } from '../lib/dates';
import { Field, Icon, Segmented, useAction } from './common';
import type { LibraryExercise } from '../lib/library';
import { Library } from './Library';
import { MUSCLE_CHOICES, MuscleIcon } from './MuscleIcon';
import { Select } from './Select';
import type { SaveJournal } from './Shell';

/** Adds a new exercise, or edits `exercise`. A new one can start from the library, given `existing`. */
function ExerciseForm({ exercise, existing, save, onDone }: { exercise?: Exercise; existing?: Exercise[]; save: SaveJournal; onDone?: () => void }) {
  const [id, setId] = useState(() => exercise?.id ?? crypto.randomUUID());
  const [name, setName] = useState(exercise?.name ?? '');
  const [muscle, setMuscle] = useState<Muscle | ''>(exercise?.muscle ?? '');
  const [compound, setCompound] = useState(Boolean(exercise?.secondary));
  const [secondary, setSecondary] = useState<Muscle[]>(exercise?.secondary ?? []);
  const { busy, error, submit } = useAction();

  const others = secondary.filter((m) => m !== muscle);
  const toggle = (m: Muscle) => setSecondary((all) => (all.includes(m) ? all.filter((x) => x !== m) : [...all, m]));

  const use = (from: LibraryExercise) => {
    setName(from.name);
    setMuscle(from.muscle);
    setCompound(Boolean(from.secondary));
    setSecondary(from.secondary ?? []);
  };

  const store = async () => {
    if (!muscle) throw new Error('Choose a muscle group.');
    if (compound && others.length === 0) throw new Error('Choose at least one other muscle group, or pick Isolation.');
    const next = { id, name, muscle, ...(compound && { secondary: others }) };
    if (exercise) await save((c) => updateExercise(c, next), 'Exercise updated');
    else {
      await save((c) => addExercise(c, next), `Added ${name.trim()}`);
      setId(crypto.randomUUID());
      setName('');
      setCompound(false);
      setSecondary([]);
    }
    onDone?.();
  };

  return (
    <form onSubmit={submit(store)}>
      <fieldset disabled={busy}>
        {existing && <Library exercises={existing} onUse={use} />}
        <Segmented
          label="Type of exercise"
          value={compound ? 'compound' : 'isolation'}
          options={[['isolation', 'Isolation'], ['compound', 'Compound']]}
          onChange={(type) => setCompound(type === 'compound')}
        />
        <div className="pair">
          <Field label="Name" autoComplete="off" maxLength={60} required placeholder="Bench press" value={name} onValue={setName} />
          <Select required label={compound ? 'Main muscle group' : 'Muscle group'} value={muscle} groups={[{ options: MUSCLE_CHOICES }]} onChange={(m) => setMuscle(m as Muscle)} />
        </div>
        {compound && (
          <div className="chips" role="group" aria-label="Other muscle groups">
            <span className="hint">
              Also works <b className="required">*</b> pick at least one
            </span>
            {MUSCLES.filter((m) => m !== muscle).map((m) => (
              <button type="button" key={m} className="chip" aria-pressed={secondary.includes(m)} onClick={() => toggle(m)}>
                {m}
              </button>
            ))}
          </div>
        )}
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

export function Exercises({ journal, save }: { journal: Journal; save: SaveJournal }) {
  const [editing, setEditing] = useState('');
  const [deleting, setDeleting] = useState('');
  const { busy, error, run } = useAction();

  const exercises = [...journal.exercises].sort((a, b) => a.name.localeCompare(b.name));

  const remove = (id: string) => {
    if (deleting !== id) return setDeleting(id);
    void run(() => save((c) => removeExercise(c, id), 'Exercise deleted'));
  };

  const describe = (id: string) => {
    const logs = journal.logs.filter((l) => l.exerciseId === id);
    const latest = logs.map((l) => l.performedAt).sort().at(-1);
    if (!latest) return 'No logs yet';
    return `${logs.length} ${logs.length === 1 ? 'log' : 'logs'}, last on ${formatDay(dayKey(new Date(latest)))}`;
  };

  return (
    <>
      <section className="card">
        <h2>New exercise</h2>
        <ExerciseForm existing={journal.exercises} save={save} />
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
                    <MuscleIcon muscle={e.muscle} also={e.secondary} />
                    <div>
                      <strong>{e.name}</strong>
                      {musclesOf(e).map((m) => (
                        <span key={m} className="tag">{m}</span>
                      ))}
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
