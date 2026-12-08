import React from 'react';

export function Btn({
  children,
  onClick,
  kind = 'primary',
  disabled,
  type = 'button',
  ...rest
}: {
  children: React.ReactNode;
  onClick?: () => void;
  kind?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  type?: 'button' | 'submit';
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'onClick' | 'disabled'>) {
  // Every attribute reaches the button: the panel tags its controls with data-testid so a test
  // can find the exact control it is proving, and dropping those silently made the hooks dead.
  return (
    <button {...rest} type={type} className={`btn btn-${kind}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

// One picker for the whole site. A native select opens the operating system's own white list,
// which on Android and Safari ignores every colour we set, so the closed control and the open
// list are both ours and both read the control tokens. Keyboard: arrows, Home/End, Enter, Esc.
export function Pick({
  label,
  value,
  onChange,
  options,
  ariaLabel,
  compact,
  buttonLabel,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  ariaLabel?: string;
  compact?: boolean;
  buttonLabel?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const wrap = React.useRef<HTMLSpanElement>(null);
  const btn = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent | TouchEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('touchstart', away, { passive: true });
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('touchstart', away);
    };
  }, [open]);

  const current = options.find((o) => o.value === value) || options[0];
  const commit = (i: number) => {
    const o = options[i];
    if (o) onChange(o.value);
    setOpen(false);
    btn.current?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActive(Math.max(0, options.findIndex((o) => o.value === value)));
        setOpen(true);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(options.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      commit(active);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <span className={`pick${compact ? ' pick-compact' : ''}`} ref={wrap} onKeyDown={onKeyDown}>
      {label ? <span className="pick-label">{label}</span> : null}
      <button
        type="button"
        ref={btn}
        className={`pick-btn${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || label}
        onClick={() => {
          setActive(Math.max(0, options.findIndex((o) => o.value === value)));
          setOpen((o) => !o);
        }}
      >
        <span className="pick-value">{buttonLabel ?? (current ? current.label : '')}</span>
        <span className="pick-caret" aria-hidden="true" />
      </button>
      {open && (
        <ul className="pick-list" role="listbox" aria-label={ariaLabel || label} tabIndex={-1}>
          {options.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={`pick-item${i === active ? ' is-active' : ''}${o.value === value ? ' is-on' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => commit(i)}
            >
              <span>{o.label}</span>
              {o.value === value ? <span className="pick-check" aria-hidden="true">✓</span> : null}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

// Named for what it is: the site's own choice control, not the browser's <select>.
export function ChoiceField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <span className="field field-pick">
      <Pick label={label} value={value} onChange={onChange} options={options} />
    </span>
  );
}

export function Badge({ children, tone = 'plain' }: { children: React.ReactNode; tone?: 'plain' | 'accent' | 'warn' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Notice({ children, tone = 'plain' }: { children: React.ReactNode; tone?: 'plain' | 'warn' | 'error' }) {
  return <p className={`notice notice-${tone}`}>{children}</p>;
}

export function Spinner({ label }: { label: string }) {
  return <p className="spinner">{label}</p>;
}

export function Switch({
  checked,
  onChange,
  label,
  testId,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  testId?: string;
  disabled?: boolean;
}) {
  const toggle = () => { if (!disabled) onChange(!checked); };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`sw${checked ? ' is-on' : ''}`}
      data-testid={testId}
      disabled={disabled}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
      }}
    >
      <span className="sw-track" aria-hidden="true"><span className="sw-thumb" /></span>
    </button>
  );
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  testId,
  suffix,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  label: string;
  testId?: string;
  suffix?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));
  const fromX = (clientX: number) => {
    const el = ref.current;
    if (!el) return value;
    const r = el.getBoundingClientRect();
    if (!r.width) return value;
    const rtl = getComputedStyle(el).direction === 'rtl';
    const frac = rtl ? (r.right - clientX) / r.width : (clientX - r.left) / r.width;
    return clamp(min + Math.min(1, Math.max(0, frac)) * (max - min));
  };
  const pct = max === min ? 0 : ((value - min) / (max - min)) * 100;
  return (
    <div
      className="sld"
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${value}${suffix || ''}`}
      data-testid={testId}
      onKeyDown={(e) => {
        const el = ref.current;
        const rtl = el ? getComputedStyle(el).direction === 'rtl' : false;
        const dir = rtl ? -1 : 1;
        let next: number | null = null;
        if (e.key === 'ArrowRight') next = value + step * dir;
        else if (e.key === 'ArrowLeft') next = value - step * dir;
        else if (e.key === 'ArrowUp') next = value + step;
        else if (e.key === 'ArrowDown') next = value - step;
        else if (e.key === 'Home') next = min;
        else if (e.key === 'End') next = max;
        else if (e.key === 'PageUp') next = value + step * 10;
        else if (e.key === 'PageDown') next = value - step * 10;
        if (next === null) return;
        e.preventDefault();
        onChange(clamp(next));
      }}
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        setDragging(true);
        onChange(fromX(e.clientX));
      }}
      onPointerMove={(e) => { if (dragging) onChange(fromX(e.clientX)); }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      <span className="sld-track"><span className="sld-fill" style={{ width: `${pct}%` }} /></span>
      <span className="sld-thumb" style={{ insetInlineStart: `calc(${pct}% - 11px)` }} />
    </div>
  );
}
