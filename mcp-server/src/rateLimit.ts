import { McpActorContext } from './types.js';

export interface RateLimitCheckResult {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
    private buckets = new Map<string, number[]>();
    private readonly windowMs: number;

    constructor(windowMs: number = 60_000) {
        this.windowMs = windowMs;
    }

    check(key: string, limit: number): RateLimitCheckResult {
        if (limit <= 0) {
            return { allowed: true, remaining: 9999, retryAfterSeconds: 0 };
        }

        const now = Date.now();
        const cutoff = now - this.windowMs;
        const timestamps = (this.buckets.get(key) || []).filter((ts) => ts > cutoff);

        if (timestamps.length >= limit) {
            const oldest = timestamps[0] ?? now;
            const retryMs = Math.max(1000, oldest + this.windowMs - now);
            this.buckets.set(key, timestamps);
            return {
                allowed: false,
                remaining: 0,
                retryAfterSeconds: Math.ceil(retryMs / 1000),
            };
        }

        timestamps.push(now);
        this.buckets.set(key, timestamps);

        if (this.buckets.size > 500) {
            for (const [k, list] of this.buckets.entries()) {
                if (list.length === 0 || list[list.length - 1] <= cutoff) {
                    this.buckets.delete(k);
                }
            }
        }

        return {
            allowed: true,
            remaining: Math.max(0, limit - timestamps.length),
            retryAfterSeconds: 0,
        };
    }

    reset(): void {
        this.buckets.clear();
    }
}

export const defaultMcpRateLimiter = new SlidingWindowRateLimiter(60_000);

export function resolveTokenRateLimit(
    actor: McpActorContext,
    overrideLimit?: number
): number {
    if (typeof overrideLimit === 'number' && overrideLimit > 0) {
        return Math.trunc(overrideLimit);
    }

    const envVal = Number(process.env.MCP_RATE_LIMIT_PER_MIN || 0);
    if (Number.isFinite(envVal) && envVal > 0) {
        return Math.trunc(envVal);
    }

    if (actor.kind === 'master_env') {
        return 60;
    }

    if (actor.scopes.size === 1 && actor.scopes.has('tropa_read')) {
        return 60;
    }

    return 30;
}
