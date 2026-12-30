import { useState } from 'react';
import { removeRoutine, saveRoutine, type Journal, type Routine } from '../lib/data';
import { Field, Icon, useAction } from './common';
import { Select } from './Select';
import { DEFAULT_SETS } from './entry';
import type { SaveJournal } from './Shell';

interface Row {
  key: string;
  exerciseId: string;
  sets: string;
  linked: boolean;
}

const newRow = (): Row => ({ key: crypto.randomUUID(), exerciseId: '', sets: String(DEFAULT_SETS), linked: false });

function RoutineForm({ routine, journal, save, onClose }: { routine?: Routine; journal: Journal; save: SaveJournal; onClose: () => void }) {
  const [id] = useState(() => routine?.id ?? crypto.randomUUID());
  const [name, setName] = useState(routine?.name ?? '');
  const [rows, setRows] = useState<Row[]>(
    () => routine?.items.map((i) => ({ ...newRow(), exerciseId: i.exerciseId, sets: String(i.sets), linked: Boolean(i.linked) })) ?? [newRow()],
  );
  const { busy, error, submit } = useAction();
  const exercises = [...journal.exercises].sort((a, b) => a.name.localeCompare(b.name));
  const set = (key: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const store = async () => {
    const items = rows.map(({ exerciseId, sets, linked }, i) => ({ exerciseId, sets: Number(sets), ...(i > 0 && linked && { linked }) }));
    await save((c) => saveRoutine(c, { id, name, items }), routine ? 'Routine updated' : `Added ${name.trim()}`);
    onClose();
  };

  return (
    <form onSubmit={submit(store)}>
      <fieldset disabled={busy}>
        <Field label="Routine name" autoComplete="off" maxLength={40} required placeholder="Push day" value={name} onValue={setName} />
        <span className="caption">
          Exercises and sets <b className="required">*</b>
        </span>
        {rows.map((row, i) => (
          <div key={row.key} className="routine-row">
            <Select
              hideLabel
              label={`Exercise ${i + 1}`}
              value={row.exerciseId}
              groups={[{ options: exercises.map((e) => ({ value: e.id, label: e.name })) }]}
              onChange={(exerciseId) => set(row.key, { exerciseId })}
            />
            <input aria-label={`Sets for exercise ${i + 1}`} type="number" inputMode="numeric" min={1} max={20} required value={row.sets} onChange={(e) => set(row.key, { sets: e.target.value })} />
            <span className="hint">sets</span>
            <button type="button" className="icon-button" aria-label={`Remove exercise ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}>
              <Icon name="close" />
            </button>
            {i > 0 && (
              <label className="check">
                <input type="checkbox" checked={row.linked} onChange={(e) => set(row.key, { linked: e.target.checked })} />
                Superset with the one above
              </label>
            )}
          </div>
        ))}
        <button type="button" className="dashed" onClick={() => setRows((all) => [...all, newRow()])}>
          + Add exercise
        </button>
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="primary">{busy ? 'Saving…' : 'Save routine'}</button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export function Routines({ journal, save }: { journal: Journal; save: SaveJournal }) {
  /** A routine's id, or "new". */
  const [editing, setEditing] = useState('');
  const [deleting, setDeleting] = useState('');
  const { busy, error, run } = useAction();

  const remove = (id: string) => {
    if (deleting !== id) return setDeleting(id);
    void run(() => save((c) => removeRoutine(c, id), 'Routine deleted'));
  };

  const names = (routine: Routine) =>
    routine.items.map((i) => journal.exercises.find((e) => e.id === i.exerciseId)?.name).join(', ');

  return (
    <section className="card">
      <h2>Routines</h2>
      {error && <p className="error">{error}</p>}
      <ul>
        {journal.routines.map((r) => (
          <li key={r.id}>
            {editing === r.id ? (
              <RoutineForm routine={r} journal={journal} save={save} onClose={() => setEditing('')} />
            ) : (
              <div className="log">
                <div>
                  <strong>{r.name}</strong>
                  <div className="figures">{names(r)}</div>
                </div>
                <button className="icon-button" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r.id)}>
                  <Icon name="edit" />
                </button>
                <button
                  className={deleting === r.id ? 'danger' : 'icon-button'}
                  aria-label={`Delete ${r.name}`}
                  disabled={busy}
                  onClick={() => remove(r.id)}
                  onBlur={() => setDeleting('')}
                >
                  {deleting === r.id ? 'Delete?' : <Icon name="trash" />}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {editing === 'new' ? (
        <RoutineForm journal={journal} save={save} onClose={() => setEditing('')} />
      ) : journal.exercises.length ? (
        <button className="dashed" onClick={() => setEditing('new')}>
          + New routine
        </button>
      ) : (
        <p className="hint">Add some exercises first.</p>
      )}
    </section>
  );
}
