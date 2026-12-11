/**
 * Fixed-window rate limiter (issue #7 remediation 2).
 *
 * House style follows city-market's adminAuth: rate limiting wraps auth, not
 * the reverse, so token guessing and anonymous abuse consume budget before
 * they can touch the handler. The limiter is in-memory and per process; for
 * /api/agent/run the durable cross-process bound is the DB-backed AgentRun
 * hourly cap enforced in the route.
 *
 * The clock is injectable (`check(key, now)`) so tests pin time without
 * sleeps; production callers omit `now` and get Date.now().
 */

export interface RateLimitResult {
  allowed: boolean;
  /** Calls left in the current window (0 when denied). */
  remaining: number;
  /** Milliseconds until the window resets; 0 when allowed. */
  retryAfterMs: number;
}

export interface RateLimiter {
  check(key: string, now?: number): RateLimitResult;
  reset(): void;
}

interface WindowState {
  count: number;
  windowStart: number;
}

export interface RateLimiterOptions {
  max: number;
  windowMs: number;
  /** Inject a store to share state across instances (the route does). */
  store?: Map<string, WindowState>;
}

const defaultStore = new Map<string, WindowState>();

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { max, windowMs } = options;
  const store = options.store ?? defaultStore;

  return {
    check(key: string, now?: number): RateLimitResult {
      const t = now ?? Date.now();
      const state = store.get(key);
      const fresh = !state || t - state.windowStart >= windowMs;
      const windowStart = fresh ? t : state!.windowStart;
      const count = fresh ? 0 : state!.count;

      if (count >= max) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(1, windowStart + windowMs - t),
        };
      }

      store.set(key, { count: count + 1, windowStart });
      return { allowed: true, remaining: max - count - 1, retryAfterMs: 0 };
    },
    reset(): void {
      store.clear();
    },
  };
}

/** Clears the shared default store (used by the route's singleton). */
export function resetRateLimiter(): void {
  defaultStore.clear();
}

/** Integer env override read at call time; falls back when unset/invalid. */
export function envInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}
