import { REPO } from '../config';
import { fromBase64, fromUtf8, toBase64, utf8 } from './encoding';

const BASE = `https://api.github.com/repos/${REPO.owner}/${REPO.name}`;
const RAW = `https://raw.githubusercontent.com/${REPO.owner}/${REPO.name}/${REPO.branch}/${REPO.path}`;

export class GitHubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Stored {
  text: string;
  /** Missing when only a read-only copy was available. */
  sha?: string;
}

export interface Backend {
  /** Returns null if no data file exists yet. */
  read(token?: string): Promise<Stored | null>;
  /** Fails with 409 if the file changed since `sha` was read. */
  write(token: string, text: string, sha: string): Promise<void>;
  /** Fails with 422 if the data branch already exists, so it can never overwrite one. */
  create(token: string, text: string): Promise<void>;
}

async function request<T>(path: string, token?: string, init: { method?: string; body?: object } = {}) {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${BASE}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new GitHubError(response.status, `GitHub ${response.status}: ${detail?.message ?? response.statusText}`);
  }
  return (await response.json()) as T;
}

interface FileResponse {
  content: string;
  encoding: string;
  sha: string;
}

const decode = (content: string) => fromUtf8(fromBase64(content));

async function readFromApi(token?: string): Promise<Stored> {
  const file = await request<FileResponse>(`/contents/${REPO.path}?ref=${REPO.branch}`, token);
  if (file.encoding === 'base64') return { text: decode(file.content), sha: file.sha };
  // Files over 1 MB come without content; the blob endpoint has it.
  const blob = await request<FileResponse>(`/git/blobs/${file.sha}`, token);
  return { text: decode(blob.content), sha: file.sha };
}

export const github: Backend = {
  async read(token) {
    try {
      return await readFromApi(token);
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return null;
      // Without a token GitHub allows few requests an hour. The raw copy has no such limit but may lag.
      if (token) throw error;
      const response = await fetch(`${RAW}?t=${Date.now()}`, { cache: 'no-store', referrerPolicy: 'no-referrer' });
      if (response.status === 404) return null;
      if (!response.ok) throw error;
      return { text: await response.text() };
    }
  },

  async write(token, text, sha) {
    await request(`/contents/${REPO.path}`, token, {
      method: 'PUT',
      body: { message: 'Update lifts', content: toBase64(utf8(text)), sha, branch: REPO.branch },
    });
  },

  /** Makes the data branch with no history in common with the code. */
  async create(token, text) {
    const post = <T>(path: string, body: object) => request<T>(path, token, { method: 'POST', body });
    const tree = await post<{ sha: string }>('/git/trees', {
      tree: [{ path: REPO.path, mode: '100644', type: 'blob', content: text }],
    });
    const commit = await post<{ sha: string }>('/git/commits', {
      message: 'Create lift data',
      tree: tree.sha,
      parents: [],
    });
    await post('/git/refs', { ref: `refs/heads/${REPO.branch}`, sha: commit.sha });
  },
};
