export const STORAGE_KEYS = {
  session: 'meuponto:v1:session',
  passwords: 'meuponto:v1:passwords',
  profiles: 'meuponto:v1:profiles',
  tasks: 'meuponto:v1:tasks',
  entries: 'meuponto:v1:entries',
} as const;

export const SYNC_CHANNEL_NAME = 'meuponto-sync';

export type SyncTopic = 'auth' | 'data';

const inProcessListeners = {
  auth: new Set<() => void>(),
  data: new Set<() => void>(),
};

let sharedChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
  }
  return sharedChannel;
}

export function getStorage(): Storage | null {
  if (typeof globalThis.localStorage === 'undefined') {
    return null;
  }
  return globalThis.localStorage;
}

export function readJsonStorage<T>(key: string, fallback: T): T {
  const storage = getStorage();
  if (!storage) {
    return fallback;
  }

  const raw = storage.getItem(key);
  if (!raw) {
    return fallback;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage<T>(key: string, value: T): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  storage.setItem(key, JSON.stringify(value));
}

export function removeStorageKey(key: string): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  storage.removeItem(key);
}

export function notifyLocalTopic(topic: SyncTopic): void {
  for (const listener of inProcessListeners[topic]) {
    listener();
  }

  const channel = getBroadcastChannel();
  if (channel) {
    channel.postMessage({ topic });
  }
}

export function subscribeLocalTopic(
  topic: SyncTopic,
  watchedKeys: readonly string[],
  callback: () => void,
): () => void {
  inProcessListeners[topic].add(callback);

  const channel = getBroadcastChannel();
  const handleChannelMessage = (event: MessageEvent<{ topic?: SyncTopic }>) => {
    if (event.data?.topic === topic) {
      callback();
    }
  };
  if (channel) {
    channel.addEventListener('message', handleChannelMessage);
  }

  const handleStorageEvent = (event: StorageEvent) => {
    if (event.key === null || watchedKeys.includes(event.key)) {
      callback();
    }
  };
  const hasWindowStorage =
    typeof window !== 'undefined' &&
    typeof window.addEventListener === 'function';
  if (hasWindowStorage) {
    window.addEventListener('storage', handleStorageEvent);
  }

  return () => {
    inProcessListeners[topic].delete(callback);
    if (channel) {
      channel.removeEventListener('message', handleChannelMessage);
    }
    if (hasWindowStorage) {
      window.removeEventListener('storage', handleStorageEvent);
    }
  };
}
