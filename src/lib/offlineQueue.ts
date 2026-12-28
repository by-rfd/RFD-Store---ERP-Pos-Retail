/**
 * Local-first backup snapshot & persistent FIFO write queue.
 * When Firestore is unreachable (offline, network drop, transient outage, or quota hiccup),
 * operations are saved safely in localStorage and replayed automatically once connectivity returns.
 */

export type OfflineOpKind =
  | 'upsert'
  | 'delete'
  | 'saveModule'
  | 'deleteModule'
  | 'saveProfile'
  | 'saleAtomic'
  | 'purchaseAtomic'
  | 'returnAtomic'
  | 'debtPaymentAtomic'
  | 'adjustStockAtomic'
  | 'convertPoToPurchaseAtomic'
  | 'createBranchTransferAtomic';

export interface OfflineQueueItem {
  queueId: string;
  uid: string;
  kind: OfflineOpKind;
  label: string;
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  lastError?: string;
}

const QUEUE_PREFIX = 'rfd_offline_sync_queue_v1_';
const CACHE_PREFIX = 'rfd_store_bundle_cache_v1_';
const MAX_QUEUE_ITEMS = 250;

type QueueListener = (count: number) => void;
const listeners = new Map<string, Set<QueueListener>>();

function queueKey(uid: string): string {
  return `${QUEUE_PREFIX}${uid}`;
}

function cacheKey(uid: string): string {
  return `${CACHE_PREFIX}${uid}`;
}

function notifyListeners(uid: string): void {
  const count = getOfflineQueue(uid).length;
  const set = listeners.get(uid);
  if (!set) return;
  set.forEach((fn) => {
    try {
      fn(count);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeOfflineQueue(uid: string, listener: QueueListener): () => void {
  if (!uid) return () => undefined;
  let set = listeners.get(uid);
  if (!set) {
    set = new Set();
    listeners.set(uid, set);
  }
  set.add(listener);
  listener(getOfflineQueue(uid).length);
  return () => {
    set?.delete(listener);
  };
}

export function getOfflineQueue(uid: string): OfflineQueueItem[] {
  if (!uid || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(queueKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

export function setOfflineQueue(uid: string, items: OfflineQueueItem[]): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(queueKey(uid));
    } else {
      window.localStorage.setItem(queueKey(uid), JSON.stringify(items.slice(-MAX_QUEUE_ITEMS)));
    }
  } catch {
    // storage full; keep oldest dropped if needed
    try {
      window.localStorage.setItem(queueKey(uid), JSON.stringify(items.slice(-50)));
    } catch {
      // ignore
    }
  }
  notifyListeners(uid);
}

export function enqueueOfflineOp(
  uid: string,
  item: Omit<OfflineQueueItem, 'queueId' | 'uid' | 'createdAt' | 'attempts'>,
): OfflineQueueItem {
  const nextItem: OfflineQueueItem = {
    ...item,
    queueId: `oq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    uid,
    createdAt: Date.now(),
    attempts: 0,
  };
  const current = getOfflineQueue(uid);
  current.push(nextItem);
  setOfflineQueue(uid, current);
  return nextItem;
}

export function removeOfflineOp(uid: string, queueId: string): void {
  const next = getOfflineQueue(uid).filter((it) => it.queueId !== queueId);
  setOfflineQueue(uid, next);
}

export function clearOfflineQueue(uid: string): void {
  setOfflineQueue(uid, []);
}

export function saveLocalBundleSnapshot<T>(uid: string, bundle: T): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(cacheKey(uid), JSON.stringify(bundle));
  } catch {
    // If localStorage hits quota (e.g., large base64 product images), save lightweight copy without inline images
    try {
      const copy = bundle as unknown as Record<string, unknown>;
      const lightProducts = Array.isArray(copy.products)
        ? (copy.products as Array<Record<string, unknown>>).map((p) => ({
            ...p,
            imageUrl: typeof p.imageUrl === 'string' && p.imageUrl.startsWith('data:') ? '' : p.imageUrl,
          }))
        : copy.products;
      window.localStorage.setItem(cacheKey(uid), JSON.stringify({ ...copy, products: lightProducts }));
    } catch {
      // ignore
    }
  }
}

export function loadLocalBundleSnapshot<T>(uid: string): T | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(cacheKey(uid));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Returns true when an error indicates connectivity/availability/quota trouble
 * where caching the write locally for later replay is safe and helpful.
 * Returns false for permission-denied / invalid-argument so real security/validation
 * bugs are never silently hidden.
 */
export function isTransientFirestoreError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!err) return false;
  const code = String((err as { code?: unknown }).code || '').toLowerCase();
  if (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    code === 'invalid-argument' ||
    code === 'not-found' ||
    code === 'already-exists'
  ) {
    return false;
  }
  if (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'resource-exhausted' ||
    code === 'aborted' ||
    code === 'internal' ||
    code === 'unknown' ||
    code === 'cancelled'
  ) {
    return true;
  }

  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (msg.includes('permission-denied') || msg.includes('missing or insufficient permissions')) {
    return false;
  }
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('fetch') ||
    msg.includes('timeout') ||
    msg.includes('deadline') ||
    msg.includes('quota exceeded') ||
    msg.includes('resource-exhausted') ||
    msg.includes('transport') ||
    msg.includes('could not reach')
  );
}

let activeFlushPromise: Promise<{ synced: number; remaining: number; failedError?: string }> | null = null;

export async function flushOfflineQueue(
  uid: string,
  executor: (item: OfflineQueueItem) => Promise<void>,
): Promise<{ synced: number; remaining: number; failedError?: string }> {
  if (!uid) return { synced: 0, remaining: 0 };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: 0, remaining: getOfflineQueue(uid).length };
  }
  if (activeFlushPromise) return activeFlushPromise;

  activeFlushPromise = (async () => {
    let synced = 0;
    let failedError: string | undefined;
    const queue = getOfflineQueue(uid);
    if (queue.length === 0) return { synced: 0, remaining: 0 };

    const remainingList: OfflineQueueItem[] = [...queue];

    for (const item of queue) {
      try {
        await executor(item);
        const idx = remainingList.findIndex((r) => r.queueId === item.queueId);
        if (idx >= 0) remainingList.splice(idx, 1);
        setOfflineQueue(uid, remainingList);
        synced += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failedError = msg;
        const idx = remainingList.findIndex((r) => r.queueId === item.queueId);
        if (idx >= 0) {
          remainingList[idx] = {
            ...remainingList[idx],
            attempts: (remainingList[idx].attempts || 0) + 1,
            lastError: msg.slice(0, 200),
          };
          setOfflineQueue(uid, remainingList);
        }
        // Stop FIFO replay on transient connectivity error to preserve order & avoid hammering
        if (isTransientFirestoreError(err)) {
          break;
        }
        // For non-transient errors (e.g., validation/permission), drop or stop? Stop so user sees the issue clearly.
        break;
      }
    }

    return { synced, remaining: remainingList.length, failedError };
  })().finally(() => {
    activeFlushPromise = null;
  });

  return activeFlushPromise;
}
