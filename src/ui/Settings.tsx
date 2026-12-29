import { useState } from 'react';
import { createSession } from '../lib/crypto';
import type { Contents, Profile } from '../lib/data';
import { dayKey } from '../lib/dates';
import { Field, useAction } from './common';
import { Profiles } from './Profiles';
import type { Save } from './Shell';

export function Settings({
  contents,
  profile,
  save,
  onSelect,
}: {
  contents: Contents;
  profile: Profile;
  save: Save;
  onSelect: (id: string) => void;
}) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [token, setToken] = useState('');
  const passwords = useAction();
  const tokens = useAction();

  const changePassword = async () => {
    if (password !== confirm) throw new Error('The passwords do not match.');
    const session = await createSession(password);
    await save((c) => c, 'Password changed', { session });
    setPassword('');
    setConfirm('');
  };

  const replaceToken = async () => {
    const next = token.trim();
    await save((c) => ({ ...c, githubToken: next }), 'Token replaced. Delete the old one on GitHub.', { token: next });
    setToken('');
  };

  const download = () => {
    const { githubToken: _, ...data } = contents;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    link.download = `lifts-${dayKey(new Date())}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <>
      <p className="hint">Showing {profile.name}. Switch profiles at the top.</p>
      <Profiles contents={contents} save={save} onSelect={onSelect} />

      <section className="card">
        <h2>Change password</h2>
        <form onSubmit={passwords.submit(changePassword)}>
          <Field label="New password" type="password" autoComplete="new-password" required value={password} onValue={setPassword} />
          <Field label="Repeat password" type="password" autoComplete="new-password" required value={confirm} onValue={setConfirm} />
          <p className="hint">Older copies in the repository's history still open with the old password.</p>
          {passwords.error && <p className="error">{passwords.error}</p>}
          <button className="primary" disabled={passwords.busy}>
            {passwords.busy ? 'Saving…' : 'Change password'}
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Replace GitHub token</h2>
        <form onSubmit={tokens.submit(replaceToken)}>
          <Field label="New token" type="password" autoComplete="off" required value={token} onValue={setToken} />
          {tokens.error && <p className="error">{tokens.error}</p>}
          <button className="primary" disabled={tokens.busy}>
            {tokens.busy ? 'Saving…' : 'Replace token'}
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Export</h2>
        <p className="hint">Download every profile as unencrypted JSON. The token is left out.</p>
        <button onClick={download}>Download data</button>
      </section>
    </>
  );
}
