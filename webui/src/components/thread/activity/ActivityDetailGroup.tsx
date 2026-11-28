import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

interface ActivityDetailGroupValue {
  /** The one expanded row, or null when the reader collapsed it. */
  openKey: string | null;
  /** Mount-order registry; the last entry is the newest step in this group. */
  register: (key: string) => () => void;
  toggle: (key: string) => void;
}

const ActivityDetailGroupContext = createContext<ActivityDetailGroupValue | null>(null);

export function useActivityDetailGroup(): ActivityDetailGroupValue | null {
  return useContext(ActivityDetailGroupContext);
}

/**
 * Keeps one detail panel open per activity group.
 *
 * Rows register themselves as they mount, so the newest step in the group starts
 * open and the slot follows later steps while it is still on the tail. A panel the
 * reader opened by hand is theirs: a new step must not fold it away, and folding it
 * keeps it shut. Either way automatic following only resumes on a new arrival.
 */
export function ActivityDetailGroup({ children }: { children: ReactNode }) {
  const [order, setOrder] = useState<string[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openKeyRef = useRef<string | null>(null);
  // Collapsing is a decision about this slot. Re-running the follow-up on the
  // `following` flip would hand it straight back to the newest row, so the
  // reader could never fold the last step; only a new arrival resumes following.
  const dismissedRef = useRef(false);
  // Re-registering a row already in the block is a re-render, not a new step.
  // Only a genuinely new key may resume following.
  const knownKeysRef = useRef(new Set<string>());
  // Distinguishes the slot the follow-up chose from one the reader picked.
  const manualPickRef = useRef(false);

  const register = useCallback((key: string) => {
    if (!knownKeysRef.current.has(key)) {
      knownKeysRef.current.add(key);
      dismissedRef.current = false;
    }
    setOrder((current) => (current.includes(key) ? current : [...current, key]));
    return () => setOrder((current) => current.filter((item) => item !== key));
  }, []);

  useEffect(() => {
    if (order.length === 0 || dismissedRef.current) return;
    const newest = order[order.length - 1];
    // A row the reader chose by hand keeps the slot over later arrivals.
    if (manualPickRef.current && openKeyRef.current !== null && order.includes(openKeyRef.current)) {
      return;
    }
    manualPickRef.current = false;
    openKeyRef.current = newest;
    setOpenKey(newest);
  }, [order]);

  const value = useMemo<ActivityDetailGroupValue>(
    () => ({
      openKey,
      register,
      toggle: (key: string) => {
        const collapsing = openKeyRef.current === key;
        openKeyRef.current = collapsing ? null : key;
        setOpenKey(collapsing ? null : key);
        // Any click ends automatic following until a genuinely new step arrives:
        // a manual pick must not be folded away, and a fold must not bounce back.
        dismissedRef.current = true;
        manualPickRef.current = !collapsing;
      },
    }),
    [openKey, register],
  );

  return (
    <ActivityDetailGroupContext.Provider value={value}>
      {children}
    </ActivityDetailGroupContext.Provider>
  );
}
