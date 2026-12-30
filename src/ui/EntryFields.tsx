import { latestLog, MUSCLES, type Journal, type SetType } from '../lib/data';
import { formatDay, dayKey } from '../lib/dates';
import { formatNumber, Icon, Segmented } from './common';
import { chooseExercise, describeSets, editSet, fromLog, newSet, type Draft, type DraftSet } from './entry';
import { MuscleIcon } from './MuscleIcon';
import { Select } from './Select';

const TYPES: readonly (readonly [SetType | '', string])[] = [
  ['', 'Normal'],
  ['warmup', 'Warm-up'],
  ['drop', 'Drop'],
  ['failure', 'Failure'],
];

/** The inputs for one exercise, with a reminder of what was lifted last time. */
export function EntryFields({
  draft,
  journal,
  autofill,
  onChange,
  onDone,
}: {
  draft: Draft;
  journal: Journal;
  /** Fill in the last numbers on choosing an exercise. Off when editing a saved log. */
  autofill?: boolean;
  onChange: (draft: Draft) => void;
  /** Sets can be ticked off when this is given. */
  onDone?: () => void;
}) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const last = latestLog(journal, draft.exerciseId, draft.id);
  const change = (i: number, patch: Partial<DraftSet>) => set({ sets: editSet(draft.sets, i, patch) });

  const tick = (i: number) => {
    const done = !draft.sets[i]?.done;
    set({ sets: draft.sets.map((s, j) => (j === i ? { ...s, done } : s)) });
    if (done) onDone?.();
  };

  return (
    <div className="entry">
      <Select
        label="Exercise"
        value={draft.exerciseId}
        onChange={(exerciseId) => (autofill ? onChange(chooseExercise(draft, exerciseId, journal)) : set({ exerciseId }))}
        groups={MUSCLES.map((muscle) => ({
          label: muscle,
          options: journal.exercises
            .filter((e) => e.muscle === muscle)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((e) => ({ value: e.id, label: e.name, icon: <MuscleIcon muscle={muscle} also={e.secondary} /> })),
        })).filter((group) => group.options.length > 0)}
      />

      <Segmented label="Unit" value={draft.unit} options={[['lb', 'lb'], ['kg', 'kg']]} onChange={(unit) => set({ unit })} />

      <div className="set heading" aria-hidden="true">
        <span>Type</span>
        <span>Weight ({draft.unit})</span>
        <span>Reps</span>
        <span>RPE</span>
        {onDone && <i />}
        <i />
      </div>
      {draft.sets.map((s, i) => (
        <div key={s.id} className={s.done ? 'set done' : 'set'}>
          <select aria-label={`Set ${i + 1} type`} value={s.type} onChange={(e) => change(i, { type: e.target.value as SetType | '' })}>
            {TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {value ? label : `Set ${i + 1}`}
              </option>
            ))}
          </select>
          <input aria-label={`Set ${i + 1} weight`} placeholder={draft.unit} type="number" inputMode="decimal" min={0} step="any" required value={s.weight} onChange={(e) => change(i, { weight: e.target.value })} />
          <input aria-label={`Set ${i + 1} reps`} placeholder="Reps" type="number" inputMode="numeric" min={1} step={1} required value={s.reps} onChange={(e) => change(i, { reps: e.target.value })} />
          <input aria-label={`Set ${i + 1} RPE`} placeholder="RPE" type="number" inputMode="decimal" min={1} max={10} step={0.5} value={s.rpe} onChange={(e) => change(i, { rpe: e.target.value })} />
          {onDone && (
            <button type="button" className="tick" aria-label={`Set ${i + 1} done`} aria-pressed={s.done} onClick={() => tick(i)}>
              ✓
            </button>
          )}
          <button type="button" className="icon-button" aria-label={`Remove set ${i + 1}`} disabled={draft.sets.length === 1} onClick={() => set({ sets: draft.sets.filter((x) => x.id !== s.id) })}>
            <Icon name="close" />
          </button>
        </div>
      ))}

      <button type="button" className="chip" onClick={() => set({ sets: [...draft.sets, newSet(draft.sets.at(-1))] })}>
        + Add set
      </button>

      {last && (
        <button type="button" className="chip" onClick={() => set(fromLog(last))}>
          Last time ({formatDay(dayKey(new Date(last.performedAt)))}): {describeSets(last.sets, last.unit, (w) => formatNumber(w, 2))}. Use
        </button>
      )}
    </div>
  );
}
