'use client';
import clsx from 'clsx';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Tone = 'ok' | 'error' | 'info' | 'blood';
interface Toast {
  id: number;
  text: string;
  tone: Tone;
}

const Ctx = createContext<(text: string, tone?: Tone) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Tone = 'info') => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, text, tone }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), tone === 'blood' ? 6000 : 4000);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[70] flex w-80 flex-col gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={clsx(
              'pointer-events-auto border px-4 py-3 font-mono text-sm shadow-lg backdrop-blur',
              t.tone === 'ok' && 'border-emerald-700 bg-emerald-950/80 text-emerald-200',
              t.tone === 'error' && 'border-red-800 bg-red-950/85 text-red-200',
              t.tone === 'info' && 'border-cy-line2 bg-cy-panel/95 text-cy-text',
              t.tone === 'blood' && 'border-cy-red bg-black/90 text-cy-red shadow-neon-lg',
            )}
          >
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
