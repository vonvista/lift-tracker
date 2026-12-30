import { useState } from 'react';
import { musclesOf, type Exercise } from '../lib/data';
import { LIBRARY, type LibraryExercise } from '../lib/library';
import { MuscleIcon } from './MuscleIcon';

/** A searchable list of common exercises, to fill in the new exercise form with. */
export function Library({ exercises, onUse }: { exercises: Exercise[]; onUse: (exercise: LibraryExercise) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  if (!open) {
    return (
      <button type="button" className="dashed" onClick={() => setOpen(true)}>
        Choose from the library
      </button>
    );
  }

  const owned = new Set(exercises.map((e) => e.name.trim().toLowerCase()));
  const needle = query.trim().toLowerCase();
  const matching = LIBRARY.filter((e) => [e.name, ...musclesOf(e)].some((text) => text.toLowerCase().includes(needle)));

  return (
    <div className="picker">
      <div className="row">
        {/* Enter must not submit the form around this. */}
        <input type="search" aria-label="Search the library" placeholder="Search by name or muscle" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
        <button type="button" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
      <ul className="library">
        {matching.map((e) => (
          <li key={e.name}>
            <div className="log">
              <MuscleIcon muscle={e.muscle} also={e.secondary} />
              <div>
                <strong>{e.name}</strong>
                <div className="figures">{musclesOf(e).join(', ')}</div>
              </div>
              <button
                type="button"
                aria-label={`Use ${e.name}`}
                disabled={owned.has(e.name.toLowerCase())}
                onClick={() => {
                  onUse(e);
                  setOpen(false);
                  setQuery('');
                }}
              >
                {owned.has(e.name.toLowerCase()) ? 'Added' : 'Use'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {matching.length === 0 && <p className="empty">No matches.</p>}
    </div>
  );
}
