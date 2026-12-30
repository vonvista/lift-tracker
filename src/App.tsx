import { useCallback, useEffect, useState } from 'react';
import { isLegacy } from './lib/crypto';
import { github, type Backend } from './lib/github';
import type { Unlocked } from './lib/store';
import { Migrate, Setup, Unlock } from './ui/Auth';
import { errorMessage, Logo } from './ui/common';
import { Shell } from './ui/Shell';

type State =
  | { screen: 'loading' }
  | { screen: 'error'; message: string }
  | { screen: 'setup' }
  | { screen: 'migrate' }
  | { screen: 'locked'; notice?: string }
  | ({ screen: 'open' } & Unlocked);

/** `?demo` in development runs against made-up data instead of GitHub. */
async function chooseBackend(): Promise<Backend> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
    const { demoBackend } = await import('./lib/demo');
    return demoBackend();
  }
  return github;
}

let backendPromise: Promise<Backend> | undefined;

export function App() {
  const [backend, setBackend] = useState<Backend>();
  const [state, setState] = useState<State>({ screen: 'loading' });

  const check = useCallback(async () => {
    setState({ screen: 'loading' });
    try {
      const chosen = await (backendPromise ??= chooseBackend());
      setBackend(chosen);
      const stored = await chosen.read();
      setState({ screen: !stored ? 'setup' : isLegacy(stored.text) ? 'migrate' : 'locked' });
    } catch (error) {
      setState({ screen: 'error', message: errorMessage(error) });
    }
  }, []);

  useEffect(() => void check(), [check]);

  const lock = useCallback((notice?: string) => setState({ screen: 'locked', notice }), []);

  if (state.screen === 'error') {
    return (
      <main className="auth card">
        <Logo />
        <p className="error">{state.message}</p>
        <button className="primary" onClick={() => void check()}>
          Try again
        </button>
      </main>
    );
  }
  if (state.screen === 'loading' || !backend) {
    return (
      <main className="auth">
        <div className="spinner" role="status" aria-label="Loading" />
      </main>
    );
  }

  const openApp = (unlocked: Unlocked) => setState({ screen: 'open', ...unlocked });

  if (state.screen === 'setup') return <Setup backend={backend} onDone={openApp} />;
  if (state.screen === 'migrate') return <Migrate backend={backend} onDone={openApp} />;
  if (state.screen === 'locked') return <Unlock backend={backend} notice={state.notice} onDone={openApp} />;
  return (
    <Shell
      backend={backend}
      unlocked={state}
      // Ignore a save that finishes after locking.
      onSaved={(contents, session) =>
        setState((s) => (s.screen === 'open' ? { ...s, contents, session, warning: undefined } : s))
      }
      onLock={lock}
    />
  );
}
