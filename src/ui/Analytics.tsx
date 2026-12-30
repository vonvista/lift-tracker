import { motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { type Unit } from '../lib/data';
import { addDays, dayKey, formatDay, fromDayKey, startOfWeek } from '../lib/dates';
import { byDay, byMuscle, byPeriod, groupBy, records, summarize, type Period, type Row } from '../lib/stats';
import { CountUp, formatNumber, Segmented } from './common';
import { MUSCLE_CHOICES, MuscleIcon } from './MuscleIcon';
import { Select } from './Select';

const RANGES = [
  ['28', '4W'],
  ['91', '3M'],
  ['182', '6M'],
  ['365', '1Y'],
  ['all', 'All'],
] as const;
type Range = (typeof RANGES)[number][0];

const PROGRESS = [
  ['e1rm', 'Est. 1RM'],
  ['weight', 'Top weight'],
  ['volume', 'Volume'],
] as const;

const TOTALS = [
  ['volume', 'Volume'],
  ['sets', 'Sets'],
  ['workouts', 'Workouts'],
] as const;

const compact = new Intl.NumberFormat(undefined, { notation: 'compact' });

interface Point {
  label: string;
  value: number;
}

function ChartTooltip({ active, payload, suffix }: { active?: boolean; payload?: readonly { payload: Point }[]; suffix: string }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="tooltip">
      <strong>
        {formatNumber(point.value, 1)} {suffix}
      </strong>
      <span>{point.label}</span>
    </div>
  );
}

