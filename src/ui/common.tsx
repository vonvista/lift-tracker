import { animate } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';

export const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Tracks a slow action: whether it is running and what went wrong. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);

  const run = async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const submit = (action: () => Promise<void>) => (event: FormEvent) => {
    event.preventDefault();
    void run(action);
  };

  return { busy, error, run, submit };
}

/** Says beside a label whether the field has to be filled in. */
export const Need = ({ required }: { required?: boolean }) =>
  required ? (
    <b className="required" title="Required" aria-hidden="true">
      *
    </b>
  ) : (
    <em className="optional">Optional</em>
  );

export function Field({
  label,
  onValue,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; onValue: (value: string) => void }) {
  return (
    <label className="field">
      <span>
        {label}
        <Need required={input.required} />
      </span>
      <input {...input} onChange={(e) => onValue(e.target.value)} />
    </label>
  );
}

/** A row of choices with a sliding highlight handled in CSS. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export const formatNumber = (value: number, digits = 0) =>
  value.toLocaleString(undefined, { maximumFractionDigits: digits });

export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const controls = animate(from.current, value, {
      duration: 0.7,
      ease: 'easeOut',
      onUpdate: (v) => {
        from.current = v;
        setShown(v);
      },
    });
    return () => controls.stop();
  }, [value]);
  return <>{formatNumber(shown)}</>;
}

const ICONS = {
  log: 'M12 5v14M5 12h14',
  exercises: 'M3 9v6M6.5 6v12M17.5 6v12M21 9v6M6.5 12h11',
  routines: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  history: 'M3 12a9 9 0 1 0 3-6.7M3 4v4h4M12 7v5l3 2',
  analytics: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  close: 'M6 6l12 12M18 6L6 18',
  chevron: 'M6 9l6 6 6-6',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4',
} as const;

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** A dumbbell drawn in blocks, as on the tab icon. */
export const Logo = () => (
  <span className="logo">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M4 11h3v10h-3zM8 7h4v18h-4zM12 14h8v4h-8zM20 7h4v18h-4zM25 11h3v10h-3z" />
    </svg>
  </span>
);
