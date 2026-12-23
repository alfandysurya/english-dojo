// A new version waits until no lesson, review or game is open. This is only mounted on the four tabs and item cards.
import { useEffect } from 'react';

type Update = { ready: boolean; apply: () => void };
let update: Update = { ready: false, apply: () => {} };
const listeners = new Set<() => void>();

export function offerUpdate(apply: () => void) {
  update = { ready: true, apply };
  listeners.forEach((f) => f());
}

export function UpdateBetweenSessions() {
  useEffect(() => {
    const go = () => { if (update.ready) { update.ready = false; update.apply(); } };
    go();
    listeners.add(go);
    return () => { listeners.delete(go); };
  }, []);
  return null;
}
