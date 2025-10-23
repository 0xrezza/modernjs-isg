import {
  CacheEntry,
  CacheTag,
  CachePath,
  CacheMetrics,
  RetentionPolicy,
} from '../../shared/types';
import {
  isExpired,
  normalizeTag,
  normalizePath,
} from '../../shared/utils';
import {
  DEFAULT_TTL,
  DEFAULT_MAX_SIZE,
  CLEANUP_INTERVAL,
} from '../../shared/constants';
import { IRevalidationStorage } from './storage.interface';

export class MemoryStorage implements IRevalidationStorage {
  private cache: Map<string, CacheEntry> = new Map();
  private tags: Map<string, Set<string>> = new Map(); // tag -> keys
  private paths: Map<string, Set<string>> = new Map(); // path -> keys
  private cleanupTimer?: NodeJS.Timeout;
  private metrics = {
    hits: 0,
    misses: 0,
    revalidations: 0,
  };

  constructor(private config: { retentionPolicy?: RetentionPolicy } = {}) {
    this.startCleanupRoutine();
  }

  async set(key: string, value: CacheEntry): Promise<void> {
    // Check size limits
    if (this.cache.size >= (this.config.retentionPolicy?.maxEntries ?? DEFAULT_MAX_SIZE)) {
      this.evictLRU();
    }

    // Update cache
    this.cache.set(key, value);

    // Index by tags
    for (const tag of value.tags) {
      const normalized = normalizeTag(tag);
      if (!this.tags.has(normalized)) {
        this.tags.set(normalized, new Set());
      }
      this.tags.get(normalized)!.add(key);
    }

    // Index by paths
    for (const path of value.paths) {
      const normalized = normalizePath(path);
      if (!this.paths.has(normalized)) {
        this.paths.set(normalized, new Set());
      }
      this.paths.get(normalized)!.add(key);
    }
  }

  async get(key: string): Promise<CacheEntry | null> {
    const entry = this.cache.get(key);

    if (!entry) {
      this.metrics.misses++;
      return null;
    }

    if (isExpired(entry)) {
      this.cache.delete(key);
      this.removeFromIndexes(key);
      this.metrics.misses++;
      return null;
    }

    this.metrics.hits++;
    return entry;
  }

  async has(key: string): Promise<boolean> {
    return this.cache.has(key) && !isExpired(this.cache.get(key)!);
  }

  async delete(key: string): Promise<void> {
    this.cache.delete(key);
    this.removeFromIndexes(key);
  }

  async clear(): Promise<void> {
    this.cache.clear();
    this.tags.clear();
    this.paths.clear();
    this.metrics = { hits: 0, misses: 0, revalidations: 0 };
  }

  async getByTag(tag: string): Promise<CacheEntry[]> {
    const normalized = normalizeTag(tag);
    const keys = this.tags.get(normalized) ?? new Set();
    const entries: CacheEntry[] = [];

    for (const key of keys) {
      const entry = this.cache.get(key);
      if (entry && !isExpired(entry)) {
        entries.push(entry);
      }
    }

    return entries;
  }

  async getByPath(path: string): Promise<CacheEntry[]> {
    const normalized = normalizePath(path);
    const keys = this.paths.get(normalized) ?? new Set();
    const entries: CacheEntry[] = [];

    for (const key of keys) {
      const entry = this.cache.get(key);
      if (entry && !isExpired(entry)) {
        entries.push(entry);
      }
    }

    return entries;
  }

  async getAllTags(): Promise<CacheTag[]> {
    const tags: CacheTag[] = [];

    for (const [name, keys] of this.tags) {
      if (keys.size > 0) {
        tags.push({
          name,
          createdAt: Date.now(),
        });
      }
    }

    return tags;
  }

  async getAllPaths(): Promise<CachePath[]> {
    const paths: CachePath[] = [];

    for (const [path, keys] of this.paths) {
      if (keys.size > 0) {
        paths.push({
          path,
          createdAt: Date.now(),
        });
      }
    }

    return paths;
  }

  async getMetrics(): Promise<CacheMetrics> {
    return {
      hits: this.metrics.hits,
      misses: this.metrics.misses,
      revalidations: this.metrics.revalidations,
      totalEntries: this.cache.size,
      totalSize: this.calculateTotalSize(),
      lastRevalidation: Date.now(),
    };
  }

  async cleanup(): Promise<number> {
    let cleaned = 0;

    for (const [key, entry] of this.cache.entries()) {
      if (isExpired(entry)) {
        this.cache.delete(key);
        this.removeFromIndexes(key);
        cleaned++;
      }
    }

    return cleaned;
  }

  private evictLRU(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, entry] of this.cache.entries()) {
      if (entry.updatedAt < oldestTime) {
        oldestTime = entry.updatedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
      this.removeFromIndexes(oldestKey);
    }
  }

  private removeFromIndexes(key: string): void {
    const entry = this.cache.get(key);
    if (!entry) return;

    for (const tag of entry.tags) {
      const normalized = normalizeTag(tag);
      this.tags.get(normalized)?.delete(key);
    }

    for (const path of entry.paths) {
      const normalized = normalizePath(path);
      this.paths.get(normalized)?.delete(key);
    }
  }

  private calculateTotalSize(): number {
    let size = 0;
    for (const entry of this.cache.values()) {
      size += JSON.stringify(entry).length;
    }
    return size;
  }

  private startCleanupRoutine(): void {
    const interval = this.config.retentionPolicy?.cleanupInterval ?? CLEANUP_INTERVAL;
    this.cleanupTimer = setInterval(() => {
      this.cleanup().catch((err) =>
        console.error('Cleanup error:', err),
      );
    }, interval);
  }

  async close(): Promise<void> {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
  }
}
