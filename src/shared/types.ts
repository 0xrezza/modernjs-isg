/**
 * Comprehensive type definitions for cache revalidation system
 */

export interface CacheTag {
  name: string;
  createdAt: number;
  metadata?: Record<string, any>;
}

export interface CachePath {
  path: string;
  createdAt: number;
  metadata?: Record<string, any>;
}

export interface CacheEntry {
  key: string;
  value: any;
  tags: string[];
  paths: string[];
  ttl?: number;
  createdAt: number;
  updatedAt: number;
  revalidatedAt?: number;
}

export interface RevalidationRequest {
  type: "tag" | "path";
  identifier: string;
  secret?: string;
  options?: RevalidationOptions;
}

export interface RevalidationOptions {
  revalidateRelated?: boolean;
  purgeAll?: boolean;
  priority?: "high" | "normal" | "low";
  metadata?: Record<string, any>;
}

export interface RevalidationResult {
  success: boolean;
  revalidatedKeys: string[];
  revalidatedTags: string[];
  revalidatedPaths: string[];
  duration: number;
  timestamp: number;
  error?: string;
}

export interface CacheConfig {
  enabled: boolean;
  defaultTTL?: number;
  maxSize?: number;
  storage: "memory" | "redis" | "file";
  filePath?: string;
  redisUrl?: string;
  secretKey?: string;
  enabledMetrics?: boolean;
  retentionPolicy?: RetentionPolicy;
}

export interface RetentionPolicy {
  maxEntries?: number;
  maxAge?: number; // in milliseconds
  maxTagAge?: number;
  cleanupInterval?: number;
}

export interface CacheMetrics {
  hits: number;
  misses: number;
  revalidations: number;
  totalEntries: number;
  totalSize: number;
  lastRevalidation: number;
}

export interface RevalidationEvent {
  id: string;
  type: "tag" | "path";
  identifier: string;
  revalidatedAt: number;
  revalidatedKeys: string[];
  metadata?: Record<string, any>;
}

export interface IRevalidationStorage {
  set(key: string, value: CacheEntry): Promise<void>;
  get(key: string): Promise<CacheEntry | null>;
  has(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
  getByTag(tag: string): Promise<CacheEntry[]>;
  getByPath(path: string): Promise<CacheEntry[]>;
  getMetrics(): Promise<CacheMetrics>;
  getAllTags(): Promise<CacheTag[]>;
  getAllPaths(): Promise<CachePath[]>;
  cleanup(): Promise<number>;
}
