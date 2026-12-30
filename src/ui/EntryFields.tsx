import { latestLog, MUSCLES, type Journal, type SetType } from '../lib/data';
import { formatDay, dayKey } from '../lib/dates';
import { formatNumber, Icon, Segmented } from './common';
import { chooseExercise, describeSets, editSet, fromLog, newSet, RESTS, type Draft, type DraftSet } from './entry';
import { MuscleIcon } from './MuscleIcon';
import { Select } from './Select';

const TYPES: readonly { value: SetType | ''; label: string }[] = [
  { value: '', label: 'Normal set' },
  { value: 'warmup', label: 'Warm-up' },
  { value: 'drop', label: 'Drop set' },
  { value: 'failure', label: 'To failure' },
];

/** What a set's small type button shows: its number, or a letter for a special set. */
const MARKS: Record<SetType, string> = { warmup: 'W', drop: 'D', failure: 'F' };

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
  onDone?: (index: number) => void;
}) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const last = latestLog(journal, draft.exerciseId, draft.id);
  const change = (i: number, patch: Partial<DraftSet>) => set({ sets: editSet(draft.sets, i, patch) });

  const tick = (i: number) => {
    const done = !draft.sets[i]?.done;
    set({ sets: draft.sets.map((s, j) => (j === i ? { ...s, done } : s)) });
    if (done) onDone?.(i);
  };

  return (
    <div className="entry">
      <Select
        required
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

      <div className="entry-options">
        <Segmented label="Unit" value={draft.unit} options={[['lb', 'lb'], ['kg', 'kg']]} onChange={(unit) => set({ unit })} />
        {onDone && (
          <div className="rest-choice">
            <span className="caption">Rest timer</span>
            <Select hideLabel label="Rest after each set" value={draft.rest} groups={[{ options: RESTS }]} onChange={(rest) => set({ rest })} />
          </div>
        )}
      </div>

      <div className="set heading" aria-hidden="true">
        <span>Set</span>
        <span>
          Weight ({draft.unit}) <b className="required">*</b>
        </span>
        <span>
          Reps <b className="required">*</b>
        </span>
        <span>RPE</span>
        {onDone && <i />}
        <i />
      </div>
      {draft.sets.map((s, i) => (
        <div key={s.id} className={s.done ? 'set done' : 'set'}>
          <Select
            hideLabel
            label={`Set ${i + 1} type`}
            compact={<span className={s.type || undefined}>{s.type ? MARKS[s.type] : i + 1}</span>}
            value={s.type}
            groups={[{ options: TYPES }]}
            onChange={(type) => change(i, { type: type as SetType | '' })}
          />
          <input aria-label={`Set ${i + 1} weight`} placeholder={draft.unit} type="number" inputMode="decimal" min={0} step="any" required value={s.weight} onChange={(e) => change(i, { weight: e.target.value })} />
          <input aria-label={`Set ${i + 1} reps`} placeholder="Reps" type="number" inputMode="numeric" min={1} step={1} required value={s.reps} onChange={(e) => change(i, { reps: e.target.value })} />
          <input aria-label={`Set ${i + 1} RPE`} placeholder="–" type="number" inputMode="decimal" min={1} max={10} step={0.5} value={s.rpe} onChange={(e) => change(i, { rpe: e.target.value })} />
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

      <p className="hint">
        RPE (optional) is how hard the set felt, 1–10. Tap a set’s number to mark it warm-up, drop or failure.
      </p>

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
