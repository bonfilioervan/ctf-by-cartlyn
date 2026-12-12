import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { AuthProvider } from '@/components/auth';
import { Navbar } from '@/components/navbar';
import { ToastProvider } from '@/components/toast';

export const metadata: Metadata = {
  title: { default: 'CTF by Cartlyn', template: '%s · CTF by Cartlyn' },
  description: 'Platform Capture The Flag: Learning Mode, Practice Mode, Competition Mode dengan Docker lab terisolasi.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className="font-sans antialiased">
        <AuthProvider>
          <ToastProvider>
            <Navbar />
            <main className="mx-auto min-h-[calc(100vh-7rem)] max-w-7xl px-4 py-8">{children}</main>
            <footer className="border-t border-cy-line py-5">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 font-mono text-[11px] uppercase tracking-[0.2em] text-cy-dim">
                <span>© {new Date().getFullYear()} CTF by Cartlyn</span>
                <span>hack the planet · responsibly</span>
              </div>
            </footer>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
