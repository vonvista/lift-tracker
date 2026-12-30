import { describe, expect, it } from 'vitest';
import { createUser, decrypt, encrypt, unlockFile } from './crypto';
import { newJournal } from './data';

const kdf = { memoryKiB: 1024, iterations: 1, parallelism: 1 };

async function file() {
  const von = await createUser('1', 'von', 'correct horse', { ...newJournal(), unit: 'kg' }, kdf);
  const sam = await createUser('2', 'sam', 'battery staple', newJournal(), kdf);
  const accounts = [von, sam].map(({ record: { id, username, publicKey } }) => ({ id, username, publicKey, superuser: id === '1' }));
  const contents = { githubToken: 'secret-token', accounts, journal: { ...newJournal(), unit: 'kg' as const } };
  const records = [von.record, sam.record];
  return { von, sam, records, contents, text: await encrypt(contents, von.session, records) };
}

describe('data file', () => {
  it('opens with the right login and hides its contents', async () => {
    const { text, contents } = await file();
    expect(text).not.toContain('secret-token');
    expect((await unlockFile(text, ' VON ', 'correct horse')).contents).toEqual(contents);
    await expect(unlockFile(text, 'von', 'battery staple')).rejects.toThrow('Wrong username or password.');
    await expect(unlockFile(text, 'nobody', 'correct horse')).rejects.toThrow('Wrong username or password.');
  });

  it('gives each user only their own journal', async () => {
    const { text, sam } = await file();
    const mine = (await unlockFile(text, 'sam', 'battery staple')).contents;
    expect(mine.journal.unit).toBe('lb');
    const stolen = JSON.parse(text);
    stolen.users[1].journal = stolen.users[0].journal;
    await expect(decrypt(JSON.stringify(stolen), sam.session)).rejects.toThrow();
  });

  it('shuts a removed user out of later saves', async () => {
    const { von, sam, records, contents } = await file();
    const after = await encrypt({ ...contents, accounts: contents.accounts.slice(0, 1) }, von.session, records);
    expect(JSON.parse(after).users).toHaveLength(1);
    await expect(decrypt(after, sam.session)).rejects.toThrow('removed');
  });

  it('refuses tampered or costly files', async () => {
    const { text } = await file();
    const data = JSON.parse(text);
    const tampered = { ...data, shared: { ...data.shared, ct: `AAAA${data.shared.ct.slice(4)}` } };
    await expect(unlockFile(JSON.stringify(tampered), 'von', 'correct horse')).rejects.toThrow();
    data.users[0].kdf.memoryKiB = 10_000_000;
    await expect(unlockFile(JSON.stringify(data), 'von', 'correct horse')).rejects.toThrow('unsafe');
  });
});
