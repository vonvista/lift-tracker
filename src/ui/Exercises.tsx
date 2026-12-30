import { useState } from 'react';
import { addExercise, DEFAULT_REST, MUSCLES, musclesOf, removeExercise, updateExercise, type Journal, type Exercise, type Muscle } from '../lib/data';
import { dayKey, formatDay } from '../lib/dates';
import { Field, Icon, Segmented, useAction } from './common';
import { Library } from './Library';
import { MUSCLE_CHOICES, MuscleIcon } from './MuscleIcon';
import { Routines } from './Routines';
import { Select } from './Select';
import type { SaveJournal } from './Shell';

/** Adds a new exercise, or edits `exercise`. */
function ExerciseForm({ exercise, save, onDone }: { exercise?: Exercise; save: SaveJournal; onDone?: () => void }) {
  const [id, setId] = useState(() => exercise?.id ?? crypto.randomUUID());
  const [name, setName] = useState(exercise?.name ?? '');
  const [muscle, setMuscle] = useState<Muscle | ''>(exercise?.muscle ?? '');
  const [rest, setRest] = useState(String(exercise?.rest ?? DEFAULT_REST));
  const [compound, setCompound] = useState(Boolean(exercise?.secondary));
  const [secondary, setSecondary] = useState<Muscle[]>(exercise?.secondary ?? []);
  const { busy, error, submit } = useAction();

  const others = secondary.filter((m) => m !== muscle);
  const toggle = (m: Muscle) => setSecondary((all) => (all.includes(m) ? all.filter((x) => x !== m) : [...all, m]));

  const store = async () => {
    if (!muscle) throw new Error('Choose a muscle group.');
    if (compound && others.length === 0) throw new Error('Choose at least one other muscle group, or pick Isolation.');
    const next = { id, name, muscle, rest: Number(rest), ...(compound && { secondary: others }) };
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
        <Segmented
          label="Type of exercise"
          value={compound ? 'compound' : 'isolation'}
          options={[['isolation', 'Isolation'], ['compound', 'Compound']]}
          onChange={(type) => setCompound(type === 'compound')}
        />
        <div className="pair">
          <Field label="Name" autoComplete="off" maxLength={60} required placeholder="Bench press" value={name} onValue={setName} />
          <Select label={compound ? 'Main muscle group' : 'Muscle group'} value={muscle} groups={[{ options: MUSCLE_CHOICES }]} onChange={(m) => setMuscle(m as Muscle)} />
        </div>
        <label className="field">
          <span>Rest between sets</span>
          <select value={rest} onChange={(e) => setRest(e.target.value)}>
            {[0, 30, 60, 90, 120, 150, 180, 240, 300].map((s) => (
              <option key={s} value={s}>
                {s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'No timer'}
              </option>
            ))}
          </select>
        </label>
        {compound && (
          <div className="chips" role="group" aria-label="Other muscle groups">
            <span className="hint">Also works</span>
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
      <Routines journal={journal} save={save} />
      <Library journal={journal} save={save} />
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
