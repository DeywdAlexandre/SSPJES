export class TtlCache {
    private store = new Map<
        string,
        { expiresAt: number; value?: unknown; inFlight?: Promise<unknown> }
    >();

    get<T>(key: string): T | undefined {
        const entry = this.store.get(key);
        if (!entry) return undefined;
        if (entry.value !== undefined && entry.expiresAt > Date.now()) {
            return entry.value as T;
        }
        if (entry.value !== undefined && entry.expiresAt <= Date.now()) {
            this.store.delete(key);
        }
        return undefined;
    }

    set<T>(key: string, value: T, ttlMs: number): void {
        this.store.set(key, {
            expiresAt: Date.now() + ttlMs,
            value,
        });
    }

    async getOrLoad<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
        const now = Date.now();
        const existing = this.store.get(key);
        if (existing?.value !== undefined && existing.expiresAt > now) {
            return existing.value as T;
        }
        if (existing?.inFlight) {
            return existing.inFlight as Promise<T>;
        }

        const promise = loader()
            .then((val) => {
                this.store.set(key, {
                    expiresAt: Date.now() + ttlMs,
                    value: val,
                });
                return val;
            })
            .catch((err) => {
                this.store.delete(key);
                throw err;
            });

        this.store.set(key, {
            expiresAt: now + ttlMs,
            inFlight: promise,
        });

        return promise;
    }

    invalidate(key: string): void {
        this.store.delete(key);
    }

    invalidatePrefix(prefix: string): void {
        for (const k of this.store.keys()) {
            if (k.startsWith(prefix)) {
                this.store.delete(k);
            }
        }
    }

    clear(): void {
        this.store.clear();
    }
}
