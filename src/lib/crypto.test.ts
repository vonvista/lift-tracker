import { describe, expect, it } from 'vitest';
import { createUser, decryptAccounts, encryptAccounts, openFile, sealFile, unlockAccounts } from './crypto';

const kdf = { memoryKiB: 1024, iterations: 1, parallelism: 1 };

async function file() {
  const von = await createUser('1', 'von', 'correct horse', kdf);
  const sam = await createUser('2', 'sam', 'battery staple', kdf);
  const accounts = [von, sam].map(({ record: { id, username, publicKey } }) => ({ id, username, publicKey, superuser: id === '1' }));
  const shared = { githubToken: 'secret-token', accounts };
  const records = [von.record, sam.record];
  return { von, sam, records, shared, text: await encryptAccounts(shared, records) };
}

describe('accounts file', () => {
  it('opens with the right login and hides its contents', async () => {
    const { text, shared } = await file();
    expect(text).not.toContain('secret-token');
    expect((await unlockAccounts(text, ' VON ', 'correct horse')).shared).toEqual(shared);
    await expect(unlockAccounts(text, 'von', 'battery staple')).rejects.toThrow('Wrong username or password.');
    await expect(unlockAccounts(text, 'nobody', 'correct horse')).rejects.toThrow('Wrong username or password.');
  });

  it('shuts a removed user out of later saves', async () => {
    const { sam, records, shared } = await file();
    const after = await encryptAccounts({ ...shared, accounts: shared.accounts.slice(0, 1) }, records);
    expect(JSON.parse(after).users).toHaveLength(1);
    await expect(decryptAccounts(after, sam.session)).rejects.toThrow('removed');
  });

  it('refuses tampered or costly files', async () => {
    const { text } = await file();
    const data = JSON.parse(text);
    const tampered = { ...data, shared: { ...data.shared, ct: `AAAA${data.shared.ct.slice(4)}` } };
    await expect(unlockAccounts(JSON.stringify(tampered), 'von', 'correct horse')).rejects.toThrow();
    data.users[0].kdf.memoryKiB = 10_000_000;
    await expect(unlockAccounts(JSON.stringify(data), 'von', 'correct horse')).rejects.toThrow('unsafe');
  });
});

describe('user files', () => {
  it('open only for their owner, at their own path', async () => {
    const { von, sam } = await file();
    const sealed = await sealFile(von.session, 'users/1/2026.enc.json', ['log']);
    expect(await openFile(von.session, 'users/1/2026.enc.json', sealed)).toEqual(['log']);
    await expect(openFile(sam.session, 'users/1/2026.enc.json', sealed)).rejects.toThrow();
    await expect(openFile(von.session, 'users/1/2025.enc.json', sealed)).rejects.toThrow();
  });
});
