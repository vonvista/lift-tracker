import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import type { Session } from '../lib/crypto';
import type { Contents, Unit } from '../lib/data';
import type { Backend } from '../lib/github';
import { save, type Change, type Unlocked } from '../lib/store';
import { toRows } from '../lib/stats';
import { errorMessage, Icon, Logo, Segmented } from './common';
import { Exercises } from './Exercises';
import { History } from './History';
import { LogForm } from './LogForm';
import { Settings } from './Settings';
import { useAutoLock } from './useAutoLock';

// Loaded on demand: the charting library is most of the download.
const Analytics = lazy(() => import('./Analytics'));

const TABS = [
  ['log', 'Log'],
  ['history', 'History'],
  ['exercises', 'Exercises'],
  ['analytics', 'Analytics'],
  ['settings', 'Settings'],
] as const;

type Tab = (typeof TABS)[number][0];

export type Save = (
  change: Change,
  message: string,
  /** A new password's session, or a new GitHub token to read and write with. */
  replace?: { session?: Session; token?: string },
) => Promise<void>;

export function Shell({
  backend,
  unlocked,
  onSaved,
  onLock,
}: {
  backend: Backend;
  unlocked: Unlocked;
  onSaved: (contents: Contents, session: Session) => void;
  onLock: (notice?: string) => void;
}) {
  const { contents, warning } = unlocked;
  const [tab, setTab] = useState<Tab>('log');
  const [toast, setToast] = useState('');
  const toastTimer = useRef(0);
  useAutoLock(onLock);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3500);
  }, []);

  // Saves run one at a time, each with the session and token left by the one before.
  const latest = useRef({ session: unlocked.session, token: contents.githubToken });
  const queue = useRef(Promise.resolve());

  const persist: Save = useCallback(
    (change, message, replace) => {
      const run = queue.current.then(async () => {
        const { session, token } = latest.current;
        const next = replace?.session ?? session;
        const saved = await save(backend, session, replace?.token ?? token, change, next);
        latest.current = { session: next, token: saved.githubToken };
        onSaved(saved, latest.current.session);
        notify(message);
      });
      queue.current = run.catch(() => {});
      return run;
    },
    [backend, notify, onSaved],
  );

  // For quick actions with no form to show an error in.
  const quickSave = (change: Change, message: string) =>
    persist(change, message).catch((error: unknown) => notify(errorMessage(error)));

  const rows = useMemo(() => toRows(contents, contents.unit), [contents]);
  const setUnit = (unit: Unit) => void quickSave((c) => ({ ...c, unit }), `Showing ${unit}`);

  return (
    <div className="shell">
      <header>
        <Logo />
        <h1>Lift Tracker</h1>
        <Segmented label="Display unit" value={contents.unit} options={[['lb', 'lb'], ['kg', 'kg']]} onChange={setUnit} />
        <button className="icon-button" aria-label="Lock" title="Lock" onClick={() => onLock()}>
          <Icon name="lock" />
        </button>
      </header>

      {/* layoutRoot keeps the highlight in place when the page scroll changes between tabs. */}
      <motion.nav layoutRoot>
        {TABS.map(([key, label]) => (
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
            {tab === key && <motion.span layoutId="tab" className="tab-highlight" />}
            <Icon name={key} />
            <span>{label}</span>
          </button>
        ))}
      </motion.nav>

      {warning && <p className="banner">{warning}</p>}

      <motion.main key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        {tab === 'log' && <LogForm contents={contents} save={persist} onAddExercise={() => setTab('exercises')} />}
        {tab === 'exercises' && <Exercises contents={contents} save={persist} />}
        {tab === 'history' && <History contents={contents} rows={rows} save={persist} />}
        {tab === 'analytics' && (
          <Suspense fallback={<div className="spinner" />}>
            <Analytics rows={rows} unit={contents.unit} />
          </Suspense>
        )}
        {tab === 'settings' && <Settings contents={contents} save={persist} />}
      </motion.main>

      <AnimatePresence>
        {toast && (
          <motion.div className="toast" role="status" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
