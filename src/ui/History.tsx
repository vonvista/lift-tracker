import { useMemo, useState } from 'react';
import { removeLog, updateLog, type Journal } from '../lib/data';
import { atDay, dayKey, formatDay } from '../lib/dates';
import { summarizeDay } from '../lib/share';
import { groupBy, type Row } from '../lib/stats';
import { Field, formatNumber, Icon, useAction } from './common';
import { describeSets, editDraft, toEntry } from './entry';
import { EntryFields } from './EntryFields';
import { MUSCLE_CHOICES, MuscleIcon } from './MuscleIcon';
import { Select } from './Select';
import { Share } from './Share';
import type { SaveJournal } from './Shell';

const PAGE = 15;

function Editor({ row, journal, save, onClose }: { row: Row; journal: Journal; save: SaveJournal; onClose: () => void }) {
  const [day, setDay] = useState(row.day);
  const [draft, setDraft] = useState(() => editDraft(row.log));
  const { busy, error, submit } = useAction();

  const update = async () => {
    const entry = toEntry(draft, journal);
    const performedAt = atDay(day, new Date(row.log.performedAt));
    await save((c) => updateLog(c, performedAt, entry), 'Log updated');
    onClose();
  };

  return (
    <form onSubmit={submit(update)}>
      <fieldset disabled={busy}>
        <Field label="Date" type="date" required max={dayKey(new Date())} value={day} onValue={setDay} />
        <EntryFields draft={draft} journal={journal} onChange={setDraft} />
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="primary">{busy ? 'Saving…' : 'Save changes'}</button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export function History({ journal, rows, save }: { journal: Journal; rows: Row[]; save: SaveJournal }) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [editing, setEditing] = useState('');
  const [deleting, setDeleting] = useState('');
  const [shown, setShown] = useState(PAGE);
  const { busy, error, run } = useAction();

  const [sharing, setSharing] = useState('');
  // The whole day, whatever the search shows.
  const summary = useMemo(
    () => (sharing ? summarizeDay(rows, sharing, journal.unit, (v) => formatNumber(v, 1)) : null),
    [rows, sharing, journal.unit],
  );

  const needle = query.trim().toLowerCase();
  const matching = rows.filter((r) => r.name.toLowerCase().includes(needle) && (!muscle || r.muscles.some((m) => m === muscle)));
  const days = [...groupBy(matching, (r) => r.day)].sort(([a], [b]) => b.localeCompare(a));

  const remove = (id: string) => {
    if (deleting !== id) return setDeleting(id);
    void run(() => save((c) => removeLog(c, id), 'Log deleted'));
  };

  return (
    <>
      <div className="filters">
        <input type="search" aria-label="Search exercises" placeholder="Search exercises" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select label="Muscle group" hideLabel value={muscle} groups={[{ options: [{ value: '', label: 'All muscles' }, ...MUSCLE_CHOICES] }]} onChange={setMuscle} />
      </div>
      {error && <p className="error">{error}</p>}
      {days.length === 0 && <p className="empty">{rows.length ? 'No matches.' : 'No workouts yet. Log your first one.'}</p>}

      {days.slice(0, shown).map(([day, group]) => (
        <section key={day} className="card">
          <div className="row">
            <h2>{formatDay(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</h2>
            <span className="hint">
              {formatNumber(group.reduce((sum, r) => sum + r.volume, 0))} {journal.unit} volume
            </span>
            <button type="button" className="link" onClick={() => setSharing(day)}>
              Share
            </button>
          </div>
          <ul>
              {group.map((r) => (
                <li key={r.log.id}>
                  {editing === r.log.id ? (
                    <Editor row={r} journal={journal} save={save} onClose={() => setEditing('')} />
                  ) : (
                    <div className="log">
                      <MuscleIcon muscle={r.muscle} also={r.muscles} />
                      <div>
                        <strong>{r.name}</strong>
                        {r.muscles.map((m) => (
                          <span key={m} className="tag">{m}</span>
                        ))}
                        {r.log.superset && <span className="tag">Superset</span>}
                        <div className="figures">
                          {describeSets(r.log.sets, r.log.unit, (w) => formatNumber(w, 2))}
                        </div>
                      </div>
                      <button className="icon-button" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r.log.id)}>
                        <Icon name="edit" />
                      </button>
                      <button
                        className={deleting === r.log.id ? 'danger' : 'icon-button'}
                        aria-label={`Delete ${r.name}`}
                        disabled={busy}
                        onClick={() => remove(r.log.id)}
                        onBlur={() => setDeleting('')}
                      >
                        {deleting === r.log.id ? 'Delete?' : <Icon name="trash" />}
                      </button>
                    </div>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
      {days.length > shown && (
        <button className="dashed" onClick={() => setShown(shown + PAGE)}>
          Show older workouts
        </button>
      )}
      {summary && <Share day={sharing} unit={journal.unit} summary={summary} onClose={() => setSharing('')} />}
    </>
  );
}
