import { useState } from 'react';
import { addProfile, removeProfile, renameProfile, type Contents, type Profile } from '../lib/data';
import { Field, Icon, useAction } from './common';
import type { Save } from './Shell';

function ProfileRow({ profile, only, save }: { profile: Profile; only: boolean; save: Save }) {
  const [name, setName] = useState(profile.name);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { busy, error, run, submit } = useAction();

  const rename = async () => {
    await save((c) => renameProfile(c, profile.id, name), 'Profile renamed');
    setEditing(false);
  };

  const remove = () => {
    if (!deleting) return setDeleting(true);
    void run(() => save((c) => removeProfile(c, profile.id), `Deleted ${profile.name}`));
  };

  if (editing) {
    return (
      <li>
        <form onSubmit={submit(rename)}>
          <Field label="Name" autoComplete="off" maxLength={30} required autoFocus value={name} onValue={setName} />
          {error && <p className="error">{error}</p>}
          <div className="row">
            <button className="primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save name'}
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li>
      <div className="log">
        <div>
          <strong>{profile.name}</strong>
          <div className="figures">
            {profile.exercises.length} exercises, {profile.logs.length} logs
          </div>
        </div>
        <button
          className="icon-button"
          aria-label={`Rename ${profile.name}`}
          onClick={() => {
            setName(profile.name);
            setEditing(true);
          }}
        >
          <Icon name="edit" />
        </button>
        {!only && (
          <button
            className={deleting ? 'danger' : 'icon-button'}
            aria-label={`Delete ${profile.name}`}
            disabled={busy}
            onClick={remove}
            onBlur={() => setDeleting(false)}
          >
            {deleting ? 'Delete with its logs?' : <Icon name="trash" />}
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </li>
  );
}

export function Profiles({ contents, save, onSelect }: { contents: Contents; save: Save; onSelect: (id: string) => void }) {
  const [id, setId] = useState(() => crypto.randomUUID());
  const [name, setName] = useState('');
  const { busy, error, submit } = useAction();

  const add = async () => {
    await save((c) => addProfile(c, id, name), `Added ${name.trim()}`);
    setId(crypto.randomUUID());
    setName('');
    onSelect(id);
  };

  return (
    <section className="card">
      <h2>Profiles</h2>
      <p className="hint">They share one password, so anyone who has it can open all of them.</p>
      <ul>
        {contents.profiles.map((p) => (
          <ProfileRow key={p.id} profile={p} only={contents.profiles.length === 1} save={save} />
        ))}
      </ul>
      <form onSubmit={submit(add)}>
        <Field label="New profile" autoComplete="off" maxLength={30} required placeholder="Name" value={name} onValue={setName} />
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : 'Add profile'}
        </button>
      </form>
    </section>
  );
}
