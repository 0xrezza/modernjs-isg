import { CacheEntry, CacheTag, CachePath, CacheMetrics } from "../../shared/types";
import { normalizeTag, normalizePath } from "../../shared/utils";
import { IRevalidationStorage } from "./storage.interface";
import { createClient, RedisClientType } from "redis";

export class RedisStorage implements IRevalidationStorage {
  private client: RedisClientType;

  constructor(redisUrl: string) {
    this.client = createClient({ url: redisUrl });
    this.client.connect();
  }

  async set(key: string, value: CacheEntry): Promise<void> {
    const ttl = value.ttl ?? 86400;
    // Redis EX must be >= 1
    const ex = Math.max(1, Math.floor(ttl / 1000));
    await this.client.set(key, JSON.stringify(value), { EX: ex });

    // Index by tags
    for (const tag of value.tags) {
      const normalized = normalizeTag(tag);
      await this.client.sAdd(`tag:${normalized}`, key);
    }

    // Index by paths
    for (const path of value.paths) {
      const normalized = normalizePath(path);
      await this.client.sAdd(`path:${normalized}`, key);
    }
  }

  async get(key: string): Promise<CacheEntry | null> {
    const data = await this.client.get(key);
    if (!data) return null;
    return JSON.parse(data);
  }

  async has(key: string): Promise<boolean> {
    const exists = await this.client.exists(key);
    return exists === 1;
  }

  async delete(key: string): Promise<void> {
    const entry = await this.get(key);
    if (entry) {
      for (const tag of entry.tags) {
        await this.client.sRem(`tag:${normalizeTag(tag)}`, key);
      }
      for (const path of entry.paths) {
        await this.client.sRem(`path:${normalizePath(path)}`, key);
      }
    }
    await this.client.del(key);
  }

  async clear(): Promise<void> {
    await this.client.flushDb();
  }

  async getByTag(tag: string): Promise<CacheEntry[]> {
    const normalized = normalizeTag(tag);
    const keys = await this.client.sMembers(`tag:${normalized}`);
    const entries: CacheEntry[] = [];

    for (const key of keys) {
      const entry = await this.get(key);
      if (entry) entries.push(entry);
    }

    return entries;
  }

  async getByPath(path: string): Promise<CacheEntry[]> {
    const normalized = normalizePath(path);
    const keys = await this.client.sMembers(`path:${normalized}`);
    const entries: CacheEntry[] = [];

    for (const key of keys) {
      const entry = await this.get(key);
      if (entry) entries.push(entry);
    }

    return entries;
  }

  async getAllTags(): Promise<CacheTag[]> {
    const keys = await this.client.keys("tag:*");
    return keys.map((key: string) => ({
      name: key.replace("tag:", ""),
      createdAt: Date.now(),
    }));
  }

  async getAllPaths(): Promise<CachePath[]> {
    const keys = await this.client.keys("path:*");
    return keys.map((key: string) => ({
      path: key.replace("path:", ""),
      createdAt: Date.now(),
    }));
  }

  async getMetrics(): Promise<CacheMetrics> {
    const dbSize = await this.client.dbSize();
    return {
      hits: 0,
      misses: 0,
      revalidations: 0,
      totalEntries: dbSize,
      totalSize: 0,
      lastRevalidation: Date.now(),
    };
  }

  async cleanup(): Promise<number> {
    // Redis handles TTL automatically
    return 0;
  }

  async close(): Promise<void> {
    await this.client.quit();
  }
}
