/** An in-memory stand-in for GitHub, for the demo and the tests. */
import { GitHubError, type Backend, type Writes } from './github';

export function memoryBackend(initial: Writes = {}) {
  const files = new Map<string, { id: string; text: string }>();
  let version = 0;
  let made = 0;
  const apply = (writes: Writes) => {
    version++;
    for (const [path, text] of Object.entries(writes)) {
      if (text === null) files.delete(path);
      else files.set(path, { id: String(++made), text });
    }
  };
  if (Object.keys(initial).length) apply(initial);

  const backend: Backend = {
    readPublic: async (path) => files.get(path)?.text ?? null,
    head: async () => String(version),
    files: async () => Object.fromEntries([...files].map(([path, file]) => [path, file.id])),
    blob: async (_token, id) => [...files.values()].find((file) => file.id === id)!.text,
    commit: async (_token, writes, head) => {
      if (head !== String(version)) throw new GitHubError(409, 'Conflict');
      apply(writes);
    },
    create: async (_token, writes) => {
      if (version) throw new GitHubError(422, 'Exists');
      apply(writes);
    },
  };
  return { backend, files };
}
