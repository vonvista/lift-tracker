import { REPO } from '../config';
import { fromBase64, fromUtf8 } from './encoding';

const BASE = `https://api.github.com/repos/${REPO.owner}/${REPO.name}`;
const RAW = `https://raw.githubusercontent.com/${REPO.owner}/${REPO.name}/${REPO.branch}`;

export class GitHubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** New contents by path; null removes the file. */
export type Writes = Record<string, string | null>;

export interface Backend {
  /** A file read without a token, to log in with. Null if there is none. */
  readPublic(path: string): Promise<string | null>;
  /** The id of the latest commit. */
  head(token: string): Promise<string>;
  /** Every file in that commit, with an id that changes when its contents do. */
  files(token: string, head: string): Promise<Record<string, string>>;
  blob(token: string, id: string): Promise<string>;
  /** All or nothing. Fails with 409 if there has been a commit since `head`. */
  commit(token: string, writes: Writes, head: string): Promise<void>;
  /** Fails with 422 if the data branch already exists, so it can never overwrite one. */
  create(token: string, writes: Writes): Promise<void>;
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

/** Blobs never change, so each is downloaded once. */
const blobs = new Map<string, string>();

const post = <T>(token: string, path: string, body: object) => request<T>(path, token, { method: 'POST', body });

async function commitTree(token: string, writes: Writes, parent?: { commit: string; tree: string }) {
  const tree = await post<{ sha: string }>(token, '/git/trees', {
    base_tree: parent?.tree,
    tree: Object.entries(writes).map(([path, content]) => ({
      path,
      mode: '100644',
      type: 'blob',
      ...(content === null ? { sha: null } : { content }),
    })),
  });
  const commit = await post<{ sha: string }>(token, '/git/commits', {
    message: parent ? 'Update lifts' : 'Create lift data',
    tree: tree.sha,
    parents: parent ? [parent.commit] : [],
  });
  return commit.sha;
}

const treeOf = async (token: string, commit: string) =>
  (await request<{ tree: { sha: string } }>(`/git/commits/${commit}`, token)).tree.sha;

export const github: Backend = {
  async readPublic(path) {
    try {
      const file = await request<FileResponse>(`/contents/${path}?ref=${REPO.branch}`);
      if (file.encoding === 'base64') return decode(file.content);
      // Files over 1 MB come without content; the blob endpoint has it.
      return decode((await request<FileResponse>(`/git/blobs/${file.sha}`)).content);
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return null;
      // Without a token GitHub allows few requests an hour. The raw copy has no such limit but may lag.
      const response = await fetch(`${RAW}/${path}?t=${Date.now()}`, { cache: 'no-store', referrerPolicy: 'no-referrer' });
      if (response.status === 404) return null;
      if (!response.ok) throw error;
      return response.text();
    }
  },

  async head(token) {
    return (await request<{ object: { sha: string } }>(`/git/ref/heads/${REPO.branch}`, token)).object.sha;
  },

  async files(token, head) {
    const { tree, truncated } = await request<{ tree: { path: string; type: string; sha: string }[]; truncated: boolean }>(
      `/git/trees/${await treeOf(token, head)}?recursive=1`,
      token,
    );
    if (truncated) throw new Error('There are too many data files to list.');
    return Object.fromEntries(tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
  },

  async blob(token, id) {
    const cached = blobs.get(id);
    if (cached !== undefined) return cached;
    const text = decode((await request<FileResponse>(`/git/blobs/${id}`, token)).content);
    blobs.set(id, text);
    return text;
  },

  async commit(token, writes, head) {
    const sha = await commitTree(token, writes, { commit: head, tree: await treeOf(token, head) });
    try {
      // Not forced, so GitHub refuses if the branch has moved.
      await request(`/git/refs/heads/${REPO.branch}`, token, { method: 'PATCH', body: { sha, force: false } });
    } catch (error) {
      if (error instanceof GitHubError && error.status === 422) throw new GitHubError(409, error.message);
      throw error;
    }
  },

  /** Makes the data branch with no history in common with the code. */
  async create(token, writes) {
    const sha = await commitTree(token, writes);
    await post(token, '/git/refs', { ref: `refs/heads/${REPO.branch}`, sha });
  },
};
