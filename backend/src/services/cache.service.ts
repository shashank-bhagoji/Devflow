import Redis from 'ioredis';

interface MemoryCacheEntry {
  value: string;
  expiresAt: number;
}

class CacheService {
  private client: Redis | null = null;
  private isConnected = false;
  private memoryStore = new Map<string, MemoryCacheEntry>();
  private loggedVirtualFallback = false;

  constructor() {
    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    try {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        retryStrategy(times) {
          if (times > 3) return null; // Stop reconnecting in dev when Redis is not running
          return Math.min(times * 100, 1000);
        },
      });

      this.client.on('connect', () => {
        this.isConnected = true;
        console.log('[DevFlow Cache] Connected to Redis successfully');
      });

      this.client.on('error', () => {
        this.isConnected = false;
        if (!this.loggedVirtualFallback && process.env.NODE_ENV !== 'test') {
          this.loggedVirtualFallback = true;
          console.log('[DevFlow Cache] Redis server not installed — using virtual in-memory cache');
        }
      });
    } catch {
      this.isConnected = false;
    }
  }

  private getFromMemory<T>(key: string): T | null {
    const entry = this.memoryStore.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.memoryStore.delete(key);
      return null;
    }
    try {
      return JSON.parse(entry.value) as T;
    } catch {
      return null;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.isConnected || !this.client) {
      return this.getFromMemory<T>(key);
    }
    try {
      const data = await this.client.get(key);
      if (!data) return null;
      return JSON.parse(data) as T;
    } catch {
      return this.getFromMemory<T>(key);
    }
  }

  async set(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
    const serialized = JSON.stringify(value);
    if (!this.isConnected || !this.client) {
      this.memoryStore.set(key, {
        value: serialized,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
      return;
    }
    try {
      await this.client.set(key, serialized, 'EX', ttlSeconds);
    } catch {
      this.memoryStore.set(key, {
        value: serialized,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
    }
  }

  async del(key: string): Promise<void> {
    this.memoryStore.delete(key);
    if (!this.isConnected || !this.client) return;
    try {
      await this.client.del(key);
    } catch {
      // ignore
    }
  }

  async delByPattern(pattern: string): Promise<void> {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    for (const key of this.memoryStore.keys()) {
      if (regex.test(key)) this.memoryStore.delete(key);
    }
    if (!this.isConnected || !this.client) return;
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await this.client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } while (cursor !== '0');
    } catch {
      // ignore
    }
  }

  public isRedisConnected(): boolean {
    return this.isConnected;
  }
}

export const cacheService = new CacheService();
export default cacheService;
