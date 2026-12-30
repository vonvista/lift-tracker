import { AnimatePresence, motion } from 'motion/react';
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import type { Session, UserRecord } from '../lib/crypto';
import type { Contents, Journal, Unit } from '../lib/data';
import type { Backend } from '../lib/github';
import { save, type Change, type Unlocked } from '../lib/store';
import { toRows } from '../lib/stats';
import { errorMessage, Icon, Logo, Segmented } from './common';
import { Exercises } from './Exercises';
import { History } from './History';
import { LogForm } from './LogForm';
import { Routines } from './Routines';
import { useRestTimer } from './RestTimer';
import { Settings } from './Settings';
import { useAutoLock } from './useAutoLock';
import { useCelebration } from './Celebration';

// Loaded on demand: the charting library is most of the download.
const Analytics = lazy(() => import('./Analytics'));

const TABS = [
  ['log', 'Log'],
  ['history', 'History'],
  ['routines', 'Routines'],
  ['exercises', 'Exercises'],
  ['analytics', 'Analytics'],
  ['settings', 'Settings'],
] as const;

type Tab = (typeof TABS)[number][0];

export type Save = (
  change: Change,
  message: string,
  /** New user records, a new password's session, or a new GitHub token to read and write with. */
  extra?: { added?: UserRecord[]; session?: Session; token?: string },
) => Promise<void>;

/** Saves a change to the logged-in user's own log. */
export type SaveJournal = (change: (journal: Journal) => Journal, message: string) => Promise<void>;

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
  const timer = useRestTimer();
  const celebration = useCelebration();

  const notify = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3500);
  }, []);

  // Saves run one at a time, each with the session and token left by the one before.
  const latest = useRef({ session: unlocked.session, token: contents.githubToken });
  const queue = useRef(Promise.resolve());

  const persist: Save = useCallback(
    (change, message, extra) => {
      const run = queue.current.then(async () => {
        const { session, token } = latest.current;
        const next = extra?.session ?? session;
        const saved = await save(backend, session, extra?.token ?? token, change, { next, added: extra?.added });
        latest.current = { session: next, token: saved.githubToken };
        onSaved(saved, latest.current.session);
        notify(message);
      });
      queue.current = run.catch(() => {});
      return run;
    },
    [backend, notify, onSaved],
  );

  const { journal } = contents;
  const me = contents.accounts.find((a) => a.id === unlocked.session.userId);
  if (!me) throw new Error('This user has been removed.');

  const saveJournal: SaveJournal = (change, message) => persist((c) => ({ ...c, journal: change(c.journal) }), message);

  const rows = useMemo(() => toRows(journal, journal.unit), [journal]);
  // A quick action with no form to show an error in.
  const setUnit = (unit: Unit) =>
    void saveJournal((j) => ({ ...j, unit }), `Showing ${unit}`).catch((error: unknown) => notify(errorMessage(error)));

  return (
    <div className="shell">
      <header>
        <Logo />
        <h1>Lift Tracker</h1>
        <span className="username">
          <i aria-hidden="true">{me.username.slice(0, 1)}</i>
          <span>{me.username}</span>
        </span>
        <Segmented label="Display unit" value={journal.unit} options={[['lb', 'lb'], ['kg', 'kg']]} onChange={setUnit} />
        <button className="icon-button" aria-label="Log out" title="Log out" onClick={() => onLock()}>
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

      <motion.main key={tab} className={`tab-${tab}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        {tab === 'log' && <LogForm userId={me.id} journal={journal} save={saveJournal} onRest={timer.start} onRecords={celebration.celebrate} onAddExercise={() => setTab('exercises')} />}
        {tab === 'routines' && <Routines journal={journal} save={saveJournal} />}
        {tab === 'exercises' && <Exercises journal={journal} save={saveJournal} />}
        {tab === 'history' && <History journal={journal} rows={rows} save={saveJournal} />}
        {tab === 'analytics' && (
          <Suspense fallback={<div className="spinner" />}>
            <Analytics rows={rows} unit={journal.unit} />
          </Suspense>
        )}
        {tab === 'settings' && <Settings contents={contents} me={me} save={persist} />}
      </motion.main>

      {timer.view}
      {celebration.view}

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
