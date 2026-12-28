import { MUSCLES, type Contents } from '../lib/data';
import { formatDay, dayKey } from '../lib/dates';
import { Field, Segmented } from './common';
import type { Draft } from './entry';
import { MuscleIcon } from './MuscleIcon';
import { Select } from './Select';

/** The inputs for one exercise, with a reminder of what was lifted last time. */
export function EntryFields({
  draft,
  contents,
  onChange,
}: {
  draft: Draft;
  contents: Contents;
  onChange: (draft: Draft) => void;
}) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const last = contents.logs
    .filter((l) => l.exerciseId === draft.exerciseId && l.id !== draft.id)
    .sort((a, b) => b.performedAt.localeCompare(a.performedAt))[0];

  return (
    <div className="entry">
      <Select
        label="Exercise"
        value={draft.exerciseId}
        onChange={(exerciseId) => set({ exerciseId })}
        groups={MUSCLES.map((muscle) => ({
          label: muscle,
          options: contents.exercises
            .filter((e) => e.muscle === muscle)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((e) => ({ value: e.id, label: e.name, icon: <MuscleIcon muscle={muscle} /> })),
        })).filter((group) => group.options.length > 0)}
      />

      <div className="numbers">
        <Field
          label={
            <>
              Weight
              <Segmented label="Unit" value={draft.unit} options={[['lb', 'lb'], ['kg', 'kg']]} onChange={(unit) => set({ unit })} />
            </>
          }
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          required
          value={draft.weight}
          onValue={(weight) => set({ weight })}
        />
        <Field label="Reps" type="number" inputMode="numeric" min={1} step={1} required value={draft.reps} onValue={(reps) => set({ reps })} />
        <Field label="Sets" type="number" inputMode="numeric" min={1} step={1} required value={draft.sets} onValue={(sets) => set({ sets })} />
      </div>

      {last && (
        <button
          type="button"
          className="chip"
          onClick={() => set({ weight: String(last.weight), unit: last.unit, reps: String(last.reps), sets: String(last.sets) })}
        >
          Last time ({formatDay(dayKey(new Date(last.performedAt)))}): {last.weight} {last.unit} × {last.reps} × {last.sets}. Use
        </button>
      )}
    </div>
  );
}
