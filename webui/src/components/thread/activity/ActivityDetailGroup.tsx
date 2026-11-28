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
 * reader opened by hand is theirs: a new step must not fold it away. Collapsing it
 * hands the slot back to the following behaviour.
 */
export function ActivityDetailGroup({ children }: { children: ReactNode }) {
  const [order, setOrder] = useState<string[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [following, setFollowing] = useState(true);
  const openKeyRef = useRef<string | null>(null);

  const register = useCallback((key: string) => {
    setOrder((current) => (current.includes(key) ? current : [...current, key]));
    return () => setOrder((current) => current.filter((item) => item !== key));
  }, []);

  useEffect(() => {
    if (order.length === 0 || !following) return;
    const newest = order[order.length - 1];
    openKeyRef.current = newest;
    setOpenKey(newest);
  }, [order, following]);

  const value = useMemo<ActivityDetailGroupValue>(
    () => ({
      openKey,
      register,
      toggle: (key: string) => {
        const collapsing = openKeyRef.current === key;
        openKeyRef.current = collapsing ? null : key;
        setOpenKey(collapsing ? null : key);
        setFollowing(collapsing);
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
