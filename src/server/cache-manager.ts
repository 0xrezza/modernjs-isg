import {
  CacheEntry,
  CacheConfig,
  CacheMetrics,
  CacheTag,
  CachePath,
} from '../shared/types';
import {
  generateCacheKey,
  normalizeTag,
  normalizePath,
  calculateCacheSize,
  isExpired,
  sanitizeMetadata,
} from '../shared/utils';
import { IRevalidationStorage } from './storage';
import { DEFAULT_TTL } from '../shared/constants';

export class CacheManager {
  private storage: IRevalidationStorage;
  private eventListeners: Map<string, Set<Function>> = new Map();

  constructor(
    storage: IRevalidationStorage,
    private config: CacheConfig,
  ) {
    this.storage = storage;
  }

  /**
   * Set a cache entry with tags and paths
   */
  async set(
    namespace: string,
    identifier: string,
    value: any,
    options: {
      tags?: string[];
      paths?: string[];
      ttl?: number;
      metadata?: Record<string, any>;
    } = {},
  ): Promise<string> {
    const key = generateCacheKey(namespace, identifier);
    const now = Date.now();

    const entry: CacheEntry = {
      key,
      value,
      tags: (options.tags ?? []).map(normalizeTag),
      paths: (options.paths ?? []).map(normalizePath),
      ttl: options.ttl ?? this.config.defaultTTL ?? DEFAULT_TTL,
      createdAt: now,
      updatedAt: now,
      metadata: sanitizeMetadata(options.metadata ?? {}),
    };

    // Validate size
    const size = calculateCacheSize(entry);
    if (this.config.maxSize && size > this.config.maxSize) {
      throw new Error(
        `Cache entry exceeds max size: ${size} > ${this.config.maxSize}`,
      );
    }

    await this.storage.set(key, entry);

    this.emit('cache:entry:set', { key, tags: entry.tags, paths: entry.paths });

    return key;
  }

  /**
   * Get a cache entry
   */
  async get<T = any>(
    namespace: string,
    identifier: string,
  ): Promise<T | null> {
    const key = generateCacheKey(namespace, identifier);
    const entry = await this.storage.get(key);

    if (!entry) {
      return null;
    }

    if (isExpired(entry)) {
      await this.storage.delete(key);
      this.emit('cache:entry:expired', { key });
      return null;
    }

    return entry.value as T;
  }

  /**
   * Check if cache entry exists
   */
  async has(namespace: string, identifier: string): Promise<boolean> {
    const key = generateCacheKey(namespace, identifier);
    return this.storage.has(key);
  }

  /**
   * Delete a cache entry
   */
  async delete(namespace: string, identifier: string): Promise<void> {
    const key = generateCacheKey(namespace, identifier);
    await this.storage.delete(key);
    this.emit('cache:entry:deleted', { key });
  }

  /**
   * Get all cache entries by tag
   */
  async getByTag<T = any>(tag: string): Promise<T[]> {
    const normalized = normalizeTag(tag);
    const entries = await this.storage.getByTag(normalized);
    return entries.map((e) => e.value as T);
  }

  /**
   * Get all cache entries by path
   */
  async getByPath<T = any>(path: string): Promise<T[]> {
    const normalized = normalizePath(path);
    const entries = await this.storage.getByPath(normalized);
    return entries.map((e) => e.value as T);
  }

  /**
   * Clear entire cache
   */
  async clear(): Promise<void> {
    await this.storage.clear();
    this.emit('cache:cleared');
  }

  /**
   * Get all tags
   */
  async getAllTags(): Promise<CacheTag[]> {
    return this.storage.getAllTags();
  }

  /**
   * Get all paths
   */
  async getAllPaths(): Promise<CachePath[]> {
    return this.storage.getAllPaths();
  }

  /**
   * Get cache metrics
   */
  async getMetrics(): Promise<CacheMetrics> {
    return this.storage.getMetrics();
  }

  /**
   * Run cleanup routine
   */
  async cleanup(): Promise<number> {
    return this.storage.cleanup();
  }

  /**
   * Event emitter methods
   */
  on(event: string, listener: Function): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(listener);
  }

  off(event: string, listener: Function): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(listener);
    }
  }

  private emit(event: string, data?: any): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      for (const listener of listeners) {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      }
    }
  }

  async close(): Promise<void> {
    if (this.storage.close) {
      await this.storage.close();
    }
  }
}
