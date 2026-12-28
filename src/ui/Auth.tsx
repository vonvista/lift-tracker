import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { REPO } from '../config';
import type { Backend } from '../lib/github';
import { setup, unlock, type Unlocked } from '../lib/store';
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
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useAction();

  return (
    <AuthCard title="Lift Tracker">
      {notice && <p className="hint">{notice}</p>}
      <form onSubmit={submit(async () => onDone(await unlock(backend, password)))}>
        <Field label="Password" type="password" autoComplete="current-password" autoFocus required value={password} onValue={setPassword} />
        {error && (
          <motion.p className="error" role="alert" initial={{ x: -10 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 12 }}>
            {error}
          </motion.p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Unlocking…' : 'Unlock'}
        </button>
      </form>
    </AuthCard>
  );
}

export function Setup({ backend, onDone }: Props) {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const { busy, error, submit } = useAction();

  const create = async () => {
    if (password !== confirm) throw new Error('The passwords do not match.');
    onDone(await setup(backend, password, token.trim()));
  };

  return (
    <AuthCard title="Set up Lift Tracker">
      <p className="hint">
        Create a GitHub <strong>fine-grained token</strong> for only <code>{`${REPO.owner}/${REPO.name}`}</code> with{' '}
        <strong>Contents: Read and write</strong>, then choose a password.
      </p>
      <form onSubmit={submit(create)}>
        <Field label="GitHub token" type="password" autoComplete="off" required value={token} onValue={setToken} />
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
