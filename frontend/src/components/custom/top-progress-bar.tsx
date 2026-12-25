import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { getActiveApiRequestCount, subscribeApiRequestCount } from '@/lib/api-progress';
import { cn } from '@/lib/utils';

const SHOW_DELAY_MS = 120;
const COMPLETE_DELAY_MS = 180;
const TRICKLE_INTERVAL_MS = 180;
const ROUTE_ADVANCE_MS = 60;
const ROUTE_FINISH_MS = 220;
const MAX_TRICKLE = 0.85;

export interface TopProgressBarProps {
  readonly loading?: boolean;
}

interface ProgressController {
  sync: () => void;
  sweep: () => void;
}

export function TopProgressBar({ loading = false }: TopProgressBarProps) {
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const apiCountRef = useRef(0);
  const externalLoadingRef = useRef(loading);
  const mountedRef = useRef(false);
  const prevPathRef = useRef(pathname);
  const controllerRef = useRef<ProgressController | null>(null);

  useEffect(() => {
    let shown = false;
    let sweeping = false;
    let trickleId: ReturnType<typeof setInterval> | null = null;
    const timers: Record<'delay' | 'hide' | 'advance' | 'finish', ReturnType<typeof setTimeout> | null> = {
      delay: null, hide: null, advance: null, finish: null,
    };
    const clear = (...keys: Array<keyof typeof timers>) => {
      for (const key of keys) {
        if (timers[key] !== null) clearTimeout(timers[key]);
        timers[key] = null;
      }
    };
    const clearTrickle = () => {
      if (trickleId !== null) clearInterval(trickleId);
      trickleId = null;
    };
    const isBusy = () => apiCountRef.current > 0 || externalLoadingRef.current;
    const startTrickle = () => {
      clearTrickle();
      trickleId = setInterval(() => {
        setProgress((v) => (v >= MAX_TRICKLE ? v : v + (MAX_TRICKLE - v) * 0.22));
      }, TRICKLE_INTERVAL_MS);
    };
    const finish = () => {
      clear('delay');
      clearTrickle();
      if (!shown) return;
      setProgress(1);
      clear('hide');
      timers.hide = setTimeout(() => {
        shown = false;
        timers.hide = null;
        setVisible(false);
        setProgress(0);
      }, COMPLETE_DELAY_MS);
    };
    const sync = () => {
      if (isBusy()) {
        clear('hide');
        if (shown || timers.delay !== null) return;
        timers.delay = setTimeout(() => {
          timers.delay = null;
          if (!isBusy()) return;
          shown = true;
          setVisible(true);
          setProgress(0.18);
          startTrickle();
        }, SHOW_DELAY_MS);
        return;
      }
      clear('delay');
      if (!sweeping) finish();
    };
    const sweep = () => {
      clear('delay', 'hide', 'advance', 'finish');
      clearTrickle();
      sweeping = true; shown = true;
      setVisible(true); setProgress(0.15);
      timers.advance = setTimeout(() => { timers.advance = null; setProgress(0.8); }, ROUTE_ADVANCE_MS);
      timers.finish = setTimeout(() => {
        timers.finish = null; sweeping = false;
        if (isBusy()) startTrickle();
        else finish();
      }, ROUTE_FINISH_MS);
    };

    controllerRef.current = { sync, sweep };
    apiCountRef.current = getActiveApiRequestCount();
    sync();
    const unsubscribe = subscribeApiRequestCount((count) => {
      apiCountRef.current = count;
      sync();
    });
    return () => {
      controllerRef.current = null;
      unsubscribe();
      clear('delay', 'hide', 'advance', 'finish');
      clearTrickle();
    };
  }, []);

  useEffect(() => {
    externalLoadingRef.current = loading;
    controllerRef.current?.sync();
  }, [loading]);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      prevPathRef.current = pathname;
      return;
    }
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;
    controllerRef.current?.sweep();
  }, [pathname]);

  return (
    <div
      role="progressbar"
      aria-label="Memuat halaman"
      aria-hidden={!visible}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={visible ? Math.round(progress * 100) : 0}
      data-slot="top-progress-bar"
      data-state={visible ? 'loading' : 'idle'}
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-100 h-[2.5px] transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div
        className="h-full w-full origin-left transform-gpu bg-primary shadow-[0_0_8px_color-mix(in_oklch,var(--primary)_60%,transparent)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ transform: `scaleX(${progress})` }}
      />
    </div>
  );
}
