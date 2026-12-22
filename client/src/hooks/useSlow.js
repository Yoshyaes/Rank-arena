import { useEffect, useState } from 'react';

// How long an answer can take before the waiting copy admits it is slow.
export const SLOW_MS = 2500;

/** True once `active` has been on for `ms` without a break. */
export default function useSlow(active, ms = SLOW_MS) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    const t = setTimeout(() => setSlow(true), ms);
    return () => { clearTimeout(t); setSlow(false); };
  }, [active, ms]);
  return active && slow;
}
