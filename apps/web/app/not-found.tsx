import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <p className="glitch h-display text-7xl font-black text-cy-red glow-text" data-text="404">404</p>
      <p className="mt-4 font-mono text-sm text-cy-muted">{'>'} path tidak ditemukan di grid.</p>
      <Link href="/" className="mt-8 inline-block border border-cy-red px-5 py-2 font-mono text-xs uppercase tracking-[0.2em] text-cy-red hover:bg-cy-red hover:text-black">
        Kembali ke base
      </Link>
    </div>
  );
}
