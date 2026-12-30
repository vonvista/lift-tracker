import { useState } from 'react';
import { addExercise, musclesOf, type Journal } from '../lib/data';
import { LIBRARY, type LibraryExercise } from '../lib/library';
import { useAction } from './common';
import { MuscleIcon } from './MuscleIcon';
import type { SaveJournal } from './Shell';

export function Library({ journal, save }: { journal: Journal; save: SaveJournal }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { busy, error, run } = useAction();

  const owned = new Set(journal.exercises.map((e) => e.name.trim().toLowerCase()));
  const needle = query.trim().toLowerCase();
  const matching = LIBRARY.filter((e) => [e.name, ...musclesOf(e)].some((text) => text.toLowerCase().includes(needle)));

  const add = (exercise: LibraryExercise) => {
    const id = crypto.randomUUID();
    void run(() => save((c) => addExercise(c, { id, ...exercise }), `Added ${exercise.name}`));
  };

  return (
    <section className="card">
      <h2>Exercise library</h2>
      {!open ? (
        <button className="dashed" onClick={() => setOpen(true)}>
          Browse {LIBRARY.length} exercises
        </button>
      ) : (
        <>
          <input type="search" aria-label="Search the library" placeholder="Search by name or muscle" value={query} onChange={(e) => setQuery(e.target.value)} />
          {error && <p className="error">{error}</p>}
          <ul className="library">
            {matching.map((e) => (
              <li key={e.name}>
                <div className="log">
                  <MuscleIcon muscle={e.muscle} also={e.secondary} />
                  <div>
                    <strong>{e.name}</strong>
                    <div className="figures">{musclesOf(e).join(', ')}</div>
                  </div>
                  <button aria-label={`Add ${e.name}`} disabled={busy || owned.has(e.name.toLowerCase())} onClick={() => add(e)}>
                    {owned.has(e.name.toLowerCase()) ? 'Added' : 'Add'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {matching.length === 0 && <p className="empty">No matches.</p>}
        </>
      )}
    </section>
  );
}
