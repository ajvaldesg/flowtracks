import { useEffect, useState } from 'react';
import { useSimulationStore } from '../stores/simulationStore';

/** Drives the simulation with a fixed 120 ms cadence; the engine applies speed. */
export function useSimulationDriver(): void {
  const tick = useSimulationStore((state) => state.tick);

  useEffect(() => {
    const interval = window.setInterval(() => tick(120), 120);
    return () => window.clearInterval(interval);
  }, [tick]);
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
  }, []);

  return reduced;
}

export function useWallClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  return now;
}
