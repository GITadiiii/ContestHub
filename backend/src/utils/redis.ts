import { Redis } from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

let redisClient: Redis | null = null;
let isRedisAvailable = false;

// Fallback in-memory cache store
const memoryCacheStore = new Map<string, { data: any; expiry: number }>();

try {
  console.log(`Connecting to Redis at: ${REDIS_URL}`);
  redisClient = new Redis(REDIS_URL, {
    maxRetriesPerRequest: null, // Critical for BullMQ compatibility
    connectTimeout: 5000,
    retryStrategy(times: number) {
      if (times > 3) {
        console.warn('[Redis] Connection retries exceeded. Falling back to in-memory caching.');
        isRedisAvailable = false;
        return null; // Stop retrying
      }
      return Math.min(times * 500, 2000);
    }
  });

  redisClient.on('connect', () => {
    console.log('[Redis] Connected successfully.');
    isRedisAvailable = true;
  });

  redisClient.on('error', (err: any) => {
    console.warn('[Redis] Connection error:', err.message);
    isRedisAvailable = false;
  });
} catch (err: any) {
  console.warn('[Redis] Initialization failed, using in-memory fallback:', err.message);
  isRedisAvailable = false;
}

export function getRedisClient(): Redis | null {
  return isRedisAvailable ? redisClient : null;
}

export function isRedisConnected(): boolean {
  return isRedisAvailable;
}

// Caching API wrappers
export async function redisCacheGet(key: string): Promise<any | null> {
  if (isRedisAvailable && redisClient) {
    try {
      const data = await redisClient.get(key);
      return data ? JSON.parse(data) : null;
    } catch (err: any) {
      console.warn('[Redis Cache] Get failed, trying memory cache:', err.message);
    }
  }

  // Memory fallback
  const cached = memoryCacheStore.get(key);
  if (!cached) return null;
  if (Date.now() > cached.expiry) {
    memoryCacheStore.delete(key);
    return null;
  }
  return cached.data;
}

export async function redisCacheSet(key: string, data: any, ttlMs: number = 5 * 60 * 1000): Promise<void> {
  if (isRedisAvailable && redisClient) {
    try {
      const seconds = Math.max(1, Math.round(ttlMs / 1000));
      await redisClient.set(key, JSON.stringify(data), 'EX', seconds);
      return;
    } catch (err: any) {
      console.warn('[Redis Cache] Set failed, writing to memory cache:', err.message);
    }
  }

  // Memory fallback
  memoryCacheStore.set(key, { data, expiry: Date.now() + ttlMs });
}

export async function redisCacheInvalidatePattern(pattern: string): Promise<void> {
  console.log(`[Cache Invalidate] Invalidating pattern: "${pattern}"`);
  
  if (isRedisAvailable && redisClient) {
    try {
      const keys = await redisClient.keys('*');
      const matchingKeys = keys.filter((key: string) => key.includes(pattern));
      if (matchingKeys.length > 0) {
        await redisClient.del(...matchingKeys);
        console.log(`[Redis Cache] Invalidated ${matchingKeys.length} keys`);
      }
    } catch (err: any) {
      console.warn('[Redis Cache] Pattern invalidation failed:', err.message);
    }
  }

  // Memory fallback
  let count = 0;
  for (const key of memoryCacheStore.keys()) {
    if (key.includes(pattern)) {
      memoryCacheStore.delete(key);
      count++;
    }
  }
  if (count > 0) {
    console.log(`[Memory Cache] Invalidated ${count} keys`);
  }
}
