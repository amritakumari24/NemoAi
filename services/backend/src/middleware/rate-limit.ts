import type { RequestHandler } from 'express';

interface RateLimitOptions {
  limit: number;
  windowMs: number;
  message?: string;
  onlyPost?: boolean;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const maximumTrackedClients = 10_000;

/** A bounded per-process limiter. Use a gateway/shared store when running multiple API instances. */
export function createRateLimit(options: RateLimitOptions): RequestHandler {
  const buckets = new Map<string, Bucket>();

  return (request, response, next) => {
    if (options.onlyPost && request.method !== 'POST') {
      next();
      return;
    }

    const now = Date.now();
    const clientKey = request.ip || request.socket.remoteAddress || 'unknown';
    let bucket = buckets.get(clientKey);

    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= maximumTrackedClients && !bucket) {
        for (const [key, value] of buckets) {
          if (value.resetAt <= now) buckets.delete(key);
        }
      }

      if (buckets.size >= maximumTrackedClients && !bucket) {
        response.setHeader('Retry-After', Math.ceil(options.windowMs / 1000));
        response.status(429).json({
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests. Please try again shortly.',
          },
        });
        return;
      }

      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(clientKey, bucket);
    }

    bucket.count += 1;
    response.setHeader('RateLimit-Limit', options.limit);
    response.setHeader('RateLimit-Remaining', Math.max(0, options.limit - bucket.count));
    response.setHeader('RateLimit-Reset', Math.ceil(bucket.resetAt / 1000));

    if (bucket.count > options.limit) {
      response.setHeader(
        'Retry-After',
        Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      );
      response.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: options.message ?? 'Too many requests. Please try again shortly.',
        },
      });
      return;
    }

    next();
  };
}
