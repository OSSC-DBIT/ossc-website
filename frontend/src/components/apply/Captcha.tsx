'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

// Self-hosted captcha (no third party). The server issues a single-use challenge; a Web Worker
// finds a proof-of-work nonce (see /public/captcha-worker.js and backend/src/services/captcha.js).

export interface CaptchaSolution {
  challenge: string;
  nonce: string;
}

export interface CaptchaHandle {
  /** Discard the current solution and solve a fresh challenge (solutions are single use). */
  reset: () => void;
}

type State = 'idle' | 'working' | 'done' | 'error';

export const Captcha = forwardRef<CaptchaHandle, { onSolved: (s: CaptchaSolution | null) => void }>(function Captcha({ onSolved }, ref) {
  const [state, setState] = useState<State>('idle');
  const [progress, setProgress] = useState(0);
  const worker = useRef<Worker | null>(null);
  const cb = useRef(onSolved);
  cb.current = onSolved;

  const stop = () => {
    worker.current?.terminate();
    worker.current = null;
  };

  const start = useCallback(async () => {
    stop();
    cb.current(null);
    setProgress(0);
    setState('working');
    try {
      const { challenge, difficulty } = await api<{ challenge: string; difficulty: number }>('/apply/captcha', { method: 'POST' });
      const w = new Worker('/captcha-worker.js');
      worker.current = w;
      w.onmessage = (e: MessageEvent<{ done: boolean; nonce?: string; tried?: number; expected?: number }>) => {
        if (e.data.done && e.data.nonce) {
          stop();
          setState('done');
          cb.current({ challenge, nonce: e.data.nonce });
        } else if (e.data.tried && e.data.expected) {
          // Expected work, not a guarantee; cap below 100 until actually solved.
          setProgress(Math.min(95, Math.round((e.data.tried / e.data.expected) * 100)));
        }
      };
      w.onerror = () => {
        stop();
        setState('error');
      };
      w.postMessage({ challenge, difficulty });
    } catch {
      setState('error');
    }
  }, []);

  useImperativeHandle(ref, () => ({ reset: () => void start() }), [start]);
  useEffect(() => stop, []);

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border px-4 py-3 text-sm',
        state === 'done' ? 'border-green-500/40 bg-green-500/5' : state === 'error' ? 'border-red-500/40' : 'border-line-strong bg-bg',
      )}
      role="group"
      aria-label="Human verification"
    >
      {state === 'idle' && (
        <>
          <ShieldCheck className="size-5 shrink-0 text-brand" aria-hidden="true" />
          <span className="flex-1 text-muted-foreground">Confirm you are human before submitting.</span>
          <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={start}>
            Verify
          </button>
        </>
      )}
      {state === 'working' && (
        <>
          <Loader2 className="size-5 shrink-0 animate-spin text-brand" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-muted-foreground" aria-live="polite">
              Verifying your browser...
            </p>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <div className="h-full bg-brand transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </>
      )}
      {state === 'done' && (
        <>
          <CheckCircle2 className="size-5 shrink-0 text-green-400" aria-hidden="true" />
          <span className="flex-1 text-ink" aria-live="polite">
            Verified
          </span>
        </>
      )}
      {state === 'error' && (
        <>
          <span className="flex-1 text-red-300" role="alert">
            Verification failed. Check your connection and try again.
          </span>
          <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={start}>
            <RefreshCw className="size-3.5" aria-hidden="true" /> Retry
          </button>
        </>
      )}
    </div>
  );
});