/** One series as a line or columns, with the same numbers available as a table. */
function Chart({ title, controls, type, data, suffix }: { title: string; controls: ReactNode; type: 'line' | 'bar'; data: Point[]; suffix: string }) {
  const [table, setTable] = useState(false);
  // A new key redraws the series instead of morphing it from unrelated points.
  const signature = data.map((p) => `${p.label}:${p.value}`).join();
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="var(--grid)" />
      <XAxis dataKey="label" tickLine={false} stroke="var(--axis)" tick={{ fill: 'var(--muted)', fontSize: 12 }} minTickGap={24} />
      <YAxis
        width={44}
        tickLine={false}
        axisLine={false}
        tick={{ fill: 'var(--muted)', fontSize: 12 }}
        tickFormatter={(v: number) => compact.format(v)}
        domain={type === 'line' ? ['auto', 'auto'] : [0, 'auto']}
        allowDecimals={false}
      />
      <Tooltip isAnimationActive={false} content={<ChartTooltip suffix={suffix} />} cursor={type === 'line' ? { stroke: 'var(--axis)' } : { fill: 'var(--hover)' }} />
    </>
  );

  return (
    <section className="card">
      <div className="row">
        <h2>{title}</h2>
        <button className="link" onClick={() => setTable(!table)}>
          {table ? 'Chart' : 'Table'}
        </button>
      </div>
      <div className="controls">{controls}</div>
      <div className="chart-body">
      {data.length === 0 ? (
        <p className="empty">Nothing in this range.</p>
      ) : table ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>{suffix || 'Count'}</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((p) => (
                <tr key={p.label}>
                  <td>{p.label}</td>
                  <td>{formatNumber(p.value, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          {type === 'line' ? (
            <LineChart data={data} margin={{ top: 8, right: 8 }}>
              {axes}
              <Line key={signature} animationDuration={450} dataKey="value" type="monotone" stroke="var(--series)" strokeWidth={2} dot={data.length < 40 ? { r: 4, fill: 'var(--series)', stroke: 'var(--surface)', strokeWidth: 2 } : false} activeDot={{ r: 6 }} />
            </LineChart>
          ) : (
            <BarChart data={data} margin={{ top: 8, right: 8 }}>
              {axes}
              <Bar key={signature} animationDuration={450} dataKey="value" fill="var(--series)" maxBarSize={24} radius={[4, 4, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      )}
      </div>
    </section>
  );
}

/** Sets per day, one column per week. */
function Heatmap({ rows, weeks }: { rows: Row[]; weeks: number }) {
  const [picked, setPicked] = useState('');
  const sets = new Map([...groupBy(rows, (r) => r.day)].map(([day, group]) => [day, summarize(group).sets]));
  const today = new Date();
  const first = addDays(startOfWeek(today), -7 * (weeks - 1));
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i)).filter((d) => d <= today);
  const max = Math.max(1, ...sets.values());
  const describe = (day: string) => `${formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' })}: ${sets.get(day) ?? 0} sets`;

  return (
    <section className="card">
      <h2>Consistency</h2>
      <p className="hint" aria-live="polite">
        {picked ? describe(picked) : 'Darker or brighter means more sets. Tap a day for details.'}
      </p>
      {/* Right-to-left scrolling starts the view at the newest week. */}
      <div className="heatmap-scroll">
        <div className="heatmap">
          {days.map((date) => {
            const key = dayKey(date);
            const level = Math.ceil(((sets.get(key) ?? 0) / max) * 4);
            return <button key={key} type="button" data-level={level} title={describe(key)} aria-label={describe(key)} onClick={() => setPicked(key)} onPointerEnter={() => setPicked(key)} onFocus={() => setPicked(key)} />;
          })}
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value, previous, unit }: { label: string; value: number; previous?: number; unit?: Unit }) {
  const change = previous ? Math.round(((value - previous) / previous) * 100) : undefined;
  return (
    <div className="card stat">
      <span className="hint">{label}</span>
      <strong>
        <CountUp value={value} />
        {unit && <small> {unit}</small>}
      </strong>
      <span className={change && change > 0 ? 'delta up' : 'delta'}>
        {change === undefined ? 'No earlier data' : `${change > 0 ? '▲' : change < 0 ? '▼' : '•'} ${Math.abs(change)}% vs previous`}
      </span>
    </div>
  );
}

export default function Analytics({ rows, unit }: { rows: Row[]; unit: Unit }) {
  const [range, setRange] = useState<Range>('91');
  const [muscle, setMuscle] = useState('');
  const [exercise, setExercise] = useState('');
  const [progress, setProgress] = useState<(typeof PROGRESS)[number][0]>('e1rm');
  const [total, setTotal] = useState<(typeof TOTALS)[number][0]>('volume');
  const [period, setPeriod] = useState<Period>('week');

  if (rows.length === 0) return <p className="empty">Log a workout to see your progress here.</p>;

  const today = new Date();
  const from = range === 'all' ? fromDayKey(rows[0]?.day ?? dayKey(today)) : addDays(today, 1 - Number(range));
  const fromKey = dayKey(from);
  const inRange = rows.filter((r) => r.day >= fromKey);

  const exercises = new Map(rows.filter((r) => !muscle || r.muscles.some((m) => m === muscle)).map((r) => [r.log.exerciseId, r.name]));
  const chosen = exercises.has(exercise) ? exercise : '';
  const matches = (r: Row) => (!muscle || r.muscles.some((m) => m === muscle)) && (!chosen || r.log.exerciseId === chosen);
  const filtered = inRange.filter(matches);

  const totals = summarize(filtered);
  const previousFrom = dayKey(addDays(from, -Number(range)));
  const before = range === 'all' ? [] : rows.filter((r) => r.day >= previousFrom && r.day < fromKey && matches(r));
  const previous = before.length ? summarize(before) : undefined;

  // Without a chosen exercise, follow the one trained most often.
  const counts = [...groupBy(filtered, (r) => r.log.exerciseId)].sort(([, a], [, b]) => b.length - a.length);
  const focus = counts[0];
  const trend = byDay(focus?.[1] ?? []).map((d) => ({ label: formatDay(d.day, { day: 'numeric', month: 'short', year: '2-digit' }), value: d[progress] }));

  const columns = byPeriod(filtered, period, from, today).map((p) => ({
    label: formatDay(p.start, period === 'week' ? { day: 'numeric', month: 'short' } : { month: 'short', year: '2-digit' }),
    value: p[total],
  }));

  // All muscles stay listed, so that the filter can be switched by clicking.
  const muscles = byMuscle(inRange);
  const muscleOrder = muscles.map((m) => m.muscle).join();
  const mostSets = Math.max(1, ...muscles.map((m) => m.sets));
  const weeks = Math.min(53, Math.max(13, Math.ceil((today.getTime() - from.getTime()) / 604_800_000) + 1));

  return (
    <>
      <div className="filters">
        <Segmented label="Date range" value={range} options={RANGES} onChange={setRange} />
        <Select label="Muscle group" hideLabel value={muscle} groups={[{ options: [{ value: '', label: 'All muscles' }, ...MUSCLE_CHOICES] }]} onChange={setMuscle} />
        <Select
          label="Exercise"
          hideLabel
          value={chosen}
          onChange={setExercise}
          groups={[
            {
              options: [
                { value: '', label: 'All exercises' },
                ...[...exercises].sort(([, a], [, b]) => a.localeCompare(b)).map(([id, name]) => ({ value: id, label: name })),
              ],
            },
          ]}
        />
      </div>

      <div className="stats">
        <Stat label="Workouts" value={totals.workouts} previous={previous?.workouts} />
        <Stat label="Volume" value={totals.volume} previous={previous?.volume} unit={unit} />
        <Stat label="Sets" value={totals.sets} previous={previous?.sets} />
        <Stat label="Reps" value={totals.reps} previous={previous?.reps} />
      </div>

      <Chart
        title={focus ? `Progress: ${focus[1][0]?.name}` : 'Progress'}
        type="line"
        data={trend}
        suffix={unit}
        controls={<Segmented label="Progress measure" value={progress} options={PROGRESS} onChange={setProgress} />}
      />

      <Chart
        title={`${TOTALS.find(([k]) => k === total)?.[1]} per ${period}`}
        type="bar"
        data={columns}
        suffix={total === 'volume' ? unit : total}
        controls={
          <>
            <Segmented label="Total" value={total} options={TOTALS} onChange={setTotal} />
            <Segmented label="Period" value={period} options={[['week', 'Weekly'], ['month', 'Monthly']]} onChange={setPeriod} />
          </>
        }
      />

      <section className="card">
        <h2>Sets by muscle group</h2>
        <p className="hint">Tap a muscle to filter.</p>
        {muscles.length === 0 && <p className="empty">Nothing in this range.</p>}
        {muscles.map((m) => (
          <motion.button layout="position" layoutDependency={muscleOrder} key={m.muscle} className="muscle" aria-pressed={muscle === m.muscle} onClick={() => setMuscle(muscle === m.muscle ? '' : m.muscle)}>
            <MuscleIcon muscle={m.muscle} />
            <span>{m.muscle}</span>
            <span className="track">
              <motion.span className="fill" initial={{ width: 0 }} animate={{ width: `${(m.sets / mostSets) * 100}%` }} />
            </span>
            <span className="count">{m.sets}</span>
          </motion.button>
        ))}
      </section>

      <Heatmap rows={rows.filter(matches)} weeks={weeks} />

      <section className="card">
        <h2>Personal records</h2>
        <p className="hint">All time, for the muscle and exercise chosen above.</p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Exercise</th>
                <th>Heaviest</th>
                <th>Best est. 1RM</th>
              </tr>
            </thead>
            <tbody>
              {records(rows.filter(matches)).map((r) => (
                <tr key={r.exerciseId}>
                  <td>{r.name}</td>
                  <td>
                    {formatNumber(r.heaviest.weight, 1)} {unit} × {r.heaviest.log.reps}
                    <span className="hint">{formatDay(r.heaviest.day)}</span>
                  </td>
                  <td>
                    {formatNumber(r.strongest.e1rm, 1)} {unit}
                    <span className="hint">{formatDay(r.strongest.day)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
