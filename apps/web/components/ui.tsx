'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { AlertTriangle, Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Category, Difficulty } from '@/lib/format';

type Variant = 'primary' | 'ghost' | 'outline' | 'danger';

export function Button({
  variant = 'primary',
  loading,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.18em] transition disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-cy-red text-black hover:bg-[#ff4560] hover:shadow-neon-lg',
        variant === 'outline' && 'border border-cy-red/70 text-cy-red hover:bg-cy-red/10 hover:shadow-neon',
        variant === 'ghost' && 'text-cy-muted hover:bg-white/5 hover:text-white',
        variant === 'danger' && 'border border-red-900 bg-red-950/60 text-red-300 hover:bg-red-900/60',
        className,
      )}
      style={{ clipPath: 'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 8px 100%, 0 calc(100% - 8px))' }}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function LinkButton({ href, children, variant = 'primary', className }: { href: string; children: ReactNode; variant?: Variant; className?: string }) {
  return (
    <Link
      href={href}
      className={clsx(
        'inline-flex items-center justify-center gap-2 px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.18em] transition',
        variant === 'primary' && 'bg-cy-red text-black hover:bg-[#ff4560] hover:shadow-neon-lg',
        variant === 'outline' && 'border border-cy-red/70 text-cy-red hover:bg-cy-red/10 hover:shadow-neon',
        variant === 'ghost' && 'text-cy-muted hover:bg-white/5 hover:text-white',
        className,
      )}
      style={{ clipPath: 'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 8px 100%, 0 calc(100% - 8px))' }}
    >
      {children}
    </Link>
  );
}

export function Panel({ className, children, hover, tag }: { className?: string; children: ReactNode; hover?: boolean; tag?: boolean }) {
  return <div className={clsx('panel p-5', hover && 'panel-hover', tag && 'corner-tag', className)}>{children}</div>;
}

export function Badge({ children, tone = 'default', className }: { children: ReactNode; tone?: 'default' | 'red' | 'ok' | 'warn' | 'muted'; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em]',
        tone === 'default' && 'border-cy-line2 text-cy-text/80',
        tone === 'red' && 'border-cy-red/60 bg-cy-red/10 text-cy-red',
        tone === 'ok' && 'border-emerald-700/60 bg-emerald-500/10 text-cy-ok',
        tone === 'warn' && 'border-amber-700/60 bg-amber-500/10 text-cy-warn',
        tone === 'muted' && 'border-cy-line text-cy-dim',
        className,
      )}
    >
      {children}
    </span>
  );
}

const DIFF_TONE: Record<Difficulty, string> = {
  EASY: 'border-emerald-700/50 text-emerald-300',
  MEDIUM: 'border-amber-700/50 text-amber-300',
  HARD: 'border-red-700/60 text-red-400',
  INSANE: 'border-fuchsia-700/60 text-fuchsia-300',
};

export function DifficultyBadge({ value }: { value: Difficulty }) {
  return <span className={clsx('border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.15em]', DIFF_TONE[value])}>{value}</span>;
}

const CAT_ICON: Record<Category, string> = {
  WEB: '🌐',
  CRYPTO: '🔐',
  FORENSICS: '🔎',
  PWN: '💥',
  REVERSE: '🧬',
  OSINT: '🛰️',
  LINUX: '🐧',
  MISC: '🧩',
};

export function CategoryBadge({ value }: { value: Category }) {
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.15em] text-cy-muted">
      <span aria-hidden>{CAT_ICON[value]}</span>
      {value}
    </span>
  );
}

export function Spinner({ label = 'Memuat...' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-10 font-mono text-sm text-cy-muted">
      <Loader2 className="h-4 w-4 animate-spin text-cy-red" />
      {label}
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 border border-red-900/70 bg-red-950/30 p-4 font-mono text-sm text-red-300">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="border border-dashed border-cy-line2 p-10 text-center">
      <p className="h-display text-sm text-cy-muted">{title}</p>
      {children && <div className="mt-3 text-sm text-cy-dim">{children}</div>}
    </div>
  );
}

export function PageHeader({ kicker, title, children, actions }: { kicker?: string; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-4 border-b border-cy-line pb-6 md:flex-row md:items-end md:justify-between">
      <div>
        {kicker && <p className="label mb-2 text-cy-red">{'// '}{kicker}</p>}
        <h1 className="h-display text-2xl text-white md:text-3xl">{title}</h1>
        {children && <div className="mt-2 max-w-3xl text-sm text-cy-muted">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div className="flex flex-wrap gap-1 border-b border-cy-line">
      {items.map((i) => (
        <button
          key={i.value}
          onClick={() => onChange(i.value)}
          className={clsx(
            '-mb-px border-b-2 px-4 py-2 font-mono text-xs uppercase tracking-[0.18em] transition',
            value === i.value ? 'border-cy-red text-white' : 'border-transparent text-cy-muted hover:text-white',
          )}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label mb-1.5 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-cy-dim">{hint}</span>}
    </label>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <Panel className="p-4">
      <p className="label">{label}</p>
      <p className="mt-2 font-display text-2xl font-bold text-white">{value}</p>
      {sub && <p className="mt-1 font-mono text-xs text-cy-muted">{sub}</p>}
    </Panel>
  );
}

export function Avatar({ name, url, size = 32 }: { name: string; url?: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} referrerPolicy="no-referrer" className="border border-cy-line2 object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="inline-flex items-center justify-center border border-cy-red/50 bg-cy-red/10 font-display text-xs font-bold text-cy-red"
      style={{ width: size, height: size }}
    >
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}
