import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { REPO } from '../config';
import type { Backend } from '../lib/github';
import type { LegacyProfile } from '../lib/data';
import { migrate, openLegacy, setup, unlock, type Login, type Unlocked } from '../lib/store';
import { Field, Logo, useAction } from './common';

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="auth">
      <motion.div className="card" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <Logo />
        <h1>{title}</h1>
        {children}
      </motion.div>
    </main>
  );
}

interface Props {
  backend: Backend;
  onDone: (unlocked: Unlocked) => void;
}

export function Unlock({ backend, notice, onDone }: Props & { notice?: string }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useAction();

  return (
    <AuthCard title="Lift Tracker">
      {notice && <p className="hint">{notice}</p>}
      <form onSubmit={submit(async () => onDone(await unlock(backend, { username, password })))}>
        <Field label="Username" autoComplete="username" autoCapitalize="none" autoFocus required value={username} onValue={setUsername} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onValue={setPassword} />
        {error && (
          <motion.p className="error" role="alert" initial={{ x: -10 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 12 }}>
            {error}
          </motion.p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthCard>
  );
}

export function Setup({ backend, onDone }: Props) {
  const [token, setToken] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const { busy, error, submit } = useAction();

  const create = async () => {
    if (password !== confirm) throw new Error('The passwords do not match.');
    onDone(await setup(backend, { username, password }, token.trim()));
  };

  return (
    <AuthCard title="Set up Lift Tracker">
      <p className="hint">
        Create a GitHub <strong>fine-grained token</strong> for only <code>{`${REPO.owner}/${REPO.name}`}</code> with{' '}
        <strong>Contents: Read and write</strong>, then choose a username and password.
      </p>
      <form onSubmit={submit(create)}>
        <Field label="GitHub token" type="password" autoComplete="off" required value={token} onValue={setToken} />
        <Field label="Username" autoComplete="username" autoCapitalize="none" maxLength={30} required value={username} onValue={setUsername} />
        <Field label="New password" type="password" autoComplete="new-password" required value={password} onValue={setPassword} />
        <Field label="Repeat password" type="password" autoComplete="new-password" required value={confirm} onValue={setConfirm} />
        <p className="hint">
          There is no password reset.
        </p>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Creating…' : 'Create'}
        </button>
      </form>
    </AuthCard>
  );
}

/** Turns a file with one shared password into one with a login per profile. */
export function Migrate({ backend, onDone }: Props) {
  const [oldPassword, setOldPassword] = useState('');
  const [profiles, setProfiles] = useState<LegacyProfile[]>();
  const [logins, setLogins] = useState<Record<string, Login & { confirm: string }>>({});
  const { busy, error, submit } = useAction();

  const open = async () => {
    const found = (await openLegacy(backend, oldPassword)).profiles;
    setLogins(Object.fromEntries(found.map((p) => [p.id, { username: p.name.toLowerCase(), password: '', confirm: '' }])));
    setProfiles(found);
  };

  const create = async () => {
    if (Object.values(logins).some((l) => l.password !== l.confirm)) throw new Error('The passwords do not match.');
    onDone(await migrate(backend, oldPassword, logins));
  };

  const set = (id: string, part: Partial<Login & { confirm: string }>) =>
    setLogins((all) => ({ ...all, [id]: { ...all[id]!, ...part } }));

  if (!profiles) {
    return (
      <AuthCard title="Set up logins">
        <p className="hint">Lift Tracker now has a login for each person. Enter the current password to start.</p>
        <form onSubmit={submit(open)}>
          <Field label="Current password" type="password" autoComplete="current-password" autoFocus required value={oldPassword} onValue={setOldPassword} />
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? 'Checking…' : 'Continue'}
          </button>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Set up logins">
      <p className="hint">Each person will see only their own logs. There is no password reset.</p>
      <form onSubmit={submit(create)}>
        {profiles.map((p) => {
          const login = logins[p.id]!;
          return (
            <fieldset key={p.id} disabled={busy}>
              <h2>{p.name}</h2>
              <Field label="Username" autoComplete="off" autoCapitalize="none" maxLength={30} required value={login.username} onValue={(username) => set(p.id, { username })} />
              <Field label="Password" type="password" autoComplete="new-password" required value={login.password} onValue={(password) => set(p.id, { password })} />
              <Field label="Repeat password" type="password" autoComplete="new-password" required value={login.confirm} onValue={(confirm) => set(p.id, { confirm })} />
            </fieldset>
          );
        })}
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Creating…' : 'Create logins'}
        </button>
      </form>
    </AuthCard>
  );
}
