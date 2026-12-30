import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon, Need } from './common';

export interface Group {
  label?: string;
  options: readonly { value: string; label: string; icon?: ReactNode }[];
}

/**
 * A dropdown drawn by the app. The list is a popover, so it sits above everything and closes on
 * Escape or an outside tap without extra code.
 */
export function Select({
  label,
  hideLabel,
  required,
  compact,
  value,
  groups,
  placeholder = 'Choose…',
  onChange,
}: {
  label: string;
  hideLabel?: boolean;
  /** Shown beside the label. Left out where there is no label to show. */
  required?: boolean;
  /** A small button showing only this, for tight rows. */
  compact?: ReactNode;
  value: string;
  groups: readonly Group[];
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const selected = groups.flatMap((g) => g.options).find((o) => o.value === value);

  const options = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role=option]') ?? [])];

  /** Below the button, or above it when there is more room there. */
  const place = () => {
    const button = trigger.current?.getBoundingClientRect();
    const list = menu.current;
    if (!button || !list) return;
    const below = window.innerHeight - button.bottom;
    const up = below < 240 && button.top > below;
    const width = Math.max(button.width, 192);
    list.style.width = `${width}px`;
    list.style.left = `${Math.max(8, Math.min(button.left, window.innerWidth - width - 8))}px`;
    list.style.top = up ? 'auto' : `${button.bottom + 4}px`;
    list.style.bottom = up ? `${window.innerHeight - button.top + 4}px` : 'auto';
    list.style.maxHeight = `${Math.min(320, (up ? button.top : below) - 12)}px`;
  };

  useEffect(() => {
    if (!open) return;
    const all = options();
    (all.find((o) => o.ariaSelected === 'true') ?? all[0])?.focus();
    // The list does not follow the page, so close it when the page moves.
    const close = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) menu.current?.hidePopover();
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  const choose = (next: string) => {
    menu.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
    onChange(next);
  };

  /** Arrows, Home and End move; typing a letter jumps to the next option starting with it. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Tab') return menu.current?.hidePopover();
    const all = options();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    let next: HTMLButtonElement | undefined;
    if (event.key === 'ArrowDown') next = all[Math.min(at + 1, all.length - 1)];
    else if (event.key === 'ArrowUp') next = all[Math.max(at - 1, 0)];
    else if (event.key === 'Home') next = all[0];
    else if (event.key === 'End') next = all.at(-1);
    else if (event.key.length === 1 && event.key !== ' ') {
      const letter = event.key.toLowerCase();
      next = [...all.slice(at + 1), ...all].find((o) => o.textContent?.toLowerCase().startsWith(letter));
    } else return;
    event.preventDefault();
    next?.focus();
  };

  return (
    <div className="select field">
      {!hideLabel && (
        <span id={`${id}-label`}>
          {label}
          <Need required={required} />
        </span>
      )}
      <button
        type="button"
        ref={trigger}
        className={compact === undefined ? 'select-trigger' : 'select-trigger compact'}
        popoverTarget={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selected?.label ?? placeholder}`}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            menu.current?.showPopover();
          }
        }}
      >
        {compact ?? (
          <>
            {selected?.icon}
            <span className={selected ? undefined : 'hint'}>{selected?.label ?? placeholder}</span>
            <Icon name="chevron" />
          </>
        )}
      </button>
      <div
        id={id}
        ref={menu}
        popover="auto"
        role="listbox"
        aria-label={label}
        className="menu"
        onKeyDown={onKeyDown}
        onBeforeToggle={(event) => event.newState === 'open' && place()}
        onToggle={(event) => setOpen(event.newState === 'open')}
      >
        {groups.map((group) => (
          <div key={group.label ?? ''} role="group" aria-label={group.label}>
            {group.label && <div className="menu-heading">{group.label}</div>}
            {group.options.map((option) => (
              <button type="button" role="option" key={option.value} aria-selected={option.value === value} onClick={() => choose(option.value)}>
                {option.icon}
                {option.label}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
