import { describe, expect, it } from 'vitest';
import { createSession, decrypt, encrypt, unlockFile } from './crypto';
import { emptyContents } from './data';

const kdf = { memoryKiB: 1024, iterations: 1, parallelism: 1 };
const contents = emptyContents('secret-token');

describe('data file', () => {
  it('opens with the right password and hides its contents', async () => {
    const text = await encrypt(contents, await createSession('correct horse', kdf));
    expect(text).not.toContain('secret-token');
    expect((await unlockFile(text, 'correct horse')).contents).toEqual(contents);
    await expect(unlockFile(text, 'wrong')).rejects.toThrow('Wrong password.');
  });

  it('refuses tampered or costly files', async () => {
    const file = JSON.parse(await encrypt(contents, await createSession('pw', kdf)));
    await expect(unlockFile(JSON.stringify({ ...file, data: `AAAA${file.data.slice(4)}` }), 'pw')).rejects.toThrow();
    const costly = { ...file, kdf: { ...kdf, memoryKiB: 10_000_000 } };
    await expect(unlockFile(JSON.stringify(costly), 'pw')).rejects.toThrow('unsafe');
  });

  it('rejects an old session after a password change', async () => {
    const old = await createSession('old', kdf);
    const text = await encrypt(contents, await createSession('new', kdf));
    await expect(decrypt(text, old)).rejects.toThrow('password was changed');
  });
});
