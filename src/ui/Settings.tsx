import { useState } from 'react';
import type { Account, Contents } from '../lib/data';
import { dayKey } from '../lib/dates';
import { newPassword } from '../lib/store';
import { Field, useAction } from './common';
import type { Save } from './Shell';
import { Users } from './Users';
import { isMuted, setMuted, sounds, unlockAudio } from './sounds';

export function Settings({ contents, me, save }: { contents: Contents; me: Account; save: Save }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [token, setToken] = useState('');
  const passwords = useAction();
  const tokens = useAction();
  const [sound, setSound] = useState(() => !isMuted());

  const toggleSound = (on: boolean) => {
    setMuted(!on);
    setSound(on);
    if (!on) return;
    unlockAudio();
    sounds.restOver();
  };

  const changePassword = async () => {
    if (password !== confirm) throw new Error('The passwords do not match.');
    const { change, added, next } = await newPassword(contents, me.id, password);
    await save(change, 'Password changed', { added, session: next });
    setPassword('');
    setConfirm('');
  };

  const replaceToken = async () => {
    const next = token.trim();
    await save((c) => ({ ...c, githubToken: next }), 'Token replaced. Delete the old one on GitHub.', { token: next });
    setToken('');
  };

  const download = () => {
    const data = contents.journal;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    link.download = `lifts-${dayKey(new Date())}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <>
      {me.superuser && <Users contents={contents} me={me} save={save} />}

      <section className="card">
        <h2>Sounds</h2>
        <label className="check">
          <input type="checkbox" checked={sound} onChange={(e) => toggleSound(e.target.checked)} />
          Rest timer and record sounds on this device
        </label>
      </section>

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

      {me.superuser && (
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
      )}

      <section className="card">
        <h2>Export</h2>
        <p className="hint">Download your exercises and logs as unencrypted JSON.</p>
        <button onClick={download}>Download data</button>
      </section>
    </>
  );
}
