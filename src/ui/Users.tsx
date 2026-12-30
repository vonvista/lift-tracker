import { useState } from 'react';
import { removeAccount, type Account, type Contents } from '../lib/data';
import { newUser } from '../lib/store';
import { Field, Icon, useAction } from './common';
import type { Save } from './Shell';

function UserRow({ account, me, save }: { account: Account; me: Account; save: Save }) {
  const [deleting, setDeleting] = useState(false);
  const { busy, error, run } = useAction();

  const remove = () => {
    if (!deleting) return setDeleting(true);
    void run(() =>
      save((c) => removeAccount(c, account.id, me.id), `Removed ${account.username}. Replace the GitHub token too.`),
    );
  };

  return (
    <li>
      <div className="log">
        <div>
          <strong>{account.username}</strong>
          <div className="figures">{[account.id === me.id && 'You', account.superuser && 'Superuser'].filter(Boolean).join(', ')}</div>
        </div>
        {me.superuser && account.id !== me.id && (
          <button
            className={deleting ? 'danger' : 'icon-button'}
            aria-label={`Remove ${account.username}`}
            disabled={busy}
            onClick={remove}
            onBlur={() => setDeleting(false)}
          >
            {deleting ? 'Delete with their logs?' : <Icon name="trash" />}
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </li>
  );
}

export function Users({ contents, me, save }: { contents: Contents; me: Account; save: Save }) {
  const [id, setId] = useState(() => crypto.randomUUID());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const { busy, error, submit } = useAction();

  const add = async () => {
    if (password !== confirm) throw new Error('The passwords do not match.');
    const { change, added } = await newUser(id, { username, password });
    await save(change, `Added ${username.trim()}`, { added });
    setId(crypto.randomUUID());
    setUsername('');
    setPassword('');
    setConfirm('');
  };

  return (
    <section className="card">
      <h2>Users</h2>
      <p className="hint">Each user logs in separately and sees only their own exercises and logs.</p>
      <ul>
        {contents.accounts.map((a) => (
          <UserRow key={a.id} account={a} me={me} save={save} />
        ))}
      </ul>
      <form onSubmit={submit(add)}>
        <Field label="New username" autoComplete="off" autoCapitalize="none" maxLength={30} required value={username} onValue={setUsername} />
        <Field label="Their password" type="password" autoComplete="new-password" required value={password} onValue={setPassword} />
        <Field label="Repeat password" type="password" autoComplete="new-password" required value={confirm} onValue={setConfirm} />
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Saving…' : 'Add user'}
        </button>
      </form>
    </section>
  );
}
