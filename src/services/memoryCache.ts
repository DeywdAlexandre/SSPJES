interface CacheEntry<T> {
    expiresAt: number;
    value?: T;
    inFlight?: Promise<T>;
}

const cache = new Map<string, CacheEntry<unknown>>();

export const DEFAULT_SERVICE_CACHE_TTL_MS = 2 * 60 * 1000;

export async function getCached<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>
): Promise<T> {
    const now = Date.now();
    const existing = cache.get(key) as CacheEntry<T> | undefined;
    if (existing?.value !== undefined && existing.expiresAt > now) {
        return existing.value;
    }
    if (existing?.inFlight) {
        return existing.inFlight;
    }

    const promise = loader()
        .then((val) => {
            cache.set(key, {
                expiresAt: Date.now() + ttlMs,
                value: val,
            });
            return val;
        })
        .catch((err) => {
            cache.delete(key);
            throw err;
        });

    cache.set(key, {
        expiresAt: now + ttlMs,
        inFlight: promise,
    });

    return promise;
}

export function invalidateCache(key: string): void {
    cache.delete(key);
}

export function invalidateCachePrefix(prefix: string): void {
    for (const key of cache.keys()) {
        if (key.startsWith(prefix)) {
            cache.delete(key);
        }
    }
}

export function clearAllServiceCache(): void {
    cache.clear();
}
